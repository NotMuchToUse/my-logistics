import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import type { AddressBookRecord } from "@/features/address-book/api/address-book.api";
import type { PickupRequestRecord } from "@/features/my-shipments/types/my-shipments.types";
import {
  extractAccountApiError,
  fetchDashboardAddressesApi,
  fetchDashboardMeApi,
  fetchDashboardPickupRequestsApi,
} from "../api/account-dashboard.api";
import type {
  AccountDashboardStats,
  AccountMeData,
} from "../types/account-dashboard.types";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const IN_PROGRESS_STATUSES = new Set([
  "pending",
  "pending_pickup",
  "assigned",
  "accepted",
  "draft",
]);

const ISSUE_STATUSES = new Set(["cancelled", "pickup_failed"]);

function parseTimestamp(value: string): number {
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
    ? value
    : `${value.replace(" ", "T")}+07:00`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

function sortByNewest(
  items: readonly PickupRequestRecord[],
): PickupRequestRecord[] {
  return [...items].sort(
    (a, b) => parseTimestamp(b.created_at) - parseTimestamp(a.created_at),
  );
}

/* -------------------------------------------------------------------------- */
/* Hook                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Loads profile, pickup requests, and addresses whenever the dashboard opens.
 * Input: isOpen dialog state.
 * Output: account data, derived statistics, partial errors, and refresh action.
 */
export function useAccountDashboard(isOpen: boolean) {
  const isAuthenticated = useCustomerAuthStore(
    (state) => state.isAuthenticated,
  );
  const storeUser = useCustomerAuthStore((state) => state.user);
  const storeCustomer = useCustomerAuthStore((state) => state.customer);

  const [me, setMe] = useState<AccountMeData | null>(null);
  const [pickupRequests, setPickupRequests] = useState<PickupRequestRecord[]>(
    [],
  );
  const [addresses, setAddresses] = useState<AddressBookRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorWarnings, setErrorWarnings] = useState<string[]>([]);

  const requestIdRef = useRef(0);

  const loadDashboard = useCallback(async (): Promise<void> => {
    if (!isAuthenticated) {
      return;
    }

    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorWarnings([]);

    const [meResult, pickupResult, addressResult] = await Promise.allSettled([
      fetchDashboardMeApi(),
      fetchDashboardPickupRequestsApi(),
      fetchDashboardAddressesApi(),
    ]);

    if (requestId !== requestIdRef.current) {
      return;
    }

    const warnings: string[] = [];

    if (meResult.status === "fulfilled") {
      setMe(meResult.value);
    } else {
      warnings.push(
        `Thông tin tài khoản: ${extractAccountApiError(meResult.reason, "Không thể tải dữ liệu.").message}`,
      );
    }

    if (pickupResult.status === "fulfilled") {
      setPickupRequests(sortByNewest(pickupResult.value));
    } else {
      warnings.push(
        `Lịch sử yêu cầu: ${extractAccountApiError(pickupResult.reason, "Không thể tải dữ liệu.").message}`,
      );
    }

    if (addressResult.status === "fulfilled") {
      const sortedAddresses = [...addressResult.value].sort(
        (a, b) => Number(b.is_default) - Number(a.is_default),
      );
      setAddresses(sortedAddresses);
    } else {
      warnings.push(
        `Sổ địa chỉ: ${extractAccountApiError(addressResult.reason, "Không thể tải dữ liệu.").message}`,
      );
    }

    setErrorWarnings(warnings);
    setIsLoading(false);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isOpen || !isAuthenticated) {
      return;
    }

    void loadDashboard();

    return () => {
      requestIdRef.current += 1;
    };
  }, [isAuthenticated, isOpen, loadDashboard]);

  const stats = useMemo<AccountDashboardStats>(() => {
    let inProgressCount = 0;
    let completedCount = 0;
    let issueCount = 0;

    for (const item of pickupRequests) {
      if (ISSUE_STATUSES.has(item.status)) {
        issueCount += 1;
      } else if (
        item.status === "picked_up" ||
        item.shipment?.status === "delivered"
      ) {
        completedCount += 1;
      } else if (IN_PROGRESS_STATUSES.has(item.status)) {
        inProgressCount += 1;
      }
    }

    return {
      totalRequests: pickupRequests.length,
      inProgressCount,
      completedCount,
      issueCount,
      addressCount: addresses.length,
      defaultAddress: addresses.find((item) => item.is_default) ?? null,
    };
  }, [addresses, pickupRequests]);

  const resolvedCustomer = me?.customer ?? storeCustomer;
  const resolvedName =
    me?.user.full_name ||
    storeUser?.full_name ||
    resolvedCustomer?.full_name ||
    me?.user.email ||
    storeUser?.email ||
    "Tài khoản khách hàng";
  const resolvedEmail =
    me?.user.email || storeUser?.email || resolvedCustomer?.email || "";
  const resolvedPhoneMasked =
    me?.user.phone_masked || resolvedCustomer?.phone_masked || "";
  const mustChangePassword = Boolean(
    me?.user.must_change_password ?? storeUser?.must_change_password,
  );

  return {
    me,
    storeUser,
    customer: resolvedCustomer,
    resolvedName,
    resolvedEmail,
    resolvedPhoneMasked,
    mustChangePassword,
    pickupRequests,
    addresses,
    stats,
    isLoading,
    errorWarnings,
    refresh: loadDashboard,
  };
}
