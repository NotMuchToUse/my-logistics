import { describe, expect, it } from "vitest";
import { createDriverGpsPopupContent } from "../driverGpsMonitor.popup";

describe("driver GPS popup content", () => {
  it("renders driver provided strings as text and never as executable markup", () => {
    const driver = {
      driver_id: "xss-demo",
      branch_id: 3,
      full_name: '<img src=x onerror="alert(1)">',
      employee_code: "<script>alert(1)</script>",
      role_label: null,
      latitude: 0,
      longitude: 0,
      speed_kmh: null,
      battery_percent: null,
      recorded_at: null,
    };
    const popup = createDriverGpsPopupContent(driver);
    expect(popup.textContent).toContain(driver.full_name);
    expect(popup.textContent).toContain(driver.employee_code);
    expect(popup.querySelector("img, script")).toBeNull();
  });
});
