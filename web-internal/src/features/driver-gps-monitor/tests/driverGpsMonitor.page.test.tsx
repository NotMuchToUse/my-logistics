import { afterEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => vi.stubEnv("VITE_USE_MOCK", "true"));
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DriverGpsMonitorPage } from "../pages/DriverGpsMonitorPage";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";

vi.mock("../components/DriverGpsMap", () => ({
  DriverGpsMap: ({ drivers, onSelect }: { drivers: { driver_id: string }[]; onSelect: (id: string) => void }) => <div data-testid="gps-map">{drivers.map(({ driver_id }) => <button key={driver_id} onClick={() => onSelect(driver_id)}>{driver_id}</button>)}</div>,
}));

describe("DriverGpsMonitorPage", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ isAuthenticated: false, roles: [], permissions: [] });
    useBranchScopeStore.setState({ scopes: [], activeScope: null, activeBranchId: null, activeWarehouseId: null });
  });

  it("allows Admin Mock only after choosing an explicitly scoped branch", () => {
    useAuthStore.setState({ isAuthenticated: true, roles: ["system_admin"], permissions: ["*"] });
    render(<DriverGpsMonitorPage />);
    expect(screen.getByRole("status").textContent).toContain("Chọn một chi nhánh");
    expect(screen.queryByText("Tài xế mẫu An")).toBeNull();
  });

  it("allows Admin Mock to see only fixtures from its selected granted branch", async () => {
    useAuthStore.setState({ isAuthenticated: true, roles: ["system_admin"], permissions: ["*"] });
    useBranchScopeStore.setState({
      scopes: [
        { scope_type: "hq_all", branch_id: null, warehouse_id: null, branch_name: "Toàn hệ thống", is_primary: true },
        { scope_type: "branch", branch_id: 3, warehouse_id: null, branch_name: "Chi nhánh Đà Nẵng" },
      ],
      activeScope: { scope_type: "branch", branch_id: 3, warehouse_id: null, branch_name: "Chi nhánh Đà Nẵng" },
      activeBranchId: 3,
      activeWarehouseId: null,
    });
    render(<DriverGpsMonitorPage />);
    expect(screen.getByText("Dữ liệu mẫu · Mock")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Tài xế mẫu An")).toBeTruthy());
    expect(screen.queryByText("Tài xế mẫu Dũng")).toBeNull();
  });

  it("denies roles outside the branch manager capability and Admin Mock preview", () => {
    useAuthStore.setState({ isAuthenticated: true, roles: ["system_dev"], permissions: ["*"] });
    render(<DriverGpsMonitorPage />);
    expect(screen.getByRole("alert").textContent).toContain("không được phép xem");
    expect(screen.queryByText("Tài xế mẫu An")).toBeNull();
  });

  it("scopes synthetic data to the active granted branch and labels it as Mock", async () => {
    useAuthStore.setState({ isAuthenticated: true, roles: ["branch_manager"], permissions: ["reports.read"] });
    useBranchScopeStore.setState({
      scopes: [
        { scope_type: "branch", branch_id: 3, warehouse_id: null, branch_name: "Chi nhánh mẫu", is_primary: true },
        { scope_type: "post_office", branch_id: 4, warehouse_id: null, branch_name: "Bưu cục mẫu" },
      ],
      activeScope: { scope_type: "branch", branch_id: 3, warehouse_id: null, branch_name: "Chi nhánh mẫu", is_primary: true },
      activeBranchId: 3,
      activeWarehouseId: null,
    });
    render(<DriverGpsMonitorPage />);
    expect(screen.getByText("Dữ liệu mẫu · Mock")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Tài xế mẫu An")).toBeTruthy());
    expect(screen.getByText("Tài xế mẫu Chi")).toBeTruthy();
    expect(screen.queryByText("Tài xế mẫu Dũng")).toBeNull();
    expect(screen.getAllByText("Chưa có dữ liệu ca làm việc").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "demo-driver-01" }));
    expect(screen.getByRole("row", { name: /Tài xế mẫu An/ }).className).toContain("bg-primary/5");
    fireEvent.change(screen.getByRole("textbox", { name: "Tìm tài xế" }), { target: { value: "DEMO-DN-02" } });
    expect(screen.getByText("Tài xế mẫu Bình")).toBeTruthy();
    expect(screen.queryByText("Tài xế mẫu An")).toBeNull();
    act(() => useAuthStore.setState({ isAuthenticated: false, roles: [], permissions: [] }));
    expect(screen.getByRole("alert").textContent).toContain("Không có dữ liệu GPS nào được hiển thị");
    expect(screen.queryByText("Tài xế mẫu Bình")).toBeNull();
  });
});
