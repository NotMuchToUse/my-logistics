import { describe, expect, it } from "vitest";
import { isAdminPreviewEnabled } from "../adminPreview";

const authenticatedAdmin = {
  isDevelopment: true,
  isMock: true,
  isAuthenticated: true,
  roles: ["system_admin"] as const,
};

describe("Admin Preview boundary", () => {
  it("enables preview only for an authenticated admin in local Mock development", () => {
    expect(isAdminPreviewEnabled(authenticatedAdmin)).toBe(true);
    expect(isAdminPreviewEnabled({ ...authenticatedAdmin, isDevelopment: false })).toBe(false);
    expect(isAdminPreviewEnabled({ ...authenticatedAdmin, isMock: false })).toBe(false);
    expect(isAdminPreviewEnabled({ ...authenticatedAdmin, isAuthenticated: false })).toBe(false);
    expect(isAdminPreviewEnabled({ ...authenticatedAdmin, roles: ["receptionist"] })).toBe(false);
  });
});
