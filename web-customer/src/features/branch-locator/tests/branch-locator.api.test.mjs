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
let branchRequest;

function loadApi() {
  return createViteServer({
    configFile: path.resolve("vite.config.ts"),
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
}

async function loadRealApi() {
  viteServer = await loadApi();
  const apiModule = await viteServer.ssrLoadModule(
    "/src/features/branch-locator/api/branch-locator.api.ts",
  );
  const clientModule = await viteServer.ssrLoadModule(
    "/src/core/api/axiosClient.ts",
  );
  clientModule.default.defaults.timeout = 100;
  fetchPublicBranches = apiModule.fetchPublicBranches;
}

before(async () => {
  apiServer = createHttpServer((request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");
    const isBranchRequest = requestUrl.pathname === "/api/v1/public/branches";

    if (scenario === "network-error" && isBranchRequest) {
      request.socket.destroy();
      return;
    }

    if (scenario === "timeout" && isBranchRequest) return;

    response.setHeader("Content-Type", "application/json");

    if (isBranchRequest && scenario === "http-500") {
      response.writeHead(500);
      response.end(JSON.stringify({
        success: false,
        error: { code: "500_INTERNAL_ERROR", message: "Server error" },
      }));
      return;
    }

    if (isBranchRequest && scenario === "http-429") {
      response.writeHead(429);
      response.end(JSON.stringify({
        success: false,
        error: { code: "429_TOO_MANY_REQUESTS", message: "Rate limited" },
      }));
      return;
    }

    if (
      requestUrl.pathname === "/api/v1/public/provinces" ||
      requestUrl.pathname === "/api/v1/public/districts"
    ) {
      response.end(JSON.stringify({
        success: true,
        data: [],
        meta: {
          timestamp: "2026-12-01T00:00:00Z",
          pagination: { page: 1, per_page: 100, total: 0, total_pages: 0 },
        },
      }));
      return;
    }

    branchRequest = requestUrl;
    const data = scenario === "directory"
      ? [{
          public_id: "live-branch",
          code: "LIVE",
          name: "Live branch",
          branch_type: "post_office",
          province_id: 1,
          province_name: "Province",
          district_id: 2,
          district_name: "District",
          ward_id: 3,
          ward_name: "Ward",
          address_line: "Real address",
          latitude: 10,
          longitude: 106,
          hotline_phone: null,
          operating_hours: "08:00-17:00",
          accepts_counter_dropoff: true,
          distance_km: null,
        }]
      : [];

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

test("branch search sends the backend filter names and accepts the flat response", async () => {
  scenario = "directory";
  await fetchPublicBranches({
    province_id: 1,
    district_id: 2,
    keyword: "counter",
    accepts_counter_dropoff: true,
  });

  assert.equal(branchRequest.searchParams.get("province_id"), "1");
  assert.equal(branchRequest.searchParams.get("district_id"), "2");
  assert.equal(branchRequest.searchParams.get("search"), "counter");
  assert.equal(branchRequest.searchParams.get("accepts_counter_dropoff"), "1");
});
