import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { after, before, test } from "node:test";
import { createServer as createViteServer } from "vite";

let apiServer;
let viteServer;
let fetchPublicBranches;
let scenario = "directory";

function loadApi(mode) {
  process.env.VITE_USE_MOCK = mode;

  return createViteServer({
    configFile: path.resolve("vite.config.ts"),
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
}

async function loadRealApi() {
  viteServer = await loadApi("false");
  const apiModule = await viteServer.ssrLoadModule(
    "/src/features/branch-locator/api/branch-locator.api.ts",
  );
  const clientModule = await viteServer.ssrLoadModule(
    "/src/core/api/axiosClient.ts",
  );
  assert.equal(clientModule.USE_MOCK, false);
  clientModule.default.defaults.timeout = 100;
  fetchPublicBranches = apiModule.fetchPublicBranches;
}

before(async () => {
  apiServer = createHttpServer((request, response) => {
    if (scenario === "network-error") {
      request.socket.destroy();
      return;
    }

    if (scenario === "timeout") return;

    response.setHeader("Content-Type", "application/json");

    if (scenario === "http-500") {
      response.writeHead(500);
      response.end(JSON.stringify({
        success: false,
        error: { code: "500_INTERNAL_ERROR", message: "Server error" },
      }));
      return;
    }

    if (scenario === "http-429") {
      response.writeHead(429);
      response.end(JSON.stringify({
        success: false,
        error: { code: "429_TOO_MANY_REQUESTS", message: "Rate limited" },
      }));
      return;
    }

    const data = scenario === "directory"
      ? {
          branches: [{ id: 71, public_id: "live-branch", name: "Live branch" }],
          provinces: [],
          districts: [],
        }
      : scenario === "array-payload"
        ? []
        : { branches: [], provinces: null, districts: [] };

    response.end(JSON.stringify({ success: true, data }));
  });
  apiServer.listen(0, "127.0.0.1");
  await once(apiServer, "listening");

  const address = apiServer.address();
  process.env.VITE_API_BASE_URL = `http://127.0.0.1:${address.port}`;
  await loadRealApi();
});

after(async () => {
  if (viteServer) await viteServer.close();
  if (apiServer) {
    apiServer.close();
    await once(apiServer, "close");
  }
  delete process.env.VITE_API_BASE_URL;
  delete process.env.VITE_USE_MOCK;
});

test("Real API directory response is returned without fixture data", async () => {
  scenario = "directory";
  const directory = await fetchPublicBranches();

  assert.equal(directory.branches[0].public_id, "live-branch");
  assert.equal(directory.branches[0].name, "Live branch");
  assert.deepEqual(directory.provinces, []);
});

test("HTTP 500 is surfaced and a subsequent retry can succeed", async () => {
  scenario = "http-500";
  await assert.rejects(fetchPublicBranches(), (error) =>
    error.error?.code === "500_INTERNAL_ERROR",
  );

  scenario = "directory";
  const retried = await fetchPublicBranches();
  assert.equal(retried.branches[0].public_id, "live-branch");
});

test("HTTP 429 is surfaced without fixture fallback", async () => {
  scenario = "http-429";
  await assert.rejects(fetchPublicBranches(), (error) =>
    error.error?.code === "429_TOO_MANY_REQUESTS",
  );
});

test("network errors and timeouts reject without returning fixture branches", async () => {
  scenario = "network-error";
  await assert.rejects(fetchPublicBranches());

  scenario = "timeout";
  await assert.rejects(fetchPublicBranches());
});

test("branch API rejects payloads without real geography catalogs", async () => {
  scenario = "array-payload";
  await assert.rejects(fetchPublicBranches(), /danh mục địa giới/);

  scenario = "invalid-directory";
  await assert.rejects(fetchPublicBranches(), /cấu trúc không hợp lệ/);
});

test("Mock mode continues to load the fixture directory", async () => {
  await viteServer.close();
  viteServer = await loadApi("true");
  const apiModule = await viteServer.ssrLoadModule(
    "/src/features/branch-locator/api/branch-locator.api.ts",
  );
  const clientModule = await viteServer.ssrLoadModule(
    "/src/core/api/axiosClient.ts",
  );

  assert.equal(clientModule.USE_MOCK, true);
  const directory = await apiModule.fetchPublicBranches();
  assert.ok(directory.branches.length > 0);
  assert.ok(directory.provinces.length > 0);
});
