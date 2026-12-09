import { useEffect, useState } from "react";
import { Controller, useWatch } from "react-hook-form";
import { LoaderCircle } from "lucide-react";
import axiosClient from "@/core/api/axiosClient";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DialogContentProps } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fetchVnProvincesV2,
  fetchVnWardsByProvinceV2,
  type VnProvinceItem,
  type VnWardItem,
} from "@/shared/services/vnProvincesApi";
import { ShipmentInheritedInfo } from "@/features/shipment-exceptions/components/ShipmentInheritedInfo";
import type { useShipmentExceptions } from "@/features/shipment-exceptions/hooks/useShipmentExceptions";
type ShipmentExceptionsHookState = ReturnType<typeof useShipmentExceptions>;
export type ForwardShipmentDialogProps = Pick<
  ShipmentExceptionsHookState,
  | "selectedShipment"
  | "selectedShipmentPublicId"
  | "inheritedInfo"
  | "inheritedInfoStatus"
  | "capabilities"
> &
  Pick<
    ShipmentExceptionsHookState["forwardDialog"],
    | "isOpen"
    | "onClose"
    | "canCreate"
    | "form"
    | "formState"
    | "validate"
    | "onSubmit"
    | "isSubmitting"
    | "submitError"
  > & {
    onCloseAutoFocus?: DialogContentProps["onCloseAutoFocus"];
  };
function hasValidPublicId(value: string): boolean {
  return value.trim().length > 0 && value.trim() === value;
}
export function ForwardShipmentDialog({
  isOpen,
  selectedShipment,
  selectedShipmentPublicId,
  inheritedInfo,
  inheritedInfoStatus,
  capabilities,
  onClose,
  onCloseAutoFocus,
  canCreate,
  form,
  formState,
  validate,
  onSubmit,
  isSubmitting,
  submitError,
}: ForwardShipmentDialogProps) {
  const [provinces, setProvinces] = useState<VnProvinceItem[]>([]);
  const [wards, setWards] = useState<VnWardItem[]>([]);
  const [loadingWards, setLoadingWards] = useState(false);
  const [branches, setBranches] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const watchedProvinceId = useWatch({
    control: form.control,
    name: "recipient_province_id",
  });
  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    void fetchVnProvincesV2(controller.signal)
      .then((list) => setProvinces(list))
      .catch(() => {});
    void axiosClient
      .get<{ data?: Array<{ id: number; code: string; name: string }> }>("/api/v1/public/branches", {
        signal: controller.signal,
      })
      .then((res) => {
        if (Array.isArray(res.data?.data)) {
          setBranches(res.data.data);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isOpen]);
  useEffect(() => {
    const pCode = Number(watchedProvinceId);
    if (!isOpen || !pCode || pCode <= 0) {
      setWards([]);
      return;
    }
    const controller = new AbortController();
    setLoadingWards(true);
    void fetchVnWardsByProvinceV2(pCode, controller.signal)
      .then((list) => setWards(list))
      .catch(() => {
        if (!controller.signal.aborted) setWards([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingWards(false);
      });
    return () => controller.abort();
  }, [isOpen, watchedProvinceId]);
  const hasConsistentSelection =
    selectedShipment !== null &&
    selectedShipmentPublicId !== null &&
    hasValidPublicId(selectedShipment.public_id) &&
    selectedShipment.public_id === selectedShipmentPublicId &&
    (selectedShipment.status === "delivery_failed" ||
      selectedShipment.status === "pending_return");
  const canShowPreview =
    isOpen &&
    hasConsistentSelection &&
    capabilities.canOpenForwardModal;
  if (!canShowPreview || selectedShipment === null) {
    return null;
  }
  const handleOpenChange = (open: boolean) => {
    if (!open && !isSubmitting) {
      onClose();
    }
  };
  const { errors } = formState;
  return (
    <Dialog open={canShowPreview} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-describedby="forward-shipment-description"
        className="w-[95vw] max-w-3xl max-h-[90vh] overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>Tạo vận đơn chuyển tiếp</DialogTitle>
          <DialogDescription id="forward-shipment-description">
            Nhập thông tin người nhận mới theo chuẩn địa giới 2 cấp (34 Tỉnh/Thành phố — Phường/Xã/Đặc khu).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <ShipmentInheritedInfo
            selectedShipment={selectedShipment}
            inheritedInfo={inheritedInfo}
            inheritedInfoStatus={inheritedInfoStatus}
          />
          <form
            id="forward-shipment-form"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void onSubmit();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="forward-recipient-name">
                Họ và tên người nhận
              </Label>
              <Input
                id="forward-recipient-name"
                autoComplete="off"
                placeholder="Nhập họ và tên người nhận"
                aria-invalid={Boolean(errors.recipient_name)}
                aria-describedby={
                  errors.recipient_name
                    ? "forward-recipient-name-error"
                    : undefined
                }
                {...form.register("recipient_name")}
              />
              {errors.recipient_name && (
                <p
                  className="text-sm text-destructive"
                  id="forward-recipient-name-error"
                  role="alert"
                >
                  {errors.recipient_name.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="forward-recipient-phone">
                Số điện thoại
              </Label>
              <Input
                id="forward-recipient-phone"
                type="tel"
                autoComplete="off"
                placeholder="Nhập số điện thoại người nhận mới"
                aria-invalid={Boolean(errors.recipient_phone)}
                aria-describedby={
                  errors.recipient_phone
                    ? "forward-recipient-phone-error"
                    : undefined
                }
                {...form.register("recipient_phone")}
              />
              {errors.recipient_phone && (
                <p
                  className="text-sm text-destructive"
                  id="forward-recipient-phone-error"
                  role="alert"
                >
                  {errors.recipient_phone.message}
                </p>
              )}
            </div>
            <Controller
              control={form.control}
              name="recipient_province_id"
              render={({ field }) => (
                <div className="space-y-2">
                  <Label htmlFor="forward-recipient-province">
                    Tỉnh / Thành phố (34 Tỉnh/TP)
                  </Label>
                  <Select
                    disabled={provinces.length === 0}
                    name={field.name}
                    onValueChange={(val) => {
                      field.onChange(val);
                      form.setValue("recipient_ward_id", "");
                    }}
                    value={field.value}
                  >
                    <SelectTrigger
                      id="forward-recipient-province"
                      aria-invalid={Boolean(errors.recipient_province_id)}
                    >
                      <SelectValue placeholder="Chọn Tỉnh/Thành phố" />
                    </SelectTrigger>
                    <SelectContent>
                      {provinces.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.recipient_province_id && (
                    <p className="text-sm text-destructive" role="alert">
                      {errors.recipient_province_id.message}
                    </p>
                  )}
                </div>
              )}
            />
            <Controller
              control={form.control}
              name="recipient_ward_id"
              render={({ field }) => (
                <div className="space-y-2">
                  <Label htmlFor="forward-recipient-ward">
                    Phường / Xã / Đặc khu
                  </Label>
                  <Select
                    disabled={!watchedProvinceId || loadingWards}
                    name={field.name}
                    onValueChange={field.onChange}
                    value={field.value}
                  >
                    <SelectTrigger
                      id="forward-recipient-ward"
                      aria-invalid={Boolean(errors.recipient_ward_id)}
                    >
                      <SelectValue
                        placeholder={
                          loadingWards
                            ? "Đang tải phường/xã..."
                            : "Chọn Phường/Xã/Đặc khu"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {wards.map((w) => (
                        <SelectItem key={w.id} value={String(w.id)}>
                          {w.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.recipient_ward_id && (
                    <p className="text-sm text-destructive" role="alert">
                      {errors.recipient_ward_id.message}
                    </p>
                  )}
                </div>
              )}
            />
            <div className="space-y-2">
              <Label htmlFor="forward-recipient-address">
                Địa chỉ chi tiết
              </Label>
              <Input
                id="forward-recipient-address"
                autoComplete="off"
                placeholder="Nhập số nhà, tên đường..."
                aria-invalid={Boolean(errors.recipient_address)}
                aria-describedby={
                  errors.recipient_address
                    ? "forward-recipient-address-error"
                    : undefined
                }
                {...form.register("recipient_address")}
              />
              {errors.recipient_address && (
                <p
                  className="text-sm text-destructive"
                  id="forward-recipient-address-error"
                  role="alert"
                >
                  {errors.recipient_address.message}
                </p>
              )}
            </div>
            <Controller
              control={form.control}
              name="destination_branch_id"
              render={({ field }) => (
                <div className="space-y-2">
                  <Label htmlFor="forward-destination-branch">
                    Chi nhánh đích
                  </Label>
                  <Select
                    disabled={branches.length === 0}
                    name={field.name}
                    onValueChange={field.onChange}
                    value={field.value}
                  >
                    <SelectTrigger
                      id="forward-destination-branch"
                      aria-invalid={Boolean(errors.destination_branch_id)}
                    >
                      <SelectValue placeholder="Chọn chi nhánh đích" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.map((b) => (
                        <SelectItem key={b.id} value={String(b.id)}>
                          {b.code} - {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.destination_branch_id && (
                    <p className="text-sm text-destructive" role="alert">
                      {errors.destination_branch_id.message}
                    </p>
                  )}
                </div>
              )}
            />
          </form>
          {submitError && (
            <p
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
              role="alert"
            >
              {submitError}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            disabled={isSubmitting}
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Đóng
          </Button>
          <Button
            disabled={isSubmitting}
            type="button"
            variant="outline"
            onClick={() => {
              void validate();
            }}
          >
            Kiểm tra thông tin
          </Button>
          <Button
            disabled={!canCreate || isSubmitting}
            form="forward-shipment-form"
            type="submit"
          >
            {isSubmitting && (
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Xác nhận chuyển tiếp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}