import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const portNumber = 5237;
const server = await createServer({ define: { "import.meta.env.VITE_USE_MOCK": '"true"' }, server: { host: "127.0.0.1", port: portNumber, strictPort: true } });
await server.listen();
const apiServer = await createServer({ define: { "import.meta.env.VITE_USE_MOCK": '"false"' }, server: { host: "127.0.0.1", port: portNumber + 1, strictPort: true } });
await apiServer.listen();
const profile = await mkdtemp(join(tmpdir(), "kha50-gps-cdp-"));
const browserPath = process.env.KHA50_BROWSER_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = spawn(browserPath, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-gpu-sandbox", "--disable-gpu-compositing", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: ["ignore", "ignore", "ignore"] });
const pending = new Map();
const runtimeErrors = [];
const tileNetwork = [];
const tileRequests = new Map();
const results = [];
let socket;
let sessionId;
let requestId = 0;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; break; }
    catch { await wait(100); }
  }
  assert.ok(port, "Chrome DevTools port did not start");
  const browserInfo = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  socket = new WebSocket(browserInfo.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const callback = pending.get(message.id); pending.delete(message.id);
      if (message.error) callback.reject(new Error(JSON.stringify(message.error)));
      else callback.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") runtimeErrors.push(message.params.exceptionDetails.text);
    else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") runtimeErrors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
    else if (message.method === "Network.requestWillBeSent" && message.params.request.url.includes("tile.openstreetmap.org")) tileRequests.set(message.params.requestId, message.params.request.url);
    else if (message.method === "Network.responseReceived" && message.params.response.url.includes("tile.openstreetmap.org")) tileNetwork.push({ url: message.params.response.url, status: message.params.response.status, blocked: message.params.response.headers["x-blocked"] ?? null });
    else if (message.method === "Network.loadingFailed" && tileRequests.has(message.params.requestId)) tileNetwork.push({ url: tileRequests.get(message.params.requestId), failure: message.params.errorText });
  };
  const cdp = (method, params = {}, targetSession = sessionId) => new Promise((resolve, reject) => {
    const id = ++requestId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id, method, params, ...(targetSession ? { sessionId: targetSession } : {}) }));
  });
  const evaluate = async (expression) => {
    const result = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async (expression, timeout = 12000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await evaluate(expression)) return;
      await wait(60);
    }
    throw new Error(`Timed out waiting for ${expression}`);
  };
  const replaceSearch = async (value) => {
    await evaluate('document.querySelector("input[aria-label=\\\"Tìm tài xế\\\"]").focus()');
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "CTRL", code: "ControlLeft", modifiers: 2 });
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "A", code: "KeyA", windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "A", code: "KeyA", windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "CTRL", code: "ControlLeft" });
    if (value) await cdp("Input.insertText", { text: value });
    else await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 });
  };
  const target = (await cdp("Target.getTargets", {}, null)).targetInfos.find((item) => item.type === "page");
  assert.ok(target);
  sessionId = (await cdp("Target.attachToTarget", { targetId: target.targetId, flatten: true }, null)).sessionId;
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Network.enable");

  for (const width of [375, 768, 1280, 1920]) {
    await cdp("Emulation.setDeviceMetricsOverride", { width, height: 980, deviceScaleFactor: 1, mobile: false });
    await cdp("Page.navigate", { url: `http://127.0.0.1:${portNumber}/src/features/driver-gps-monitor/tests/browser-harness.html` });
    await until('document.querySelectorAll(".leaflet-marker-icon").length === 2');
    await until('!!document.querySelector(".leaflet-control-attribution a[href*=openstreetmap]")');
    await until('[...document.querySelectorAll("img.leaflet-tile")].length > 0 && [...document.querySelectorAll("img.leaflet-tile")].every((tile) => tile.complete)', 12000);

    const initial = await evaluate(`(() => {
      const map = document.querySelector(".driver-gps-map");
      const table = document.querySelector("table");
      const rows = [...document.querySelectorAll("tbody tr")];
      return { width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, scrollWidth: document.documentElement.scrollWidth, mapHeight: map.getBoundingClientRect().height, rows: rows.length, tiles: document.querySelectorAll("img.leaflet-tile").length, loadedTiles: [...document.querySelectorAll("img.leaflet-tile")].filter((tile) => tile.complete && tile.naturalWidth > 0).length, tileError: !!document.querySelector(".driver-gps-tile-alert"), tileErrorMessage: document.querySelector(".driver-gps-tile-alert")?.innerText.includes("Danh sách tài xế") ?? false, attribution: !!document.querySelector(".leaflet-control-attribution a[href*=openstreetmap]"), hasDemoLabel: document.body.innerText.includes("Dữ liệu mẫu · Mock"), branchLabel: document.body.innerText.includes("Chi nhánh mẫu"), branchSwitcher: !!document.querySelector("#active-branch"), tableScroller: getComputedStyle(table.closest(".driver-gps-table-wrap")).overflowX, wide: [...document.querySelectorAll("body *")].filter((el) => el.scrollWidth > el.clientWidth + 2).slice(0, 8).map((el) => ({ tag: el.tagName, className: typeof el.className === "string" ? el.className : "", clientWidth: el.clientWidth, scrollWidth: el.scrollWidth })) };
    })()`);
    assert.equal(initial.width, width);
    assert.equal(initial.overflow, false, JSON.stringify(initial));
    assert.ok(initial.mapHeight >= 320);
    assert.equal(initial.rows, 3);
    assert.ok(initial.tiles > 0);
    assert.equal(initial.attribution, true);
    if (initial.loadedTiles < initial.tiles) {
      assert.equal(initial.tileError, true);
      assert.equal(initial.tileErrorMessage, true);
    }
    assert.equal(initial.hasDemoLabel, true);
    assert.equal(initial.branchLabel, true);
    assert.equal(initial.branchSwitcher, true);

    await evaluate('document.querySelector(".leaflet-marker-icon").click()');
    await until('!!document.querySelector(".leaflet-popup-content")');
    assert.equal(await evaluate('document.querySelector("tbody tr").className.includes("bg-primary/5")'), true);
    const markerKeyboard = await evaluate('(() => { const marker = document.querySelector(".leaflet-marker-icon"); const focusable = Number(marker.getAttribute("tabindex")) >= 0; marker.focus(); marker.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return { focusable, active: document.activeElement === marker }; })()');
    assert.deepEqual(markerKeyboard, { focusable: true, active: true });
    const initialTileZoom = await evaluate('Math.max(...[...document.querySelectorAll("img.leaflet-tile")].map((tile) => Number(new URL(tile.src).pathname.split("/").at(-3))))');
    await evaluate('document.querySelector(".leaflet-control-zoom-in").click()');
    await until(`Math.max(...[...document.querySelectorAll("img.leaflet-tile")].map((tile) => Number(new URL(tile.src).pathname.split("/").at(-3)))) !== ${JSON.stringify(initialTileZoom)}`);
    await evaluate('document.querySelector(".driver-gps-map").scrollIntoView({ block: "center" })');
    const beforePan = await evaluate('document.querySelector(".leaflet-marker-icon").getBoundingClientRect().left');
    const mapRect = await evaluate('(() => { const r = document.querySelector(".driver-gps-map").getBoundingClientRect(); return { x: r.x + r.width * 0.8, y: r.y + r.height * 0.8 }; })()');
    await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: mapRect.x, y: mapRect.y, button: "left", buttons: 1 });
    await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: mapRect.x - 45, y: mapRect.y - 25, button: "left", buttons: 1 });
    await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: mapRect.x - 45, y: mapRect.y - 25, button: "left", buttons: 0 });
    const afterPan = await evaluate('document.querySelector(".leaflet-marker-icon").getBoundingClientRect().left');
    assert.notEqual(afterPan, beforePan, JSON.stringify({ beforePan, afterPan, mapRect }));
    await replaceSearch("DEMO-DN-02");
    await until('document.querySelectorAll("tbody tr").length === 1');

    await replaceSearch("NO-SUCH-DRIVER");
    await until('document.querySelectorAll("tbody tr").length === 0');
    assert.equal(await evaluate('document.body.innerText.includes("Không có tài xế phù hợp")'), true);

    await replaceSearch("");
    await until('document.querySelectorAll("tbody tr").length === 3');
    await evaluate('document.querySelector("#active-branch").click()');
    await until('!!document.querySelector("[role=option]")');
    await evaluate('[...document.querySelectorAll("[role=option]")].find((option) => option.textContent.includes("Bưu cục mẫu")).click()');
    await until('document.querySelectorAll(".leaflet-marker-icon").length === 1');
    assert.equal(await evaluate('document.body.innerText.includes("Bưu cục mẫu")'), true);
    assert.equal(await evaluate('document.body.innerText.includes("Tài xế mẫu An")'), false);
    results.push({ ...initial, selection: "marker-table-sync", search: "PASS", branchSwitch: "PASS" });
    await wait(500);
    await cdp("Page.navigate", { url: "about:blank" });
  }

  await cdp("Page.navigate", { url: `http://127.0.0.1:${portNumber}/login` });
  await until('!!document.querySelector("#identifier")');
  await evaluate('localStorage.clear(); sessionStorage.clear()');
  await cdp("Page.reload");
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
  assert.equal(await evaluate('document.body.innerText.includes("system_admin")'), true, "Admin mock account did not complete real login");
  assert.equal(await evaluate('!!document.querySelector("a[href=\\"/driver-gps-monitor\\"]")'), true, "GPS menu item is not visible to Admin Mock");
  await cdp("Page.navigate", { url: `http://127.0.0.1:${portNumber}/driver-gps-monitor` });
  await until('location.pathname === "/driver-gps-monitor" && document.body.innerText.includes("Toàn hệ thống")');
  await evaluate('document.querySelector("#active-branch").click()');
  await until('!!document.querySelector("[role=option]")');
  await evaluate('[...document.querySelectorAll("[role=option]")].find((option) => option.textContent.includes("Chi nhánh Đà Nẵng")).click()');
  await until('document.querySelectorAll(".leaflet-marker-icon").length === 2');
  await until('document.querySelectorAll("tbody tr").length === 3');
  assert.equal(await evaluate('document.body.innerText.includes("Dữ liệu mẫu · Mock")'), true);
  await evaluate('document.querySelector(".leaflet-marker-icon").click()');
  await until('!!document.querySelector(".leaflet-popup-content")');
  const screenshot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const artifactDirectory = new URL("./artifacts/", import.meta.url);
  await mkdir(artifactDirectory, { recursive: true });
  const screenshotPath = new URL("./artifacts/driver-gps-monitor-admin.png", import.meta.url);
  await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));
  results.push({ check: "real-admin-login-sidebar-direct-route-branch-mock-data", result: "PASS", screenshot: screenshotPath.pathname });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: false });
  const mobileLayout = await evaluate('({ overflow: document.documentElement.scrollWidth > innerWidth, menuButton: !!document.querySelector("button[aria-label*=menu]") })');
  assert.equal(mobileLayout.overflow, false);
  assert.equal(mobileLayout.menuButton, true);
  await evaluate('document.querySelector("button[aria-label*=menu]").click()');
  await until('!![...document.querySelectorAll("a[href=\\"/driver-gps-monitor\\"]")].find((link) => link.getClientRects().length > 0)');
  results.push({ check: "admin-mobile-layout-and-sidebar", result: "PASS", ...mobileLayout });
  await cdp("Page.navigate", { url: "about:blank" });

  await cdp("Page.navigate", { url: `http://127.0.0.1:${portNumber + 1}/src/features/driver-gps-monitor/tests/browser-harness.html` });
  await until('document.body.innerText.includes("Chưa thể mở dữ liệu GPS thật")');
  const productionGate = await evaluate('({ blocked: document.body.innerText.includes("chưa có response contract GPS"), map: !!document.querySelector(".leaflet-container"), gpsRequests: performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/api/v1/reports/driver-gps")).length })');
  assert.deepEqual(productionGate, { blocked: true, map: false, gpsRequests: 0 });
  assert.ok(tileNetwork.every((request) => request.url && !/demo|driver|customer|token/i.test(request.url)));
  assert.deepEqual(runtimeErrors, []);
  console.log(JSON.stringify({ status: "PASS", browser: browserInfo.Browser, runtime_errors: runtimeErrors.length, production_gate: productionGate, tile_network: tileNetwork.slice(0, 12), checks: results }, null, 2));
} finally {
  socket?.close(); browser.kill(); server.httpServer?.closeAllConnections(); apiServer.httpServer?.closeAllConnections();
  await Promise.race([server.close(), wait(2000)]);
  await Promise.race([apiServer.close(), wait(2000)]);
  await rm(profile, { recursive: true, force: true });
}
