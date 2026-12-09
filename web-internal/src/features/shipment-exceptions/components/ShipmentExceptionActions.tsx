import { useRef } from "react";
import { Ellipsis, Forward, RotateCcw, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type {
  ShipmentExceptionCapabilities,
  ShipmentExceptionListItem,
} from "@/features/shipment-exceptions/types/shipment-exceptions.types";
export interface ShipmentExceptionActionsProps {
  shipment: ShipmentExceptionListItem;
  capabilities: ShipmentExceptionCapabilities;
  onOpenReturn?: (publicId: string, trigger?: HTMLElement | null) => boolean;
  onOpenForward?: (publicId: string, trigger?: HTMLElement | null) => boolean;
  onApproveRedelivery?: (publicId: string) => void;
  isProcessingAction?: boolean;
}
interface ActionMenuItemProps {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onSelect?: () => void;
}
function ActionMenuItem({
  icon: Icon,
  label,
  disabled = false,
  onSelect,
}: ActionMenuItemProps) {
  return (
    <DropdownMenuItem
      className="items-start gap-2 whitespace-normal py-2"
      disabled={disabled}
      onSelect={onSelect}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </DropdownMenuItem>
  );
}
export function ShipmentExceptionActions({
  shipment,
  capabilities,
  onOpenReturn,
  onOpenForward,
  onApproveRedelivery,
  isProcessingAction = false,
}: ShipmentExceptionActionsProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const publicId = shipment.public_id;
  const hasPublicId =
    publicId.length > 0 && publicId.trim() === publicId;
  const trackingCode = shipment.tracking_code.trim();
  const triggerLabel = trackingCode
    ? `Thao tác vận đơn ${trackingCode}`
    : "Thao tác vận đơn";
  const canOpenReturn =
    shipment.status === "pending_return" &&
    capabilities.canOpenReturnModal &&
    hasPublicId &&
    typeof onOpenReturn === "function" &&
    !isProcessingAction;
  const canOpenForward =
    (shipment.status === "delivery_failed" ||
      shipment.status === "pending_return") &&
    capabilities.canOpenForwardModal &&
    hasPublicId &&
    typeof onOpenForward === "function" &&
    !isProcessingAction;
  const canApproveRedelivery =
    shipment.status === "pending_return" &&
    capabilities.canApproveRedelivery &&
    hasPublicId &&
    typeof onApproveRedelivery === "function" &&
    !isProcessingAction;
  if (
    shipment.status !== "pending_return" &&
    shipment.status !== "delivery_failed"
  ) {
    return (
      <span className="text-xs text-muted-foreground" role="status">
        Không có thao tác
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={triggerLabel}
          disabled={isProcessingAction}
        >
          <Ellipsis className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuLabel>Thao tác vận đơn</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {shipment.status === "pending_return" && (
          <>
            <ActionMenuItem
              icon={RotateCcw}
              label="Duyệt tiếp tục giao lại"
              disabled={!canApproveRedelivery}
              onSelect={() => {
                if (canApproveRedelivery && onApproveRedelivery) {
                  onApproveRedelivery(publicId);
                }
              }}
            />
            <ActionMenuItem
              icon={Truck}
              label="Tạo vận đơn chuyển hoàn"
              disabled={!canOpenReturn}
              onSelect={() => {
                if (canOpenReturn && onOpenReturn) {
                  onOpenReturn(publicId, triggerRef.current);
                }
              }}
            />
            <ActionMenuItem
              icon={Forward}
              label="Tạo vận đơn chuyển tiếp"
              disabled={!canOpenForward}
              onSelect={() => {
                if (canOpenForward && onOpenForward) {
                  onOpenForward(publicId, triggerRef.current);
                }
              }}
            />
          </>
        )}
        {shipment.status === "delivery_failed" && (
          <ActionMenuItem
            icon={Forward}
            label="Tạo vận đơn chuyển tiếp"
            disabled={!canOpenForward}
            onSelect={() => {
              if (canOpenForward && onOpenForward) {
                onOpenForward(publicId, triggerRef.current);
              }
            }}
          />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}