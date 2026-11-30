import { describe, expect, it } from "vitest";
import { canAccessDriverGpsMock } from "../driverGpsMonitor.access";

const base = {
  isDevelopment: true,
  isMock: true,
  isAuthenticated: true,
  roles: [] as string[],
  permissions: [] as string[],
};

describe("driver GPS Mock access boundary", () => {
  it("allows system_admin only in authenticated local Mock development", () => {
    expect(canAccessDriverGpsMock({ ...base, roles: ["system_admin"] })).toBe(true);
    expect(canAccessDriverGpsMock({ ...base, isDevelopment: false, roles: ["system_admin"] })).toBe(false);
    expect(canAccessDriverGpsMock({ ...base, isMock: false, roles: ["system_admin"] })).toBe(false);
    expect(canAccessDriverGpsMock({ ...base, isAuthenticated: false, roles: ["system_admin"] })).toBe(false);
  });

  it("allows only the existing branch-manager Mock capability among other roles", () => {
    expect(canAccessDriverGpsMock({ ...base, roles: ["branch_manager"], permissions: ["reports.read"] })).toBe(true);
    expect(canAccessDriverGpsMock({ ...base, roles: ["branch_manager"], permissions: ["*"] })).toBe(false);
    expect(canAccessDriverGpsMock({ ...base, roles: ["system_dev"], permissions: ["*"] })).toBe(false);
    expect(canAccessDriverGpsMock({ ...base, roles: ["receptionist"], permissions: ["reports.read"] })).toBe(false);
  });
});
