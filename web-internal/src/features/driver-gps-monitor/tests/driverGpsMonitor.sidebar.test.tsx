import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DynamicSidebar } from "@/layouts/components/DynamicSidebar";
import { useAuthStore } from "@/core/stores/useAuthStore";

describe("GPS sidebar preview visibility", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ isAuthenticated: false, roles: [], permissions: [] });
  });

  it("shows the GPS entry to Admin Mock in local development", () => {
    useAuthStore.setState({ isAuthenticated: true, roles: ["system_admin"], permissions: ["*"] });
    render(<MemoryRouter><DynamicSidebar /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Giám sát GPS tài xế" })).toBeTruthy();
  });

  it("does not expose the GPS preview to unrelated Mock roles", () => {
    useAuthStore.setState({ isAuthenticated: true, roles: ["receptionist"], permissions: ["*"] });
    render(<MemoryRouter><DynamicSidebar /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: "Giám sát GPS tài xế" })).toBeNull();
  });
});
