import type { CustomerProfile } from "@/core/stores/useCustomerAuthStore";
import type { AddressBookRecord } from "@/features/address-book/api/address-book.api";
import type { PickupRequestRecord } from "@/features/my-shipments/types/my-shipments.types";

export interface AccountMeUser {
  public_id: string;
  full_name: string;
  email: string;
  phone_masked: string;
  employee_code: string | null;
  user_type: string;
  must_change_password: boolean;
}

export interface AccountMeData {
  user: AccountMeUser;
  roles: string[];
  permissions: string[];
  branch_scopes: string[];
  customer?: CustomerProfile | null;
}

export interface AccountDashboardStats {
  totalRequests: number;
  inProgressCount: number;
  completedCount: number;
  issueCount: number;
  addressCount: number;
  defaultAddress: AddressBookRecord | null;
}

export interface AccountDashboardData {
  me: AccountMeData | null;
  pickupRequests: PickupRequestRecord[];
  addresses: AddressBookRecord[];
}

export interface AccountApiErrorInfo {
  message: string;
  fieldErrors: Record<string, string>;
}

export type AccountDashboardTab =
  | "overview"
  | "profile"
  | "activity"
  | "security";

export type AccountSubModal =
  | "pickup"
  | "address-book"
  | "shipments"
  | "rate-calculator"
  | "tracking"
  | "branches";
