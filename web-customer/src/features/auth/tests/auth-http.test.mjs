import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { after, before, test } from "node:test";
import { createServer as createViteServer } from "vite";

let apiServer;
let viteServer;
let authApi;
let axiosClient;
let authStore;
let scenario = "login-success";
let lastRequest;
const persistedItems = new Map();

before(async () => {
  apiServer = createHttpServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      const payload = JSON.parse(body || "{}");
      lastRequest = {
        method: request.method,
        path: request.url,
        hasPassword: typeof payload.password === "string",
        hasIdentifier: typeof payload.identifier === "string",
        consentAccepted: payload.accepted_privacy_policy === true,
        consentOmitted: !Object.hasOwn(payload, "accepted_privacy_policy"),
        hasBearer: typeof request.headers.authorization === "string",
      };

      response.setHeader("Content-Type", "application/json");
      if (scenario === "login-failure" || scenario === "me-expired") {
        response.writeHead(401);
        response.end(JSON.stringify({
          success: false,
          error: { code: "401_UNAUTHORIZED", message: "Unauthorized" },
        }));
        return;
      }
      if (scenario === "register-no-consent") {
        response.writeHead(422);
        response.end(JSON.stringify({
          success: false,
          error: {
            code: "422_VALIDATION_ERROR",
            message: "Consent required",
            details: { accepted_privacy_policy: ["Required"] },
          },
        }));
        return;
      }

      response.end(JSON.stringify({
        success: true,
        message: "Accepted",
        data: {
          access_token: "synthetic-test-token",
          token_type: "Bearer",
          expires_at: "2026-12-02T00:00:00Z",
          user: { public_id: "synthetic-user", user_type: "customer" },
          customer: { public_id: "synthetic-customer", customer_type: "individual" },
          roles: ["customer_individual"],
          permissions: [],
        },
        meta: { timestamp: "2026-12-01T00:00:00Z" },
      }));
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
  globalThis.window = {
    localStorage: {
      getItem: (key) => persistedItems.get(key) ?? null,
      setItem: (key, value) => persistedItems.set(key, value),
      removeItem: (key) => persistedItems.delete(key),
    },
    location: { pathname: "/login", assign: () => undefined },
  };
  authApi = await viteServer.ssrLoadModule(
    "/src/features/auth/api/auth.api.ts",
  );
  const clientModule = await viteServer.ssrLoadModule(
    "/src/core/api/axiosClient.ts",
  );
  const storeModule = await viteServer.ssrLoadModule(
    "/src/core/stores/useCustomerAuthStore.ts",
  );
  axiosClient = clientModule.default;
  authStore = storeModule.useCustomerAuthStore;
  assert.equal(clientModule.USE_MOCK, false);
});

after(async () => {
  if (viteServer) await viteServer.close();
  if (apiServer) {
    apiServer.close();
    await once(apiServer, "close");
  }
  delete process.env.VITE_API_BASE_URL;
  delete process.env.VITE_USE_MOCK;
  delete globalThis.window;
});

test("Real login returns the intercepted success envelope without Mock credentials", async () => {
  scenario = "login-success";
  const response = await authApi.loginApi({
    email: "test-customer@example.invalid",
    password: "Synthetic-Password-42",
  });

  assert.equal(response.success, true);
  assert.equal(response.data.access_token, "synthetic-test-token");
  assert.equal(lastRequest.path, "/api/v1/auth/login");
  assert.equal(lastRequest.hasPassword, true);
  assert.equal(lastRequest.hasIdentifier, true);
  assert.equal(lastRequest.hasBearer, false);
});

test("Real login 401 fails and clears the previous local session", async () => {
  authStore.getState().login({
    user: { public_id: "synthetic-user", user_type: "customer" },
    customer: { public_id: "synthetic-customer" },
    token: "synthetic-expired-token",
  });
  scenario = "login-failure";

  await assert.rejects(
    authApi.loginApi({
      email: "invalid-customer@example.invalid",
      password: "Synthetic-Password-43",
    }),
    (error) => error.error?.code === "401_UNAUTHORIZED",
  );

  assert.equal(authStore.getState().token, null);
  assert.equal(authStore.getState().isAuthenticated, false);
});

test("a missing registration consent is sent to Backend validation and not Mocked", async () => {
  scenario = "register-no-consent";

  await assert.rejects(
    authApi.registerCustomerApi({
      full_name: "Synthetic Customer",
      email: "register@example.invalid",
      phone: "0900000000",
      password: "Synthetic-Password-44",
    }),
    (error) => error.error?.code === "422_VALIDATION_ERROR",
  );

  assert.equal(lastRequest.path, "/api/v1/auth/register");
  assert.equal(lastRequest.consentOmitted, true);
});

test("an expired Bearer token receives 401 and clears the local session", async () => {
  authStore.getState().login({
    user: { public_id: "synthetic-user", user_type: "customer" },
    customer: { public_id: "synthetic-customer" },
    token: "synthetic-expired-token",
  });
  scenario = "me-expired";

  await assert.rejects(
    axiosClient.get("/api/v1/auth/me"),
    (error) => error.error?.code === "401_UNAUTHORIZED",
  );

  assert.equal(lastRequest.path, "/api/v1/auth/me");
  assert.equal(lastRequest.hasBearer, true);
  assert.equal(authStore.getState().token, null);
});
