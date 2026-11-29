import { test } from "node:test";
import assert from "node:assert/strict";
import { createDemoCompensationService } from "../api/compensations.mock.ts";
import {
  createDemoCompensationApprovalSchema,
  demoCompensationProposalSchema,
  demoVndSchema,
} from "../schemas/compensations.schema.ts";

const branch = () => ({ scope_type: "branch", branch_id: 3, warehouse_id: null });
const postOffice = () => ({ scope_type: "post_office", branch_id: 4, warehouse_id: null });
const context = (overrides = {}) => ({
  isMockMode: true,
  isAuthenticated: true,
  actorId: "ACTOR-DEMO",
  token: "session-demo",
  permissions: ["compensation.read", "compensation.create", "compensation.approve"],
  scopes: [branch(), postOffice()],
  activeScope: branch(),
  activeBranchId: 3,
  activeWarehouseId: null,
  ...overrides,
});
const setup = (overrides = {}) => {
  const current = context(overrides);
  return { current, service: createDemoCompensationService(() => current) };
};
const proposal = (overrides = {}) => ({
  incident_id: "3",
  shipment_id: "103",
  scope: branch(),
  claimed_amount: 100000,
  evidence_urls: [],
  ...overrides,
});
const createInput = (overrides = {}) => ({
  incident_id: "3",
  claimed_amount: 100000,
  evidence_urls: [],
  ...overrides,
});
const approval = (overrides = {}) => ({
  compensation_method: "bank_transfer",
  approved_amount: 100000,
  allocation_method: "company_100",
  company_liability_amount: 100000,
  staff_liability_amount: 0,
  responsible_user_id: null,
  ...overrides,
});
function value(result) {
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.data;
}
function error(result, code) {
  assert.equal(result.ok, false, JSON.stringify(result));
  assert.equal(result.code, code);
  return result;
}

test("TEST-01: money validates positive amounts and rejects unsafe values", () => {
  assert.equal(demoVndSchema.safeParse(0).success, true);
  assert.equal(demoVndSchema.safeParse(Number.MAX_SAFE_INTEGER).success, true);
  assert.equal(demoCompensationProposalSchema.safeParse(proposal()).success, true);
  assert.equal(createDemoCompensationApprovalSchema(proposal()).safeParse(approval()).success, true);
  for (const amount of [-1, 0, 0.1, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, "", "100"]) {
    assert.equal(demoCompensationProposalSchema.safeParse(proposal({ claimed_amount: amount })).success, false);
    assert.equal(createDemoCompensationApprovalSchema(proposal()).safeParse(approval({ approved_amount: amount })).success, false);
  }
});

test("TEST-01: approval rejects claims exceeded, unbalanced sums and overflow", () => {
  const schema = createDemoCompensationApprovalSchema(proposal());
  assert.equal(schema.safeParse(approval({ approved_amount: 100001, company_liability_amount: 100001 })).success, false);
  assert.equal(schema.safeParse(approval({ company_liability_amount: 99999 })).success, false);
  const overflow = createDemoCompensationApprovalSchema(proposal({ claimed_amount: Number.MAX_SAFE_INTEGER }))
    .safeParse(approval({
      approved_amount: Number.MAX_SAFE_INTEGER,
      allocation_method: "shared",
      company_liability_amount: Number.MAX_SAFE_INTEGER,
      staff_liability_amount: 1,
      responsible_user_id: "201",
    }));
  assert.equal(overflow.success, false);
  assert.ok(overflow.error.issues.some((issue) =>
    issue.path.join(".") === "staff_liability_amount" && issue.message.includes("an toàn")));
});

test("TEST-02: evidence accepts empty list and safe HTTPS; rejects invalid evidence", () => {
  for (const evidence_urls of [[], ["https://incident.mock.invalid/evidence/demo"]]) {
    assert.equal(demoCompensationProposalSchema.safeParse(proposal({ evidence_urls })).success, true);
  }
  const invalid = [
    [""], ["  "], ["javascript:alert(1)"], ["data:image/png;base64,abc"],
    ["http://example.test/a"], ["https://user:pass@example.test/a"],
    ["https://EXAMPLE.test/a", "https://example.test/a"],
    Array.from({ length: 11 }, (_, i) => `https://example.test/${i}`),
    [`https://example.test/${"a".repeat(500)}`],
  ];
  for (const evidence_urls of invalid) {
    assert.equal(demoCompensationProposalSchema.safeParse(proposal({ evidence_urls })).success, false);
  }
});

test("TEST-03: method belongs to approval, not proposal", () => {
  const result = demoCompensationProposalSchema.safeParse(proposal());
  assert.equal(result.success, true);
  assert.equal("compensation_method" in result.data, false);
  assert.equal(demoCompensationProposalSchema.safeParse(proposal({ compensation_method: "bank_transfer" })).success, false);
  const schema = createDemoCompensationApprovalSchema(proposal());
  const { compensation_method, ...withoutMethod } = approval();
  assert.equal(compensation_method, "bank_transfer");
  assert.equal(schema.safeParse(withoutMethod).success, false);
  assert.equal(schema.safeParse(approval({ compensation_method: "invalid" })).success, false);
  for (const method of ["bank_transfer", "cash_voucher", "invoice_offset"]) {
    const parsed = schema.safeParse(approval({ compensation_method: method }));
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.compensation_method, method);
  }
});

test("TEST-03: approval uses stored claim and rejects caller-supplied claim", () => {
  const { service } = setup();
  const before = value(service.list());
  error(service.approve("COMP-DEMO-001", approval({
    approved_amount: 100001,
    company_liability_amount: 100001,
  })), "VALIDATION_FAILED");
  error(service.approve("COMP-DEMO-001", approval({
    approved_amount: 100001,
    company_liability_amount: 100001,
    claimed_amount: 200000,
  })), "VALIDATION_FAILED");
  assert.deepEqual(value(service.list()), before);
});

test("TEST-04: create uses internal incident and scope, and removes eligibility", () => {
  const { service } = setup();
  const incident = value(service.listEligibleIncidents()).find((row) => row.id === "3");
  assert.ok(incident);
  const evidence_urls = ["https://incident.mock.invalid/evidence/new"];
  const created = value(service.createProposal(createInput({ evidence_urls })));
  assert.equal(created.status, "proposed");
  assert.equal(created.incident_id, incident.id);
  assert.equal(created.shipment_id, incident.shipment_id);
  assert.deepEqual(created.scope, branch());
  for (const field of [
    "compensation_method", "approved_amount", "allocation_method",
    "company_liability_amount", "staff_liability_amount", "responsible_user_id",
    "approved_by", "paid_by",
  ]) {
    assert.equal(field in created, false);
  }
  evidence_urls.push("https://incident.mock.invalid/evidence/other");
  assert.equal(value(service.detail(created.id)).evidence_urls.length, 1);
  assert.equal(value(service.listEligibleIncidents()).some((row) => row.id === incident.id), false);
  error(service.createProposal(createInput()), "DUPLICATE_PROPOSAL");
});

test("TEST-04: invalid, unknown, outside-scope and duplicate creations do not change state", () => {
  const { service } = setup();
  const before = value(service.list());
  const eligible = value(service.listEligibleIncidents());
  error(service.createProposal(createInput({ claimed_amount: -1 })), "VALIDATION_FAILED");
  error(service.createProposal(createInput({ scope: postOffice(), shipment_id: "106" })), "VALIDATION_FAILED");
  const outside = error(service.createProposal(createInput({ incident_id: "6" })), "NOT_AVAILABLE");
  const missing = error(service.createProposal(createInput({ incident_id: "999" })), "NOT_AVAILABLE");
  assert.deepEqual(outside, missing);
  error(service.createProposal(createInput({ incident_id: "1" })), "DUPLICATE_PROPOSAL");
  assert.deepEqual(value(service.list()), before);
  assert.deepEqual(value(service.listEligibleIncidents()), eligible);
});

test("TEST-05: each allocation can approve with a selected compensation method", () => {
  const variants = [
    approval({ compensation_method: "bank_transfer", responsible_user_id: "201" }),
    approval({ compensation_method: "cash_voucher", allocation_method: "staff_100", company_liability_amount: 0, staff_liability_amount: 100000, responsible_user_id: "201" }),
    approval({ compensation_method: "invoice_offset", allocation_method: "shared", company_liability_amount: 40000, staff_liability_amount: 60000, responsible_user_id: "202" }),
  ];
  for (const input of variants) {
    const { service, current } = setup();
    const result = value(service.approve("COMP-DEMO-001", input));
    assert.equal(result.status, "approved");
    assert.equal(result.compensation_method, input.compensation_method);
    assert.equal(result.allocation_method, input.allocation_method);
    assert.equal(result.company_liability_amount, input.company_liability_amount);
    assert.equal(result.staff_liability_amount, input.staff_liability_amount);
    assert.equal(result.responsible_user_id, input.staff_liability_amount ? input.responsible_user_id : null);
    assert.equal(result.approved_by, current.actorId);
    assert.equal("paid_by" in result, false);
    error(service.approve(result.id, input), "INVALID_STATUS");
  }
});

test("TEST-05: invalid allocation and missing or out-of-scope staff never mutate", () => {
  const { service } = setup();
  const before = value(service.list());
  for (const input of [
    approval({ company_liability_amount: 99999 }),
    approval({ allocation_method: "company_100", company_liability_amount: 90000, staff_liability_amount: 10000, responsible_user_id: "201" }),
    approval({ allocation_method: "staff_100", company_liability_amount: 10000, staff_liability_amount: 90000, responsible_user_id: "201" }),
    approval({ allocation_method: "shared", company_liability_amount: 100000, staff_liability_amount: 0 }),
    approval({ allocation_method: "staff_100", company_liability_amount: 0, staff_liability_amount: 100000, responsible_user_id: "" }),
  ]) {
    error(service.approve("COMP-DEMO-001", input), "VALIDATION_FAILED");
    assert.deepEqual(value(service.list()), before);
  }
  for (const id of ["203", "999"]) {
    error(service.approve("COMP-DEMO-001", approval({
      allocation_method: "staff_100", company_liability_amount: 0,
      staff_liability_amount: 100000, responsible_user_id: id,
    })), "INVALID_RESPONSIBLE_STAFF");
    assert.deepEqual(value(service.list()), before);
  }
});

test("TEST-06: read is required for every operation", () => {
  const { service } = setup({ permissions: ["compensation.create", "compensation.approve"] });
  for (const result of [
    service.list(), service.detail("COMP-DEMO-001"), service.listEligibleIncidents(),
    service.listResponsibleStaff(), service.createProposal(createInput()),
    service.approve("COMP-DEMO-001", approval()),
  ]) error(result, "PERMISSION_DENIED");
});

test("TEST-06: read-only, creator, approver and wildcard honor distinct permissions", () => {
  for (const [permissions, canCreate, canApprove] of [
    [["compensation.read"], false, false],
    [["compensation.read", "compensation.create"], true, false],
    [["compensation.read", "compensation.approve"], false, true],
    [["*"], true, true],
  ]) {
    const { service } = setup({ permissions });
    const before = value(service.list());
    const created = service.createProposal(createInput());
    if (canCreate) value(created);
    else {
      error(created, "PERMISSION_DENIED");
      assert.deepEqual(value(service.list()), before);
    }
    const beforeApproval = value(service.list());
    const reviewed = service.approve("COMP-DEMO-001", approval());
    if (canApprove) value(reviewed);
    else {
      error(reviewed, "PERMISSION_DENIED");
      assert.deepEqual(value(service.list()), beforeApproval);
    }
  }
});

test("TEST-07: branch and post office data are partitioned without existence leaks", () => {
  const a = setup().service;
  const b = setup({ activeScope: postOffice(), activeBranchId: 4 }).service;
  assert.deepEqual(value(a.list()).map((row) => row.incident_id), ["1", "2"]);
  assert.deepEqual(value(b.list()).map((row) => row.incident_id), ["4", "5"]);
  assert.deepEqual(value(a.listEligibleIncidents()).map((row) => row.id), ["3"]);
  assert.deepEqual(value(b.listEligibleIncidents()).map((row) => row.id), ["6"]);
  assert.deepEqual(value(a.listResponsibleStaff()).map((row) => row.id), ["201", "202"]);
  assert.deepEqual(value(b.listResponsibleStaff()).map((row) => row.id), ["203"]);
  const outside = error(a.detail("COMP-DEMO-003"), "NOT_AVAILABLE");
  const missing = error(a.detail("COMP-DEMO-NOT-EXIST"), "NOT_AVAILABLE");
  assert.deepEqual(outside, missing);
  assert.deepEqual(
    error(a.approve("COMP-DEMO-003", approval()), "NOT_AVAILABLE"),
    error(a.approve("COMP-DEMO-NOT-EXIST", approval()), "NOT_AVAILABLE"),
  );
});

test("TEST-07: wildcard cannot bypass an ungranted, mismatched or HQ scope", () => {
  for (const overrides of [
    { scopes: [postOffice()] },
    { scopes: [branch()], activeScope: { ...branch(), scope_type: "post_office" } },
    { scopes: [{ scope_type: "hq_all", branch_id: null, warehouse_id: null }], activeScope: { scope_type: "hq_all", branch_id: null, warehouse_id: null }, activeBranchId: null },
    { scopes: [{ scope_type: "hq_all", branch_id: null, warehouse_id: null }] },
  ]) {
    const { service } = setup({ permissions: ["*"], ...overrides });
    for (const result of [service.list(), service.createProposal(createInput()), service.approve("COMP-DEMO-001", approval())]) {
      error(result, "INVALID_SCOPE");
    }
  }
});

test("TEST-08: instances and nested response snapshots are independent", () => {
  const a = setup().service;
  const b = setup().service;
  const initial = value(b.list());
  const item = value(a.createProposal(createInput({ evidence_urls: ["https://incident.mock.invalid/evidence/1"] })));
  assert.deepEqual(value(b.list()), initial);
  item.scope.branch_id = 4;
  item.evidence_urls.push("https://incident.mock.invalid/evidence/changed");
  const saved = value(a.detail(item.id));
  assert.equal(saved.scope.branch_id, 3);
  assert.equal(saved.evidence_urls.length, 1);
  const expected = value(a.list());
  const list = value(a.list());
  list[0].scope.branch_id = 9;
  list[0].evidence_urls.length = 0;
  assert.deepEqual(value(a.list()), expected);
});

test("TEST-09: saved callbacks recheck revoked permissions", () => {
  const { current, service } = setup();
  const create = service.createProposal;
  const approve = service.approve;
  const before = value(service.list());
  current.permissions = ["compensation.read"];
  error(create(createInput()), "PERMISSION_DENIED");
  error(approve("COMP-DEMO-001", approval()), "PERMISSION_DENIED");
  assert.deepEqual(value(service.list()), before);
  current.permissions = [];
  error(service.list(), "PERMISSION_DENIED");
});

test("TEST-09: observed actor, token and scope changes invalidate saved callbacks", () => {
  for (const change of [
    (current) => { current.actorId = "ANOTHER-DEMO"; },
    (current) => { current.token = "new-session"; },
    (current) => { current.activeScope = postOffice(); current.activeBranchId = 4; },
  ]) {
    const { current, service } = setup();
    const original = context();
    const list = service.list;
    const create = service.createProposal;
    change(current);
    error(list(), "SESSION_CHANGED");
    Object.assign(current, original);
    error(create(createInput()), "SESSION_CHANGED");
  }
  const { current, service } = setup();
  const detail = service.detail;
  current.scopes = [postOffice()];
  error(detail("COMP-DEMO-001"), "INVALID_SCOPE");
});

test("TEST-10: disabled mock blocks every read and mutation, including after initialization", () => {
  for (const initiallyEnabled of [false, true]) {
    const { current, service } = setup({ isMockMode: initiallyEnabled });
    current.isMockMode = false;
    for (const result of [
      service.list(), service.detail("COMP-DEMO-001"), service.listEligibleIncidents(),
      service.listResponsibleStaff(), service.createProposal(createInput()),
      service.approve("COMP-DEMO-001", approval()),
    ]) error(result, "MOCK_DISABLED");
  }
});

test("TEST-11: failed operations preserve records and eligible incidents", () => {
  const { service } = setup();
  const records = value(service.list());
  const incidents = value(service.listEligibleIncidents());
  error(service.createProposal(createInput({ evidence_urls: ["javascript:alert(1)"] })), "VALIDATION_FAILED");
  error(service.approve("COMP-DEMO-001", approval({ approved_amount: 100001 })), "VALIDATION_FAILED");
  error(service.approve("COMP-DEMO-001", approval({ allocation_method: "staff_100", company_liability_amount: 0, staff_liability_amount: 100000, responsible_user_id: "203" })), "INVALID_RESPONSIBLE_STAFF");
  assert.deepEqual(value(service.list()), records);
  assert.deepEqual(value(service.listEligibleIncidents()), incidents);
});
