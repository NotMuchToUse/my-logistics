import { create } from "zustand";
import type {
  AccountDashboardTab,
  AccountSubModal,
} from "../types/account-dashboard.types";

interface AccountDashboardStoreState {
  isOpen: boolean;
  activeTab: AccountDashboardTab;
  activeSubModal: AccountSubModal | null;
  openDashboard: (tab?: AccountDashboardTab) => void;
  setOpen: (open: boolean) => void;
  setActiveTab: (tab: AccountDashboardTab) => void;
  openSubModal: (modal: AccountSubModal) => void;
  closeSubModal: () => void;
  closeAll: () => void;
}

/**
 * Global UI store controlling the account dashboard popup and nested action dialogs.
 */
export const useAccountDashboardStore = create<AccountDashboardStoreState>(
  (set) => ({
    isOpen: false,
    activeTab: "overview",
    activeSubModal: null,
    openDashboard: (tab = "overview") =>
      set({
        isOpen: true,
        activeTab: tab,
      }),
    setOpen: (open) =>
      set((state) => ({
        isOpen: open,
        activeSubModal: open ? state.activeSubModal : null,
      })),
    setActiveTab: (activeTab) => set({ activeTab }),
    openSubModal: (activeSubModal) =>
      set({
        isOpen: true,
        activeSubModal,
      }),
    closeSubModal: () => set({ activeSubModal: null }),
    closeAll: () =>
      set({
        isOpen: false,
        activeTab: "overview",
        activeSubModal: null,
      }),
  }),
);
