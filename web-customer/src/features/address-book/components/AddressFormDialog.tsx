import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { useAddressBook } from "../hooks/useAddressBook";
import { AddressForm, type AddressFormProps } from "./AddressForm";

type AddressFormDialogState = AddressFormProps["addressBook"] &
  Pick<ReturnType<typeof useAddressBook>, "isFormOpen">;

export interface AddressFormDialogProps {
  addressBook: AddressFormDialogState;
}

/**
 * Dialog shell with pinned header and overflow-hidden container so AddressForm
 * scrolls internally without clipping its action buttons.
 */
export function AddressFormDialog({ addressBook }: AddressFormDialogProps) {
  const isEditMode = addressBook.formMode.mode === "edit";
  const isEditAddressReady =
    !isEditMode || addressBook.editingAddress !== null;

  function handleOpenChange(open: boolean): void {
    if (open || addressBook.isSavingAddress) {
      return;
    }

    addressBook.closeForm();
  }

  return (
    <Dialog open={addressBook.isFormOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[88dvh] w-[calc(100vw-2rem)] max-w-[740px] flex-col gap-0 overflow-hidden p-0"
        onEscapeKeyDown={(event) => {
          if (addressBook.isSavingAddress) {
            event.preventDefault();
          }
        }}
        onPointerDownOutside={(event) => {
          if (addressBook.isSavingAddress) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader className="shrink-0 border-b bg-muted/20 px-5 py-4 pr-14 text-left sm:px-6">
          <DialogTitle className="text-lg">
            {isEditMode ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới"}
          </DialogTitle>
          <DialogDescription className="text-sm">
            {isEditMode
              ? "Cập nhật thông tin địa chỉ đã lưu của bạn."
              : "Nhập thông tin địa chỉ gửi hoặc nhận hàng (địa giới 2 cấp)."}
          </DialogDescription>
        </DialogHeader>

        {isEditAddressReady ? (
          <AddressForm addressBook={addressBook} />
        ) : (
          <p
            className="py-10 text-center text-sm text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            Đang chuẩn bị địa chỉ cần chỉnh sửa...
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
