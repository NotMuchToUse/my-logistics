import { useId, useMemo } from "react";
import {
  CircleAlert,
  LoaderCircle,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  AddressBookCatalogs,
  AddressBookRecord,
} from "../api/address-book.api";
import type { AddressBookTypeFilter } from "../types/address-book.types";
import type { useAddressBook } from "../hooks/useAddressBook";
import { AddressCard, type AddressCardGeographyNames } from "./AddressCard";

type AddressBookListState = Pick<
  ReturnType<typeof useAddressBook>,
  | "addresses"
  | "filteredAddresses"
  | "addressTypeFilter"
  | "setAddressTypeFilter"
  | "isLoadingAddresses"
  | "listError"
  | "catalogError"
  | "isBackendUnavailable"
  | "isAddressListEmpty"
  | "hasNoFilteredAddresses"
  | "isSavingAddress"
  | "isDeletingAddress"
  | "capabilities"
  | "reloadAddresses"
  | "openAddForm"
  | "openEditForm"
  | "requestDeleteAddress"
>;

export interface AddressListProps {
  addressBook: AddressBookListState;
  geographyCatalogs: AddressBookCatalogs | null;
  embedded?: boolean;
}

const FILTER_LABELS: Record<AddressBookTypeFilter, string> = {
  all: "Tất cả",
  sender: "Gửi hàng",
  receiver: "Nhận hàng",
  both: "Gửi và nhận",
};

function resolveAddressGeography(
  address: AddressBookRecord,
  provinceMap: ReadonlyMap<number, string>,
): AddressCardGeographyNames {
  return {
    province:
      address.province_name ?? provinceMap.get(address.province_id) ?? null,
    ward: address.ward_name ?? null,
  };
}

function getActionUnavailableMessage(
  isBackendUnavailable: boolean,
  catalogError: string | null,
  listError: string | null,
): string {
  if (isBackendUnavailable) {
    return "Backend quản lý sổ địa chỉ chưa được kết nối.";
  }

  return (
    catalogError ??
    listError ??
    "Thao tác địa chỉ hiện chưa khả dụng trong phiên này."
  );
}

/**
 * Renders the customer address list with filter tabs and 2-level geography labels.
 * Hides its outer heading when embedded inside the AccountDashboardDialog sub-modal.
 */
export function AddressList({
  addressBook,
  geographyCatalogs,
  embedded = false,
}: AddressListProps) {
  const addButtonHelpId = useId();
  const {
    addresses,
    filteredAddresses,
    addressTypeFilter,
    setAddressTypeFilter,
    isLoadingAddresses,
    listError,
    catalogError,
    isBackendUnavailable,
    isAddressListEmpty,
    hasNoFilteredAddresses,
    isSavingAddress,
    isDeletingAddress,
    capabilities,
    reloadAddresses,
    openAddForm,
    openEditForm,
    requestDeleteAddress,
  } = addressBook;

  const provinceMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const province of geographyCatalogs?.provinces ?? []) {
      map.set(province.id, province.name);
    }
    return map;
  }, [geographyCatalogs]);

  const actionUnavailableMessage = getActionUnavailableMessage(
    isBackendUnavailable,
    catalogError,
    listError,
  );
  const isAddDisabled = !capabilities.canCreateAddress || isBackendUnavailable;
  const isInitialLoading = isLoadingAddresses && addresses.length === 0;
  const activeFilterLabel = FILTER_LABELS[addressTypeFilter];

  function handleFilterChange(value: string): void {
    if (value === "all" || value === "sender" || value === "receiver") {
      setAddressTypeFilter(value);
    }
  }

  function renderEmptyListAction() {
    if (!capabilities.canCreateAddress) {
      return undefined;
    }

    return (
      <Button type="button" onClick={openAddForm}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Thêm địa chỉ
      </Button>
    );
  }

  const addButton = (
    <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
      <Button
        type="button"
        disabled={isAddDisabled}
        aria-describedby={isAddDisabled ? addButtonHelpId : undefined}
        onClick={openAddForm}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Thêm địa chỉ
      </Button>
      {isAddDisabled && (
        <p
          id={addButtonHelpId}
          className="max-w-xs text-xs text-muted-foreground sm:text-right"
        >
          {actionUnavailableMessage}
        </p>
      )}
    </div>
  );

  return (
    <section
      className="min-w-0 space-y-5"
      aria-label={embedded ? "Danh sách sổ địa chỉ" : undefined}
      aria-labelledby={embedded ? undefined : "address-list-title"}
    >
      {!embedded && (
        <header className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h1
              id="address-list-title"
              className="break-words text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Sổ địa chỉ
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Quản lý địa chỉ gửi và nhận hàng của bạn.
            </p>
          </div>
          {addButton}
        </header>
      )}

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <SlidersHorizontal
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Tabs
              value={addressTypeFilter === "both" ? "" : addressTypeFilter}
              onValueChange={handleFilterChange}
            >
              <TabsList
                className="grid h-auto w-full grid-cols-3 sm:w-auto"
                aria-label="Lọc loại địa chỉ"
              >
                <TabsTrigger className="min-w-0 px-3" value="all">
                  Tất cả
                </TabsTrigger>
                <TabsTrigger className="min-w-0 px-3" value="sender">
                  Gửi hàng
                </TabsTrigger>
                <TabsTrigger className="min-w-0 px-3" value="receiver">
                  Nhận hàng
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <p className="text-sm text-muted-foreground" aria-live="polite">
            {addresses.length > 0
              ? `Đang hiển thị ${filteredAddresses.length} / ${addresses.length} địa chỉ`
              : `Bộ lọc: ${activeFilterLabel}`}
          </p>
        </div>

        {embedded && addButton}
      </div>

      {catalogError && !listError && (
        <div
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          role="alert"
        >
          <CircleAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <p>
            Chưa tải được danh mục Tỉnh/Thành phố: {catalogError}. Bạn vẫn có
            thể xem danh sách địa chỉ đã lưu.
          </p>
        </div>
      )}

      <div className="min-w-0 space-y-4" aria-busy={isLoadingAddresses}>
        {isLoadingAddresses && addresses.length > 0 && !listError && (
          <p
            className="flex items-center gap-2 text-sm text-muted-foreground"
            role="status"
          >
            <LoaderCircle
              className="h-4 w-4 animate-spin"
              aria-hidden="true"
            />
            Đang cập nhật danh sách địa chỉ...
          </p>
        )}

        {listError ? (
          <Card role="alert">
            <CardContent className="flex flex-col items-start gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <CircleAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <h2 className="font-semibold">Chưa thể tải sổ địa chỉ</h2>
                  <p className="break-words text-sm text-muted-foreground">
                    {listError}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={isLoadingAddresses}
                onClick={() => void reloadAddresses()}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Thử tải lại
              </Button>
            </CardContent>
          </Card>
        ) : isInitialLoading ? (
          <div
            className="flex min-h-48 flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle
              className="h-6 w-6 animate-spin"
              aria-hidden="true"
            />
            Đang tải sổ địa chỉ...
          </div>
        ) : isAddressListEmpty ? (
          <EmptyState
            title="Chưa có địa chỉ nào"
            description="Thêm địa chỉ gửi hoặc nhận để quản lý thông tin giao hàng thuận tiện hơn."
            action={renderEmptyListAction()}
          />
        ) : hasNoFilteredAddresses ? (
          <EmptyState
            title="Không có địa chỉ phù hợp"
            description={`Không có địa chỉ thuộc bộ lọc “${activeFilterLabel}”. Hãy xem toàn bộ danh sách để tiếp tục.`}
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddressTypeFilter("all")}
              >
                Xem tất cả
              </Button>
            }
          />
        ) : filteredAddresses.length > 0 ? (
          <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            {filteredAddresses.map((address) => (
              <AddressCard
                key={address.public_id}
                address={address}
                geography={resolveAddressGeography(address, provinceMap)}
                canEdit={capabilities.canEditAddress}
                canDelete={capabilities.canDeleteAddress(address)}
                actionUnavailableMessage={actionUnavailableMessage}
                isSaving={isSavingAddress}
                isDeleting={isDeletingAddress}
                onEdit={openEditForm}
                onRequestDelete={requestDeleteAddress}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Sổ địa chỉ chưa sẵn sàng"
            description="Danh sách địa chỉ sẽ hiển thị sau khi phiên khách hàng được khởi tạo."
          />
        )}
      </div>
    </section>
  );
}
