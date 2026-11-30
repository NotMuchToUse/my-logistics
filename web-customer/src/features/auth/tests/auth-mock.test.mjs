import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../../../../", import.meta.url);

async function readSource(path) {
  return readFile(new URL(path, root), "utf8");
}

test("Admin Preview route and Mock credentials are removed", async () => {
  const authApi = await readSource("src/features/auth/api/auth.api.ts");
  const constants = await readSource("src/features/auth/constants/auth.constants.ts");
  const router = await readSource("src/core/router/AppRouter.tsx");
  const loginForm = await readSource("src/features/auth/components/CustomerLoginForm.tsx");

  assert.doesNotMatch(router, /customer\/preview|admin-preview|PreviewPage/);
  assert.doesNotMatch(authApi, /admin@vietstar\.test|mock-admin-preview-token|system_admin/);
  assert.doesNotMatch(constants, /MOCK_ADMIN|admin@vietstar\.test|VietstarAdmin/);
  assert.doesNotMatch(loginForm, /Admin Preview|MOCK_ADMIN/);
});

test("legacy Admin sessions are cleared and cannot enter customer routes", async () => {
  const guard = await readSource("src/core/guards/ProtectedRoute.tsx");
  const header = await readSource("src/features/auth/components/HeaderAuthStatus.tsx");
  const loginHook = await readSource("src/features/auth/hooks/useCustomerLogin.ts");

  assert.match(guard, /user\?\.user_type !== "customer"/);
  assert.match(header, /user\?\.user_type === "system_admin"/);
  assert.match(header, /persist\.clearStorage\(\)/);
  assert.doesNotMatch(loginHook, /customer\/preview/);
  assert.match(loginHook, /navigate\("\/customer\/shipments"/);
});

test("customer header allows long account identifiers to shrink on mobile", async () => {
  const layout = await readSource("src/layouts/CustomerLayout.tsx");
  const publicLayout = await readSource("src/layouts/PublicLayout.tsx");
  const authStatus = await readSource(
    "src/features/auth/components/HeaderAuthStatus.tsx",
  );

  assert.match(layout, /HeaderAuthStatus className="flex min-w-0 items-center gap-2"/);
  assert.match(publicLayout, /HeaderAuthStatus className="hidden min-w-0 items-center gap-2 md:flex"/);
  assert.match(authStatus, /truncate font-medium/);
});

test("Mock registration creates unique customer identities and reserves demo accounts", async () => {
  const authApi = await readSource("src/features/auth/api/auth.api.ts");

  assert.match(authApi, /mock:customer:\$\{crypto\.randomUUID\(\)\}/);
  assert.match(authApi, /mock:customer-profile:\$\{crypto\.randomUUID\(\)\}/);
  assert.match(authApi, /MOCK_CUSTOMER_TEST_CREDENTIALS\.email/);
  assert.match(authApi, /mockRegisteredAccounts\.set\(email/);
  assert.match(authApi, /mockRegisteredAccounts\.get\(/);
  assert.match(authApi, /Email hoặc mật khẩu không chính xác/);
  assert.doesNotMatch(authApi, /localStorage.*password/i);
});

test("real shipment requests no longer fall back to mock records", async () => {
  const api = await readSource("src/features/my-shipments/api/my-shipments.api.ts");
  const realPath = api
    .split("if (USE_MOCK)")[1]
    ?.split("export async function cancelPickupRequestApi")[0];

  assert.ok(realPath);
  assert.match(realPath, /axiosClient\.get/);
  assert.doesNotMatch(realPath, /catch\s*\(/);
  const cancelMethod = api
    .split("export async function cancelPickupRequestApi")[1]
    ?.split("export async function")[0];
  assert.match(cancelMethod ?? "", /Hủy yêu cầu qua API thật đang BLOCKED/);
  assert.doesNotMatch(cancelMethod ?? "", /axiosClient\.patch/);
  assert.doesNotMatch(cancelMethod ?? "", /catch\s*\(/);
});

test("real branch requests surface API and directory errors without Mock fallback", async () => {
  const api = await readSource(
    "src/features/branch-locator/api/branch-locator.api.ts",
  );
  const realPath = api.split("const response = await axiosClient.get")[1];

  assert.ok(realPath);
  assert.doesNotMatch(realPath, /catch\s*\(/);
  assert.doesNotMatch(realPath, /mockDirectory/);
  assert.match(realPath, /Array\.isArray\(payload\)/);
  assert.match(realPath, /throw new Error\(/);
});

test("public tracking summary never renders sender or recipient names", async () => {
  const summary = await readSource("src/features/tracking/components/ShipmentSummaryCard.tsx");
  assert.doesNotMatch(summary, /shipment\.(sender_name|recipient_name)/);
  assert.match(summary, /sender_phone_masked/);
  assert.match(summary, /recipient_phone_masked/);
});

test("Mock pickup requests persist cumulatively and only pending requests can be cancelled", async () => {
  const api = await readSource("src/features/my-shipments/api/my-shipments.api.ts");
  assert.match(api, /const data = getMockDataStore\(owner\)/);
  assert.match(api, /const ownerData = getMockDataStore\(owner\)/);
  const mockApi = await readSource("src/features/my-shipments/api/my-shipments.mock.ts");
  assert.match(mockApi, /request\.status !== "pending"/);
  assert.match(mockApi, /expectedVersion/);
  assert.match(mockApi, /409_VERSION_CONFLICT/);
});
