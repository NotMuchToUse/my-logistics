import { LoaderCircle } from "lucide-react";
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
import { ShipmentInheritedInfo } from "@/features/shipment-exceptions/components/ShipmentInheritedInfo";
import type { useShipmentExceptions } from "@/features/shipment-exceptions/hooks/useShipmentExceptions";
type ShipmentExceptionsHookState = ReturnType<typeof useShipmentExceptions>;
export type ReturnShipmentDialogProps = Pick<
  ShipmentExceptionsHookState,
  | "selectedShipment"
  | "selectedShipmentPublicId"
  | "inheritedInfo"
  | "inheritedInfoStatus"
  | "capabilities"
> &
  Pick<
    ShipmentExceptionsHookState["returnDialog"],
    | "isOpen"
    | "onClose"
    | "onSubmit"
    | "isSubmitting"
    | "submitError"
    | "canCreate"
  > & {
    onCloseAutoFocus?: DialogContentProps["onCloseAutoFocus"];
  };
function hasValidPublicId(value: string): boolean {
  return value.trim().length > 0 && value.trim() === value;
}
export function ReturnShipmentDialog({
  isOpen,
  selectedShipment,
  selectedShipmentPublicId,
  inheritedInfo,
  inheritedInfoStatus,
  capabilities,
  onClose,
  onCloseAutoFocus,
  onSubmit,
  isSubmitting,
  submitError,
  canCreate,
}: ReturnShipmentDialogProps) {
  const hasConsistentSelection =
    selectedShipment !== null &&
    selectedShipmentPublicId !== null &&
    hasValidPublicId(selectedShipment.public_id) &&
    selectedShipment.public_id === selectedShipmentPublicId &&
    selectedShipment.status === "pending_return";
  const canShowPreview =
    isOpen &&
    hasConsistentSelection &&
    capabilities.canOpenReturnModal;
  if (!canShowPreview || selectedShipment === null) {
    return null;
  }
  const handleOpenChange = (open: boolean) => {
    if (!open && !isSubmitting) {
      onClose();
    }
  };
  return (
    <Dialog open={canShowPreview} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-describedby="return-shipment-description"
        className="w-[95vw] max-w-3xl"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>Tạo vận đơn chuyển hoàn</DialogTitle>
          <DialogDescription id="return-shipment-description">
            Kiểm tra thông tin vận đơn gốc và xác nhận tạo vận đơn chuyển hoàn.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <dl className="grid min-w-0 grid-cols-1 gap-3 rounded-md border p-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <dt className="text-sm text-muted-foreground">
                Loại vận đơn mới
              </dt>
              <dd className="text-sm font-medium">Vận đơn chuyển hoàn</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-sm text-muted-foreground">
                Mã vận đơn gốc
              </dt>
              <dd className="break-words font-mono text-sm font-medium">
                {selectedShipment.tracking_code.trim() ||
                  "Chưa có mã vận đơn"}
              </dd>
            </div>
          </dl>
          <ShipmentInheritedInfo
            selectedShipment={selectedShipment}
            inheritedInfo={inheritedInfo}
            inheritedInfoStatus={inheritedInfoStatus}
          />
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
            disabled={!canCreate || isSubmitting}
            type="button"
            onClick={() => {
              void onSubmit();
            }}
          >
            {isSubmitting && (
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Xác nhận tạo đơn chuyển hoàn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}