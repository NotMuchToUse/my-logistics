import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const port = 5261;
const routes = [
  "/auth", "/network-org", "/user-management", "/pricing-catalog", "/ops-config",
  "/pickup-dispatch", "/shipment-create", "/shipment-list", "/shipment-detail",
  "/shipment-bulk-import", "/shipment-exceptions", "/shipment-incidents",
  "/branch-approvals", "/waybill-print", "/warehouse-inbound", "/warehouse-bags",
  "/warehouse-outbound-linehaul", "/warehouse-outbound-delivery", "/warehouse-history",
  "/warehouse-history/01K00000000000000000000000",
  "/warehouse-audit", "/branch-cod-collection", "/branch-remittance", "/hq-finance",
  "/compensations", "/driver-gps-monitor", "/reports-analytics", "/system-logs-settings",
];
const server = await createServer({ define: { "import.meta.env.VITE_USE_MOCK": '"true"' }, server: { host: "127.0.0.1", port, strictPort: true } });
await server.listen();
const profile = await mkdtemp(join(tmpdir(), "admin-preview-cdp-"));
const browser = spawn(process.env.KHA50_BROWSER_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: "ignore" });
const pending = new Map();
const errors = [];
const apiRequests = [];
let socket;
let sessionId;
let id = 0;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  let debugPort;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { debugPort = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; break; }
    catch { await wait(100); }
  }
  assert.ok(debugPort, "Chrome DevTools did not start");
  const info = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json();
  socket = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const callback = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) callback.reject(new Error(JSON.stringify(message.error)));
      else callback.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
    else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
    else if (message.method === "Network.requestWillBeSent" && /\/api\/v\d+\//.test(message.params.request.url)) apiRequests.push(message.params.request.url);
  };
  const cdp = (method, params = {}, target = sessionId) => new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => { pending.delete(requestId); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(requestId, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id: requestId, method, params, ...(target ? { sessionId: target } : {}) }));
  });
  const evaluate = async (expression) => {
    const value = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.text);
    return value.result.value;
  };
  const until = async (expression, timeout = 15000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(expression)) return;
      await wait(100);
    }
    throw new Error(`Timed out waiting for ${expression}`);
  };
  const target = (await cdp("Target.getTargets", {}, null)).targetInfos.find((item) => item.type === "page");
  sessionId = (await cdp("Target.attachToTarget", { targetId: target.targetId, flatten: true }, null)).sessionId;
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1800, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: `http://127.0.0.1:${port}/login` });
  await until('!!document.querySelector("#identifier")');
  const setInput = async (selector, value) => {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "CTRL", code: "ControlLeft", modifiers: 2 });
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "A", code: "KeyA", windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "A", code: "KeyA", windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "CTRL", code: "ControlLeft" });
    await cdp("Input.insertText", { text: value });
  };
  await setInput("#identifier", "admin@vietstar.test");
  await setInput("#password", "Vietstar123!");
  await evaluate('document.querySelector("form button[type=submit]").click()');
  await until('location.pathname === "/shipment-list" && document.body.innerText.includes("Lê Hoàng Minh")');
  await until('document.querySelectorAll("nav[aria-label=\\"Phân hệ vận hành\\"] a").length >= 27');
  const sidebar = await evaluate('({ count: document.querySelectorAll("nav[aria-label=\\"Phân hệ vận hành\\"] a").length, labels: [...document.querySelectorAll("nav[aria-label=\\"Phân hệ vận hành\\"] a")].map(a => a.innerText.trim()) })');
  assert.equal(sidebar.count, 27, JSON.stringify(sidebar));
  const screenshot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const screenshotPath = new URL("./artifacts/admin-preview-sidebar.png", import.meta.url);
  await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));

  const results = [];
  for (const route of routes) {
    await cdp("Page.navigate", { url: `http://127.0.0.1:${port}${route}` });
    await until('!!document.querySelector("main")');
    await wait(600);
    const state = await evaluate('({ path: location.pathname, heading: document.querySelector("main h1")?.innerText?.trim() ?? document.querySelector("main h2")?.innerText?.trim() ?? null, notFound: document.querySelector("main")?.innerText.includes("Không tìm thấy trang") ?? false, bodyLength: document.querySelector("main")?.innerText.trim().length ?? 0, denial: document.querySelector("main")?.innerText.includes("Không có quyền truy cập") ?? false })');
    assert.equal(state.path, route, `Redirected from ${route}: ${JSON.stringify(state)}`);
    assert.equal(state.notFound, false, `Route not found: ${route}`);
    assert.ok(state.heading && state.bodyLength > 30, `Blank/unrendered route: ${route}: ${JSON.stringify(state)}`);
    let sidebarClick = "not-applicable";
    if (route === "/warehouse-history/01K00000000000000000000000") {
      sidebarClick = "detail-route-no-dedicated-menu";
    } else {
      const hasSidebarLink = await evaluate(`!!document.querySelector(${JSON.stringify(`nav a[href="${route}"]`)})`);
      assert.equal(hasSidebarLink, true, `Route has no Sidebar entry: ${route}`);
      await evaluate(`document.querySelector(${JSON.stringify(`nav a[href="${route}"]`)}).click()`);
      await until(`location.pathname === ${JSON.stringify(route)} && !!document.querySelector("main h1")`);
      sidebarClick = "PASS";
    }
    results.push({ route, ...state, sidebarClick });
  }
  await evaluate('document.querySelector("#active-branch").click()');
  await until('!!document.querySelector("[role=option]")');
  const scopes = await evaluate('[...document.querySelectorAll("[role=option]")].map(option => option.innerText.trim())');
  assert.ok(scopes.some((scope) => scope.includes("Trung tâm vùng Đà Nẵng")));
  assert.ok(scopes.some((scope) => scope.includes("Chi nhánh Hà Nội")));
  assert.ok(scopes.some((scope) => scope.includes("Kho khai thác Đà Nẵng")));
  await evaluate('[...document.querySelectorAll("[role=option]")].find(option => option.innerText.includes("Chi nhánh Đà Nẵng") && !option.innerText.includes("Kho")).click()');
  await wait(300);
  const selectedScope = await evaluate('document.querySelector("#active-branch").innerText.trim()');
  assert.ok(selectedScope.includes("Chi nhánh Đà Nẵng"), `Branch switch failed: ${selectedScope}`);
  await evaluate('[...document.querySelectorAll("nav a")].find(link => link.getAttribute("href") === "/warehouse-history").click()');
  await until('location.pathname === "/warehouse-history" && document.body.innerText.includes("48 phiếu")');
  await evaluate('document.querySelector("tbody a").click()');
  await until('location.pathname.startsWith("/warehouse-history/") && !![...document.querySelectorAll("button")].find(button => button.innerText.includes("Mở khóa phiếu"))');
  await evaluate('[...document.querySelectorAll("button")].find(button => button.innerText.includes("Mở khóa phiếu")).click()');
  await until('!![...document.querySelectorAll("[role=dialog]")].find(dialog => dialog.innerText.includes("Mở khóa phiếu xuất kho"))');
  const warehousePreviewAction = await evaluate('document.querySelector("[role=dialog]").innerText.includes("Mô phỏng thao tác nhạy cảm")');
  assert.equal(warehousePreviewAction, true);
  await evaluate('[...document.querySelectorAll("[role=dialog] button")].find(button => button.innerText.includes("Hủy")).click()');
  await evaluate('[...document.querySelectorAll("nav a")].find(link => link.getAttribute("href") === "/waybill-print").click()');
  await until('location.pathname === "/waybill-print"');
  await until('!![...document.querySelectorAll("[role=tab]")].find(tab => tab.innerText.includes("In chứng từ")) && !![...document.querySelectorAll("[role=tab]")].find(tab => tab.innerText.includes("Dải mã"))');
  const waybillControls = await evaluate('[...document.querySelectorAll("[role=tab]")].map(tab => tab.innerText.trim())');
  await evaluate('document.querySelector("button[aria-label=\\"Đăng xuất\\"]").click()');
  await until('location.pathname === "/login"');
  const loggedOut = await evaluate('JSON.parse(localStorage.getItem("vietstar-internal-auth") || "{}").state');
  assert.equal(loggedOut.isAuthenticated, false);
  assert.deepEqual(loggedOut.roles, []);
  await cdp("Page.navigate", { url: `http://127.0.0.1:${port}/network-org` });
  await until('location.pathname === "/login"');
  await setInput("#identifier", "reception@vietstar.test");
  await setInput("#password", "Vietstar123!");
  await evaluate('document.querySelector("form button[type=submit]").click()');
  await until('location.pathname === "/shipment-list" && document.body.innerText.includes("Nguyễn Minh An")');
  assert.equal(await evaluate('!!document.querySelector("nav a[href=\\"/driver-gps-monitor\\"]")'), false);
  await cdp("Page.navigate", { url: `http://127.0.0.1:${port}/driver-gps-monitor` });
  await until('document.body.innerText.includes("Tài khoản này không được phép xem bản xem trước GPS")');
  const otherRole = await evaluate('({ role: document.body.innerText.includes("receptionist"), blocked: document.body.innerText.includes("Tài khoản này không được phép xem bản xem trước GPS") })');
  assert.deepEqual(otherRole, { role: true, blocked: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(apiRequests, [], "Mock Preview issued API requests");
  console.log(JSON.stringify({ status: "PASS", browser: info.Browser, sidebar, routes_checked: results.length, routes: results, sample_scopes: scopes, warehouse_mock_role_action: warehousePreviewAction ? "PASS" : "FAIL", waybill_controls: waybillControls, logout_and_protected_route: "PASS", other_role_isolation: "PASS", api_requests: apiRequests.length, runtime_errors: errors.length, screenshot: screenshotPath.pathname }, null, 2));
} finally {
  socket?.close(); browser.kill(); server.httpServer?.closeAllConnections();
  await Promise.race([server.close(), wait(2000)]);
  await wait(500);
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 }).catch(() => {});
}
