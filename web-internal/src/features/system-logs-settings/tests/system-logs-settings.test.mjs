import { after, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const storage = new Map();
const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
let storageCalls = 0;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem(key) { storageCalls++; return storage.get(key) ?? null; },
    setItem(key, value) { storageCalls++; storage.set(key, String(value)); },
    removeItem(key) { storageCalls++; storage.delete(key); },
  },
});
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { localStorage: globalThis.localStorage },
});

const previousMode = process.env.VITE_USE_MOCK;
async function loadMode(mode) {
  process.env.VITE_USE_MOCK = mode;
  const server = await createServer({
    configFile: false,
    root,
    resolve: { alias: { "@": path.join(root, "src") } },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    logLevel: "error",
  });
  const load = (...parts) => server.ssrLoadModule(path.join(root, "src", ...parts));
  return { server, load };
}
const demo = await loadMode("true");
const feature = (...parts) => demo.load("features", "system-logs-settings", ...parts);
const schemas = await feature("schemas", "system-logs-settings.schema.ts");
const { sanitizeDemoJson: sanitize, diffSanitizedDemoJson: diff, isSensitiveDemoKey } =
  await feature("utils", "redaction.ts");
const { createDemoSystemLogsSettingsService: createService } =
  await feature("api", "system-logs-settings.mock.ts");
const { createSystemLogsSettingsApi: createApi } =
  await feature("api", "system-logs-settings.api.ts");
const { createDemoSessionLifecycle } = await feature("utils", "demoLifecycle.ts");
const { useAuthStore } = await demo.load("core", "stores", "useAuthStore.ts");
const { useBranchScopeStore } = await demo.load("core", "stores", "useBranchScopeStore.ts");
const real = await loadMode("false");
const { createSystemLogsSettingsApi: createRealApi } = await real.load(
  "features", "system-logs-settings", "api", "system-logs-settings.api.ts",
);
if (previousMode === undefined) delete process.env.VITE_USE_MOCK;
else process.env.VITE_USE_MOCK = previousMode;

after(async () => {
  await demo.server.close();
  await real.server.close();
  if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
  else delete globalThis.localStorage;
  if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
  else delete globalThis.window;
});

const query = { page: 1, per_page: 100 };
function value(result) {
  assert.equal(result.status, "success", JSON.stringify(result));
  return result.data;
}
function status(result, expected) {
  assert.equal(result.status, expected, JSON.stringify(result));
}
function fakeLifecycle(permissions = ["*"], scope = "demo-scope-a") {
  const context = {
    status: "ready", isAuthenticated: true, userPublicId: "test-user",
    lifecycleId: Symbol(), demoScopeId: scope, permissions,
  };
  return {
    getContext: () => context,
    hasPermission: (permission) => context.permissions.includes("*") || context.permissions.includes(permission),
    subscribe: () => () => {},
    dispose: () => {},
    setDemoScope: () => {},
  };
}
function service(permissions, scope) {
  return createService(fakeLifecycle(permissions, scope));
}
function login(permissions = ["*"]) {
  assert.equal(useAuthStore.persist?.hasHydrated(), true, "Auth store must be hydrated by the test storage");
  useAuthStore.setState({
    user: { public_id: "test-user" }, token: "test-token", isAuthenticated: true,
    permissions, roles: [],
  });
}

test("schema: positive safe IDs and pagination", () => {
  for (const id of [1, Number.MAX_SAFE_INTEGER]) assert.equal(schemas.demoIdSchema.safeParse(id).success, true);
  for (const id of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "1"]) {
    assert.equal(schemas.demoIdSchema.safeParse(id).success, false);
  }
  assert.equal(schemas.demoPaginationQuerySchema.parse({ page: 1 }).per_page, 30);
  for (const input of [{ page: 0, per_page: 1 }, { page: 1, per_page: 101 }, { page: 1, per_page: 0 }, { page: "1", per_page: 30 }]) {
    assert.equal(schemas.demoPaginationQuerySchema.safeParse(input).success, false);
  }
});

test("schema: calendar dates and ordered ranges", () => {
  assert.equal(schemas.demoDateSchema.safeParse("2024-02-29").success, true);
  for (const date of ["2023-02-29", "2026-04-31", "2026-13-01", "0000-01-01", "2026-1-01"]) {
    assert.equal(schemas.demoDateSchema.safeParse(date).success, false);
  }
  for (const schema of [schemas.demoAuditLogQuerySchema, schemas.demoErrorLogQuerySchema]) {
    assert.equal(schema.safeParse({ ...query, from: "2026-11-02", to: "2026-11-01" }).success, false);
    assert.equal(schema.safeParse({ ...query, from: "2026-11-01", to: "2026-11-01" }).success, true);
  }
});

test("schema: severity and unknown or scope fields", () => {
  for (const level of ["warning", "error", "critical"]) assert.equal(schemas.demoErrorSeveritySchema.safeParse(level).success, true);
  assert.equal(schemas.demoErrorSeveritySchema.safeParse("fatal").success, false);
  for (const schema of [schemas.demoAuditLogQuerySchema, schemas.demoErrorLogQuerySchema]) {
    for (const field of ["branch_id", "scope_id", "unexpected"]) {
      assert.equal(schema.safeParse({ ...query, [field]: "demo-scope-a" }).success, false);
    }
  }
  assert.equal(schemas.demoSettingsQuerySchema.safeParse({ scope_id: "demo-scope-a" }).success, false);
});

test("schema: setting values and trusted allowlist constraints", () => {
  for (const value of ["name", 10, true]) assert.equal(schemas.demoSettingUpdateSchema.safeParse({ key: "key", value }).success, true);
  for (const value of [NaN, Infinity, -Infinity, null, {}, []]) {
    assert.equal(schemas.demoSettingUpdateSchema.safeParse({ key: "key", value }).success, false);
  }
  const setting = { key: "key", value_type: "number", value: 10, editable: true };
  const policy = new Map([["key", { editable: true, value_type: "number", min: 10, max: 100, integer: true }]]);
  const schema = schemas.createDemoSettingUpdateSchema(setting, policy);
  for (const value of [10, 100]) assert.equal(schema.safeParse({ key: "key", value }).success, true);
  for (const value of [9, 101, 10.5, "10", false]) assert.equal(schema.safeParse({ key: "key", value }).success, false);
  assert.equal(schema.safeParse({ key: "other", value: 10 }).success, false);
  assert.equal(schemas.createDemoSettingUpdateSchema({ ...setting, editable: false }, policy).safeParse({ key: "key", value: 10 }).success, false);
  assert.equal(schemas.createDemoSettingUpdateSchema(setting, new Map()).safeParse({ key: "key", value: 10 }).success, false);
});

test("redaction: sensitive key variants, nested arrays and JSON strings", () => {
  for (const key of ["password", "accessToken", "api_key", "API-KEY", "privateKey", "session_id", "EMAIL"]) {
    assert.equal(isSensitiveDemoKey(key), true, key);
  }
  const input = {
    password: "secret-one",
    nested: [{ accessToken: "secret-two", public: false }],
    json: '{"api_key":"secret-three","visible":0}',
  };
  const original = structuredClone(input);
  const result = sanitize(input);
  assert.deepEqual(input, original);
  const text = JSON.stringify(result);
  for (const secret of ["secret-one", "secret-two", "secret-three"]) assert.equal(text.includes(secret), false);
  assert.equal(result.entries.nested.items[0].entries.accessToken.kind, "redacted");
  assert.equal(result.entries.json.entries.api_key.kind, "redacted");
  assert.equal(result.entries.json.entries.visible.value, 0);
});

test("redaction: prototype keys, circular inputs and size bounds fail closed", () => {
  const polluted = JSON.parse('{"__proto__":{"polluted":true},"constructor":"secret","safe":"ok"}');
  const sanitized = sanitize(polluted);
  assert.equal(sanitized.entries.__proto__.kind, "redacted");
  assert.equal(sanitized.entries.constructor.kind, "redacted");
  assert.equal({}.polluted, undefined);
  const circular = { name: "ok" };
  circular.self = circular;
  assert.equal(sanitize(circular).entries.self.kind, "redacted");
  assert.equal(circular.self, circular);
  assert.equal(sanitize("x".repeat(4097)).kind, "redacted");
  assert.equal(sanitize(Array.from({ length: 1501 }, () => 1)).kind, "redacted");
  assert.equal(sanitize('{"bad":').kind, "redacted");
});

test("diff: missing, null, nested arrays and all visible change states", () => {
  const before = sanitize({ removed: null, modified: false, same: 0, nested: { list: ["a"] } });
  const after = sanitize({ added: null, modified: true, same: 0, nested: { list: ["b", ""] } });
  const entries = diff(before, after);
  const find = (path) => entries.find((entry) => JSON.stringify(entry.path) === JSON.stringify(path));
  assert.equal(find(["added"]).status, "added");
  assert.equal(find(["added"]).before.state, "missing");
  assert.equal(find(["added"]).after.value.value, null);
  assert.equal(find(["removed"]).status, "removed");
  assert.equal(find(["modified"]).status, "modified");
  assert.equal(find(["same"]).status, "unchanged");
  assert.equal(find(["nested", "list", 0]).status, "modified");
  assert.equal(find(["nested", "list", 1]).status, "added");
  assert.equal(find(["nested", "list", 1]).after.value.value, "");
});

test("diff: one or both redacted sides never reveal the opposite value", () => {
  const redacted = { kind: "redacted" };
  const visible = { kind: "scalar", value: "private-counterpart" };
  for (const [left, right] of [[redacted, visible], [visible, redacted], [redacted, redacted]]) {
    const result = diff(left, right);
    assert.deepEqual(result, [{ status: "redacted", path: [] }]);
    assert.equal(JSON.stringify(result).includes("private-counterpart"), false);
  }
  const result = diff(sanitize({ safe: "private-counterpart" }), sanitize({ safe: { password: "hidden" } }));
  assert.deepEqual(result, [{ status: "redacted", path: ["safe"] }]);
});

test("diff: excessive entries are redacted rather than partially exposed", () => {
  const input = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`field${i}`, i]));
  assert.deepEqual(diff(sanitize({}), sanitize(input)), [{ status: "redacted", path: [] }]);
});

test("audit: list, details, scoped filtering, pagination and sanitization", () => {
  const api = service(["monitoring.read"]);
  const all = value(api.listAuditLogs(query));
  assert(all.items.length > 0);
  assert(all.items.every((item) => item.scope.id === "demo-scope-a"));
  const secondPage = value(api.listAuditLogs({ page: 2, per_page: 2 }));
  assert.deepEqual(secondPage.items.map((item) => item.id), all.items.slice(2, 4).map((item) => item.id));
  assert.equal(secondPage.pagination.total, all.items.length);
  const matching = all.items.filter((item) => item.action === "UPDATE" && item.table_name === "demo_orders");
  const filtered = value(api.listAuditLogs({ page: 1, per_page: 1, action: "UPDATE", table_name: "demo_orders" }));
  assert.equal(filtered.pagination.total, matching.length);
  assert.equal(filtered.items[0].id, matching[0].id);
  assert.deepEqual(value(api.getAuditLogDetail(matching[0].id)), matching[0]);
  assert.equal(JSON.stringify(matching[0]).includes("fixture-placeholder"), false);
  assert.equal(matching[0].old_values.entries.password.kind, "redacted");
  const sample = all.items.find((item) => item.record_id !== null);
  const date = sample.created_at.slice(0, 10);
  for (const [field, filterValue] of [
    ["user_id", sample.actor.id], ["record_id", sample.record_id], ["action", sample.action],
    ["table_name", sample.table_name], ["from", date], ["to", date],
  ]) {
    const expected = all.items.filter((item) => {
      if (field === "user_id") return item.actor?.id === filterValue;
      if (field === "from") return item.created_at.slice(0, 10) >= filterValue;
      if (field === "to") return item.created_at.slice(0, 10) <= filterValue;
      return item[field] === filterValue;
    });
    const actual = value(api.listAuditLogs({ ...query, [field]: filterValue }));
    assert.deepEqual(actual.items.map((item) => item.id), expected.map((item) => item.id), field);
    assert.equal(actual.pagination.total, expected.length, field);
  }
  const narrowed = value(api.listAuditLogs({ ...query, user_id: sample.actor.id, record_id: sample.record_id, from: date, to: date }));
  assert(narrowed.items.some((item) => item.id === sample.id));
  status(api.listAuditLogs({ ...query, scope_id: "demo-scope-b" }), "validation");
});

test("audit: wildcard cannot cross Demo scope, including detail", () => {
  const a = service(["*"], "demo-scope-a");
  const b = service(["*"], "demo-scope-b");
  const aRows = value(a.listAuditLogs(query)).items;
  const bRows = value(b.listAuditLogs(query)).items;
  assert(bRows.every((item) => item.scope.id === "demo-scope-b"));
  assert.equal(aRows.some((item) => bRows.some((other) => other.id === item.id)), false);
  status(a.getAuditLogDetail(bRows[0].id), "validation");
  status(b.getAuditLogDetail(aRows[0].id), "validation");
  assert.equal(value(b.getAuditLogDetail(bRows[0].id)).id, bRows[0].id);
});

test("logs: monitoring permission is required for lists and details", () => {
  const api = service(["system.settings.read"]);
  for (const result of [api.listAuditLogs(query), api.getAuditLogDetail(1), api.listErrorLogs(query), api.getErrorLogDetail(1)]) {
    status(result, "forbidden");
  }
});

test("errors: severity, code, keyword, dates, pagination and detail", () => {
  const api = service(["monitoring.read"]);
  const all = value(api.listErrorLogs(query)).items;
  assert.deepEqual(new Set(all.map((item) => item.level)), new Set(["warning", "error", "critical"]));
  const sample = all.find((item) => item.level === "error");
  const date = sample.created_at.slice(0, 10);
  for (const [filter, expected] of [
    [{ level: "error" }, all.filter((item) => item.level === "error")],
    [{ error_code: sample.error_code }, all.filter((item) => item.error_code === sample.error_code)],
    [{ keyword: sample.error_code.toLowerCase() }, all.filter((item) => item.error_code === sample.error_code)],
    [{ from: date }, all.filter((item) => item.created_at.slice(0, 10) >= date)],
    [{ to: date }, all.filter((item) => item.created_at.slice(0, 10) <= date)],
  ]) {
    const actual = value(api.listErrorLogs({ ...query, ...filter }));
    assert.deepEqual(actual.items.map((item) => item.id), expected.map((item) => item.id));
    assert.equal(actual.pagination.total, expected.length);
  }
  const filtered = value(api.listErrorLogs({ ...query, level: "error", error_code: sample.error_code, keyword: sample.error_code.toLowerCase(), from: date, to: date }));
  assert.deepEqual(filtered.items.map((item) => item.id), [sample.id]);
  assert.deepEqual(value(api.getErrorLogDetail(sample.id)), sample);
  const first = value(api.listErrorLogs({ page: 1, per_page: 2, level: "warning" }));
  const second = value(api.listErrorLogs({ page: 2, per_page: 2, level: "warning" }));
  assert.equal(first.pagination.total, all.filter((item) => item.level === "warning").length);
  assert.equal(first.items.length, 2);
  assert(first.items.every((item) => !second.items.some((other) => item.id === other.id)));
  status(api.listErrorLogs({ ...query, level: "fatal" }), "validation");
});

test("errors: safe response shape and no resolve or reopen operations", () => {
  const api = service(["monitoring.read"]);
  assert.equal("resolveErrorLog" in api, false);
  assert.equal("reopenErrorLog" in api, false);
  for (const item of value(api.listErrorLogs(query)).items) {
    for (const key of ["stack", "stack_trace", "context", "raw_context", "is_resolved", "token"]) {
      assert.equal(key in item, false);
      assert.equal(key in value(api.getErrorLogDetail(item.id)), false);
    }
  }
});

test("settings: group/key filters and valid typed updates persist only in instance", () => {
  const api = service(["system.settings.read", "system.settings.update"]);
  const initial = value(api.listSettings({}));
  assert(initial.length > 0);
  assert(value(api.listSettings({ group: "system" })).every((item) => item.group === "system"));
  assert.equal(value(api.listSettings({ key: "demo.system.display_name" })).length, 1);
  assert.deepEqual(value(api.listSettings({ key: "demo.system" })), []);
  for (const [key, newValue] of [
    ["demo.system.display_name", "New Demo"],
    ["demo.pagination.default_page_size", 100],
    ["demo.system.maintenance_mode", true],
  ]) {
    assert.equal(value(api.updateSetting({ key, value: newValue })).value, newValue);
    assert.equal(value(api.listSettings({ key }))[0].value, newValue);
  }
});

test("settings: invalid updates, read-only and unknown keys do not mutate", () => {
  const api = service(["*"]);
  const before = value(api.listSettings({}));
  for (const input of [
    { key: "demo.system.version", value: "new" },
    { key: "unknown", value: true },
    { key: "demo.system.display_name", value: "" },
    { key: "demo.system.display_name", value: "x".repeat(101) },
    { key: "demo.pagination.default_page_size", value: 9 },
    { key: "demo.pagination.default_page_size", value: 10.5 },
    { key: "demo.session.timeout_minutes", value: 121 },
    { key: "demo.system.maintenance_mode", value: "true" },
    { key: "demo.pagination.default_page_size", value: Infinity },
  ]) {
    status(api.updateSetting(input), "validation");
    assert.deepEqual(value(api.listSettings({})), before);
  }
});

test("settings: read and update permissions are both required", () => {
  const input = { key: "demo.system.display_name", value: "changed" };
  const updateOnly = service(["system.settings.update"]);
  status(updateOnly.listSettings({}), "forbidden");
  status(updateOnly.updateSetting(input), "forbidden");
  const readOnly = service(["system.settings.read"]);
  const before = value(readOnly.listSettings({}));
  status(readOnly.updateSetting(input), "forbidden");
  assert.deepEqual(value(readOnly.listSettings({})), before);
});

test("services: instances and returned objects do not share mutable state", () => {
  const lifecycle = fakeLifecycle(["*"]);
  const a = createService(lifecycle);
  const b = createService(lifecycle);
  const key = "demo.system.display_name";
  value(a.updateSetting({ key, value: "changed" }));
  assert.equal(value(b.listSettings({ key }))[0].value, "Demo system");
  const settings = value(a.listSettings({}));
  settings[0].value = "tampered";
  settings.push({ key: "injected" });
  assert.equal(value(a.listSettings({ key }))[0].value, "changed");
  assert.deepEqual(value(a.listSettings({ key: "injected" })), []);
  const audit = value(a.listAuditLogs(query)).items.find((item) => item.old_values.kind === "object");
  const id = audit.id;
  audit.scope.id = "tampered";
  audit.actor.label = "tampered";
  audit.old_values.entries.injected = { kind: "scalar", value: "tampered" };
  assert.notEqual(value(a.getAuditLogDetail(id)).scope.id, "tampered");
  assert.notEqual(value(a.getAuditLogDetail(id)).actor.label, "tampered");
  assert.equal("injected" in value(a.getAuditLogDetail(id)).old_values.entries, false);
  const error = value(a.getErrorLogDetail(1));
  error.message = "tampered";
  assert.notEqual(value(a.getErrorLogDetail(1)).message, "tampered");
});

test("lifecycle: observed logout/login and stale service cannot access new instance", () => {
  login();
  const lifecycle = createDemoSessionLifecycle();
  try {
    const old = createApi(lifecycle);
    const callback = old.listSettings;
    value(old.updateSetting({ key: "demo.system.display_name", value: "old session" }));
    useAuthStore.getState().logout();
    status(callback({}), "unavailable");
    login();
    const fresh = createApi(lifecycle);
    assert.equal(value(fresh.listSettings({ key: "demo.system.display_name" }))[0].value, "Demo system");
    status(old.listSettings({}), "unavailable");
    status(callback({}), "unavailable");
  } finally { lifecycle.dispose(); }
});

test("lifecycle: Demo scope A to B to A invalidates every old service", () => {
  login();
  const lifecycle = createDemoSessionLifecycle();
  try {
    const a = createApi(lifecycle);
    const aId = value(a.listAuditLogs(query)).items[0].id;
    lifecycle.setDemoScope("demo-scope-b");
    status(a.listAuditLogs(query), "unavailable");
    const b = createApi(lifecycle);
    assert(value(b.listAuditLogs(query)).items.every((item) => item.scope.id === "demo-scope-b"));
    status(b.getAuditLogDetail(aId), "validation");
    lifecycle.setDemoScope("demo-scope-a");
    status(a.listAuditLogs(query), "unavailable");
    status(b.listAuditLogs(query), "unavailable");
    assert(value(createApi(lifecycle).listAuditLogs(query)).items.every((item) => item.scope.id === "demo-scope-a"));
  } finally { lifecycle.dispose(); }
});

test("lifecycle: permission revoke/regrant invalidates old instances", () => {
  login(["monitoring.read"]);
  const lifecycle = createDemoSessionLifecycle();
  try {
    const old = createApi(lifecycle);
    value(old.listAuditLogs(query));
    useAuthStore.setState({ permissions: [] });
    status(old.listAuditLogs(query), "unavailable");
    status(createApi(lifecycle).listAuditLogs(query), "forbidden");
    useAuthStore.setState({ permissions: ["monitoring.read"] });
    status(old.listAuditLogs(query), "unavailable");
    value(createApi(lifecycle).listAuditLogs(query));
  } finally { lifecycle.dispose(); }
});

test("lifecycle: unsubscribe, dispose and real scope changes", () => {
  login();
  const lifecycle = createDemoSessionLifecycle();
  let notifications = 0;
  const unsubscribe = lifecycle.subscribe(() => notifications++);
  const old = createApi(lifecycle);
  useBranchScopeStore.setState({ activeScope: { scope_type: "branch", branch_id: 1, warehouse_id: null } });
  assert.equal(notifications, 1);
  status(old.listSettings({}), "unavailable");
  unsubscribe();
  useBranchScopeStore.setState({ activeScope: { scope_type: "branch", branch_id: 2, warehouse_id: null } });
  assert.equal(notifications, 1);
  const current = createApi(lifecycle);
  lifecycle.dispose();
  lifecycle.dispose();
  assert.equal(lifecycle.getContext(), null);
  status(current.listSettings({}), "unavailable");
  assert.throws(() => lifecycle.subscribe(() => {}));
  useBranchScopeStore.setState({ activeScope: null });
  assert.equal(notifications, 1);
});

test("API mode: real mode rejects every operation without constructing mock service", () => {
  const lifecycle = {
    getContext() { throw new Error("mock must not be constructed"); },
  };
  const api = createRealApi(lifecycle);
  for (const result of [
    api.listAuditLogs(query), api.getAuditLogDetail(1), api.listErrorLogs(query),
    api.getErrorLogDetail(1), api.listSettings({}), api.updateSetting({ key: "x", value: true }),
  ]) assert.deepEqual(result, { status: "unavailable", reason: "real-mode" });
});

test("API mode: mock service operations use neither fetch nor storage", () => {
  login();
  const lifecycle = createDemoSessionLifecycle();
  const previousFetch = globalThis.fetch;
  const previousXhr = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
  let fetchCalls = 0;
  let xhrCalls = 0;
  globalThis.fetch = () => { fetchCalls++; throw new Error("Unexpected HTTP request"); };
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    value: class { constructor() { xhrCalls++; throw new Error("Unexpected XMLHttpRequest"); } },
  });
  storageCalls = 0;
  try {
    const api = createApi(lifecycle);
    value(api.listAuditLogs(query));
    value(api.getAuditLogDetail(1));
    value(api.listErrorLogs(query));
    value(api.getErrorLogDetail(1));
    value(api.listSettings({}));
    value(api.updateSetting({ key: "demo.system.display_name", value: "Demo" }));
    lifecycle.setDemoScope("demo-scope-b");
    assert.equal(fetchCalls, 0);
    assert.equal(xhrCalls, 0);
    assert.equal(storageCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousXhr) Object.defineProperty(globalThis, "XMLHttpRequest", previousXhr);
    else delete globalThis.XMLHttpRequest;
    lifecycle.dispose();
  }
});
