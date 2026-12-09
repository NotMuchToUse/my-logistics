import { Info } from "lucide-react";

export function AdministrativeMergerBanner() {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50/80 p-3.5 text-sm text-sky-950"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">
          Cập nhật chuẩn địa giới hành chính 2 cấp (34 Tỉnh/Thành phố)
        </p>
        <p className="text-xs leading-relaxed text-sky-800">
          Hệ thống đã đồng bộ danh mục đơn vị hành chính mới theo Nghị quyết số 202/2025/QH15 và Luật Tổ chức chính quyền địa phương số 72/2025/QH15 (bãi bỏ cấp Quận/Huyện). Vui lòng chọn trực tiếp Tỉnh/Thành phố và Phường/Xã/Đặc khu.
        </p>
      </div>
    </div>
  );
}