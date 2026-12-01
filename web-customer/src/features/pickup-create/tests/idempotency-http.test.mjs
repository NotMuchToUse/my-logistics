import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { after, before, test } from "node:test";
import { createServer as createViteServer } from "vite";

let apiServer;
let viteServer;
let axiosClient;
let retryRequests;
let autoKeyRequest;
let responseNumber;

before(async () => {
  retryRequests = [];
  responseNumber = 0;
  apiServer = createHttpServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      const observation = {
        idempotencyKey: request.headers["idempotency-key"],
        payload: JSON.parse(body),
      };
      response.setHeader("Content-Type", "application/json");

      if (request.url === "/retry-operation") {
        retryRequests.push(observation);
        responseNumber += 1;
        if (responseNumber === 1) {
          response.writeHead(500);
          response.end(JSON.stringify({
            success: false,
            error: { code: "500_INTERNAL_ERROR", message: "Temporary failure" },
          }));
          return;
        }
      } else {
        autoKeyRequest = observation;
      }

      response.end(JSON.stringify({ success: true, data: { accepted: true } }));
    });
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
  const clientModule = await viteServer.ssrLoadModule(
    "/src/core/api/axiosClient.ts",
  );
  axiosClient = clientModule.default;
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

test("an explicit Idempotency-Key survives a network retry with its payload", async () => {
  const key = "01890fd7-4c31-4fba-8ccb-5f2740dbf980";
  const payload = { pickup_mode: "driver_pickup", estimated_parcel_count: 2 };
  const config = { headers: { "Idempotency-Key": key } };

  await assert.rejects(axiosClient.post("/retry-operation", payload, config));
  await axiosClient.post("/retry-operation", payload, config);

  assert.equal(retryRequests.length, 2);
  assert.ok(retryRequests.every((request) => request.idempotencyKey === key));
  assert.ok(retryRequests.every((request) =>
    JSON.stringify(request.payload) === JSON.stringify(payload),
  ));
});

test("Axios adds a UUID v4 only when the caller did not supply a key", async () => {
  await axiosClient.post("/generated-key-operation", { operation: "test" });

  assert.match(
    autoKeyRequest.idempotencyKey,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
});
