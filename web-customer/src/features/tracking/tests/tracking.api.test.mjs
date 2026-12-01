import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { after, before, test } from "node:test";
import { createServer as createViteServer } from "vite";

let apiServer;
let viteServer;
let searchPublicTracking;
let trackingSearchSchema;
let activeRequests = 0;
let maxActiveRequests = 0;
let handledCodes = [];

before(async () => {
  apiServer = createHttpServer((request, response) => {
    const trackingCode = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname.split("/").at(-1),
    );
    activeRequests += 1;
    maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
    handledCodes.push(trackingCode);

    setTimeout(() => {
      activeRequests -= 1;
      response.setHeader("Content-Type", "application/json");

      if (trackingCode === "FAIL-CODE") {
        response.writeHead(404);
        response.end(JSON.stringify({
          success: false,
          error: { code: "404_NOT_FOUND", message: "Not found" },
        }));
        return;
      }

      response.end(JSON.stringify({
        success: true,
        data: {
          public_id: `public-${trackingCode}`,
          tracking_code: trackingCode,
          status: "in_transit",
        },
      }));
    }, 35);
  });
  apiServer.listen(0, "127.0.0.1");
  await once(apiServer, "listening");

  const address = apiServer.address();
  process.env.VITE_USE_MOCK = "false";
  process.env.VITE_API_BASE_URL = `http://127.0.0.1:${address.port}`;
  viteServer = await createViteServer({
    configFile: path.resolve("vite.config.ts"),
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });

  const apiModule = await viteServer.ssrLoadModule(
    "/src/features/tracking/api/tracking.api.ts",
  );
  searchPublicTracking = apiModule.searchPublicTracking;
  const schemaModule = await viteServer.ssrLoadModule(
    "/src/features/tracking/schemas/tracking.schema.ts",
  );
  trackingSearchSchema = schemaModule.trackingSearchSchema;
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

test("tracking search caps concurrent requests and isolates each code failure", async () => {
  const codes = [
    " code-1 ",
    "code-2",
    "fail-code",
    "code-1",
    "code-3",
    "code-4",
    "code-5",
    "code-6",
    "code-7",
  ];

  const results = await searchPublicTracking(codes);

  assert.equal(maxActiveRequests, 4);
  assert.equal(handledCodes.length, 8);
  assert.deepEqual(results.map((result) => result.tracking_code), [
    "CODE-1",
    "CODE-2",
    "FAIL-CODE",
    "CODE-3",
    "CODE-4",
    "CODE-5",
    "CODE-6",
    "CODE-7",
  ]);
  assert.ok(results[0].shipment);
  assert.match(results[2].error, /Not found/);
  assert.ok(results.slice(3).every((result) => result.shipment));
});

test("overlapping searches share the same four-request limit", async () => {
  activeRequests = 0;
  maxActiveRequests = 0;
  handledCodes = [];

  const olderSearch = searchPublicTracking([
    "OLD-1",
    "OLD-2",
    "OLD-3",
    "OLD-4",
    "OLD-5",
    "OLD-6",
  ]);
  const newerSearch = searchPublicTracking(["NEW-CODE"]);
  const [olderResults, newerResults] = await Promise.all([
    olderSearch,
    newerSearch,
  ]);

  assert.equal(maxActiveRequests, 4);
  assert.equal(olderResults.length, 6);
  assert.equal(newerResults[0].shipment.tracking_code, "NEW-CODE");
});

test("tracking request queue drains at 1, 4, 5, 10, and 20 codes", async (context) => {
  for (const count of [1, 4, 5, 10, 20]) {
    await context.test(`${count} codes`, async () => {
      activeRequests = 0;
      maxActiveRequests = 0;
      handledCodes = [];
      const results = await searchPublicTracking(
        Array.from({ length: count }, (_, index) => `BATCH-${count}-${index}`),
      );

      assert.equal(results.length, count);
      assert.equal(handledCodes.length, count);
      assert.ok(maxActiveRequests <= 4);
      assert.ok(results.every((result) => result.shipment));
      assert.equal(activeRequests, 0);
    });
  }
});

test("tracking form schema covers empty, malformed, whitespace, and duplicate codes", () => {
  assert.equal(trackingSearchSchema.safeParse({ tracking_codes: "   " }).success, false);
  assert.equal(trackingSearchSchema.safeParse({ tracking_codes: "A,,B" }).success, false);
  assert.equal(trackingSearchSchema.safeParse({ tracking_codes: "A B" }).success, false);
  assert.equal(trackingSearchSchema.safeParse({ tracking_codes: " A-1 , A-1 " }).success, true);
  assert.equal(trackingSearchSchema.safeParse({
    tracking_codes: Array.from({ length: 20 }, (_, index) => `C-${index}`).join(","),
  }).success, true);
});

test("Mock tracking still returns fixture data and isolates an unknown code", async () => {
  await viteServer.close();
  process.env.VITE_USE_MOCK = "true";
  viteServer = await createViteServer({
    configFile: path.resolve("vite.config.ts"),
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  const apiModule = await viteServer.ssrLoadModule(
    "/src/features/tracking/api/tracking.api.ts",
  );
  searchPublicTracking = apiModule.searchPublicTracking;
  const schemaModule = await viteServer.ssrLoadModule(
    "/src/features/tracking/schemas/tracking.schema.ts",
  );
  trackingSearchSchema = schemaModule.trackingSearchSchema;

  const results = await searchPublicTracking([
    "VS26112300004",
    "UNKNOWN-CODE",
  ]);

  assert.equal(results[0].shipment.tracking_code, "VS26112300004");
  assert.equal(results[1].error, "Không tìm thấy vận đơn");
});
