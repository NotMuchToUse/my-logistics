import { useId } from "react";
import { AlertCircle, LoaderCircle, RefreshCw } from "lucide-react";
import { Controller, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { useAddressBook } from "../hooks/useAddressBook";

type AddressFormHookState = Pick<
  ReturnType<typeof useAddressBook>,
  | "form"
  | "formMode"
  | "editingAddress"
  | "phoneMasked"
  | "provinces"
  | "wards"
  | "isLoadingCatalogs"
  | "isLoadingWards"
  | "isSavingAddress"
  | "isBackendUnavailable"
  | "isCatalogEmpty"
  | "isEditingGeographyUnavailable"
  | "catalogError"
  | "geographyError"
  | "operationError"
  | "capabilities"
  | "reloadCatalogs"
  | "closeForm"
  | "handleProvinceChange"
  | "handleWardChange"
  | "submitForm"
>;

export interface AddressFormProps {
  addressBook: AddressFormHookState;
}

function FieldErrorMessage({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) {
    return null;
  }

  return (
    <p id={id} className="text-xs text-destructive sm:text-sm" role="alert">
      {message}
    </p>
  );
}

/**
 * 2-level address form (province -> ward) with internal scrolling body and
 * pinned action footer so Cancel/Submit buttons are always visible.
 */
export function AddressForm({ addressBook }: AddressFormProps) {
  const formId = useId();
  const {
    form,
    formMode,
    editingAddress,
    phoneMasked,
    provinces,
    wards,
    isLoadingCatalogs,
    isLoadingWards,
    isSavingAddress,
    isBackendUnavailable,
    isCatalogEmpty,
    isEditingGeographyUnavailable,
    catalogError,
    geographyError,
    operationError,
    capabilities,
    reloadCatalogs,
    closeForm,
    handleProvinceChange,
    handleWardChange,
    submitForm,
  } = addressBook;

  const {
    control,
    register,
    formState: { errors },
  } = form;

  const selectedProvinceId = useWatch({
    control,
    name: "province_id",
  });

  const isCreateMode = formMode.mode === "create";
  const canSubmitByMode = isCreateMode
    ? capabilities.canCreateAddress
    : capabilities.canEditAddress;
  const isFormUnavailable =
    !canSubmitByMode || isBackendUnavailable || isSavingAddress;
  const isAddressTypeLocked =
    !isCreateMode &&
    (!editingAddress || !capabilities.canChangeAddressType(editingAddress));

  const provinceHint = isLoadingCatalogs
    ? "Đang tải danh sách Tỉnh/Thành phố..."
    : provinces.length === 0
      ? "Chưa có dữ liệu Tỉnh/Thành phố."
      : "Chọn Tỉnh/Thành phố để tải Phường/Xã tương ứng.";

  const wardHint = !selectedProvinceId
    ? "Vui lòng chọn Tỉnh/Thành phố trước."
    : isLoadingWards
      ? "Đang tải danh sách Phường/Xã..."
      : wards.length === 0
        ? "Không có Phường/Xã khả dụng cho Tỉnh/Thành phố này."
        : `Đã tải ${wards.length} Phường/Xã.`;

  return (
    <form
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      noValidate
      onSubmit={submitForm}
    >
      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
        {isLoadingCatalogs && (
          <div
            className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle
              className="h-4 w-4 animate-spin"
              aria-hidden="true"
            />
            Đang tải danh mục Tỉnh/Thành phố...
          </div>
        )}

        {(catalogError || isCatalogEmpty) && (
          <div
            className="flex flex-col gap-2.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <p>
                {catalogError ??
                  "Danh mục Tỉnh/Thành phố hiện chưa có dữ liệu."}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit shrink-0"
              disabled={isLoadingCatalogs}
              onClick={() => void reloadCatalogs()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tải lại danh mục
            </Button>
          </div>
        )}

        {geographyError && (
          <div
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            role="alert"
          >
            {geographyError}
          </div>
        )}

        {operationError && (
          <div
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            role="alert"
          >
            {operationError}
          </div>
        )}

        {isEditingGeographyUnavailable && (
          <div
            className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            role="alert"
          >
            Địa giới đã lưu không còn khả dụng. Vui lòng chọn lại Tỉnh/Thành phố
            và Phường/Xã trước khi lưu.
          </div>
        )}

        {/* Section 1: Contact */}
        <fieldset className="min-w-0 space-y-3.5">
          <legend className="text-[15px] font-semibold text-foreground">
            Thông tin người liên hệ
          </legend>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${formId}-label`}>Nhãn địa chỉ</Label>
              <Input
                id={`${formId}-label`}
                autoComplete="off"
                placeholder="Ví dụ: Nhà riêng, Văn phòng"
                aria-invalid={Boolean(errors.label)}
                disabled={isFormUnavailable}
                {...register("label")}
              />
              <FieldErrorMessage
                id={`${formId}-label-error`}
                message={errors.label?.message}
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${formId}-contact-name`}>
                Họ và tên
                <span className="ml-1 text-destructive" aria-hidden="true">
                  *
                </span>
              </Label>
              <Input
                id={`${formId}-contact-name`}
                autoComplete="name"
                placeholder="Nguyễn Văn A"
                aria-invalid={Boolean(errors.contact_name)}
                disabled={isFormUnavailable}
                {...register("contact_name")}
              />
              <FieldErrorMessage
                id={`${formId}-contact-name-error`}
                message={errors.contact_name?.message}
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${formId}-phone`}>
                Số điện thoại
                {isCreateMode && (
                  <span className="ml-1 text-destructive" aria-hidden="true">
                    *
                  </span>
                )}
              </Label>
              <Input
                id={`${formId}-phone`}
                type="tel"
                autoComplete="tel"
                placeholder={
                  !isCreateMode && phoneMasked
                    ? `Giữ nguyên (${phoneMasked})`
                    : "0901234567"
                }
                aria-invalid={Boolean(errors.phone)}
                disabled={isFormUnavailable}
                {...register("phone")}
              />
              <p className="text-xs text-muted-foreground">
                {!isCreateMode && phoneMasked
                  ? `Để trống nếu giữ nguyên số hiện tại (${phoneMasked}).`
                  : "Nhập số điện thoại liên hệ."}
              </p>
              <FieldErrorMessage
                id={`${formId}-phone-error`}
                message={errors.phone?.message}
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${formId}-address-type`}>
                Loại địa chỉ
                <span className="ml-1 text-destructive" aria-hidden="true">
                  *
                </span>
              </Label>
              <Controller
                control={control}
                name="address_type"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    disabled={isFormUnavailable || isAddressTypeLocked}
                    onValueChange={(value) => field.onChange(value)}
                  >
                    <SelectTrigger
                      id={`${formId}-address-type`}
                      aria-invalid={Boolean(errors.address_type)}
                    >
                      <SelectValue placeholder="Chọn loại địa chỉ" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sender">Địa chỉ gửi hàng</SelectItem>
                      <SelectItem value="receiver">
                        Địa chỉ nhận hàng
                      </SelectItem>
                      <SelectItem value="both">
                        Địa chỉ gửi và nhận
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              {isAddressTypeLocked && (
                <p className="text-xs text-muted-foreground">
                  Địa chỉ mặc định không đổi loại trực tiếp.
                </p>
              )}
              <FieldErrorMessage
                id={`${formId}-address-type-error`}
                message={errors.address_type?.message}
              />
            </div>
          </div>
        </fieldset>

        {/* Section 2: 2-Level Address */}
        <fieldset className="min-w-0 space-y-3.5">
          <legend className="text-[15px] font-semibold text-foreground">
            Thông tin địa chỉ
          </legend>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${formId}-province`}>
                Tỉnh/Thành phố
                <span className="ml-1 text-destructive" aria-hidden="true">
                  *
                </span>
              </Label>
              <Controller
                control={control}
                name="province_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    disabled={
                      isFormUnavailable ||
                      isLoadingCatalogs ||
                      provinces.length === 0
                    }
                    onValueChange={handleProvinceChange}
                  >
                    <SelectTrigger
                      id={`${formId}-province`}
                      aria-invalid={Boolean(errors.province_id)}
                    >
                      <SelectValue placeholder="Chọn Tỉnh/Thành phố" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {provinces.map((province) => (
                        <SelectItem
                          key={province.id}
                          value={String(province.id)}
                        >
                          {province.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <p className="text-xs text-muted-foreground">{provinceHint}</p>
              <FieldErrorMessage
                id={`${formId}-province-error`}
                message={errors.province_id?.message}
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${formId}-ward`}>
                Phường/Xã
                <span className="ml-1 text-destructive" aria-hidden="true">
                  *
                </span>
              </Label>
              <Controller
                control={control}
                name="ward_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    disabled={
                      isFormUnavailable ||
                      !selectedProvinceId ||
                      isLoadingWards ||
                      wards.length === 0
                    }
                    onValueChange={handleWardChange}
                  >
                    <SelectTrigger
                      id={`${formId}-ward`}
                      aria-invalid={Boolean(errors.ward_id)}
                    >
                      <SelectValue placeholder="Chọn Phường/Xã" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {wards.map((ward) => (
                        <SelectItem key={ward.id} value={String(ward.id)}>
                          {ward.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <p className="text-xs text-muted-foreground">{wardHint}</p>
              <FieldErrorMessage
                id={`${formId}-ward-error`}
                message={errors.ward_id?.message}
              />
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${formId}-address-line`}>
              Địa chỉ chi tiết
              <span className="ml-1 text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <textarea
              id={`${formId}-address-line`}
              rows={2}
              placeholder="Số nhà, tên đường, tòa nhà..."
              disabled={isFormUnavailable}
              aria-invalid={Boolean(errors.address_line)}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              {...register("address_line")}
            />
            <FieldErrorMessage
              id={`${formId}-address-line-error`}
              message={errors.address_line?.message}
            />
          </div>
        </fieldset>

        {/* Section 3: Default */}
        <div className="space-y-1 rounded-lg border bg-muted/20 p-3.5">
          <div className="flex items-center gap-2.5">
            <input
              id={`${formId}-is-default`}
              type="checkbox"
              disabled={isFormUnavailable}
              className="h-4 w-4 rounded border-input accent-primary"
              {...register("is_default")}
            />
            <Label
              htmlFor={`${formId}-is-default`}
              className="cursor-pointer font-medium"
            >
              Đặt địa chỉ này làm mặc định
            </Label>
          </div>
          <p className="pl-6 text-xs text-muted-foreground">
            {capabilities.defaultAddressNotice}
          </p>
        </div>
      </div>

      {/* Pinned Footer */}
      <div className="flex shrink-0 items-center justify-end gap-2.5 border-t bg-muted/20 px-5 py-3.5 sm:px-6">
        <Button
          type="button"
          variant="outline"
          disabled={isSavingAddress}
          onClick={closeForm}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={isFormUnavailable}>
          {isSavingAddress && (
            <LoaderCircle
              className="h-4 w-4 animate-spin"
              aria-hidden="true"
            />
          )}
          {isCreateMode ? "Thêm địa chỉ" : "Lưu thay đổi"}
        </Button>
      </div>
    </form>
  );
}
