import { useRef } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { manifestType, type Receipt } from "../warehouse-history.model";
import { ReceiptItems } from "./ReceiptViews";
import "../warehouse-history.print.css";

export function ManifestPreview({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const printing = useRef(false);
  const content = (
    <article className="space-y-4 bg-white p-6 text-black">
      <p className="font-semibold">Vietcargo Logistics</p>
      <h2 className="text-center text-xl font-bold">
        {manifestType(receipt) === "delivery_manifest" ? "BẢNG KÊ GIAO HÀNG" : "BẢNG KÊ XUẤT KHO"}
      </h2>
      <p className="break-all font-mono">{receipt.receipt_code}</p>
      <p>Kho: {receipt.warehouse_name ?? "—"} · Kho nhận: {receipt.target_warehouse_name ?? "—"}</p>
      <p>Tài xế: {receipt.driver_name ?? "—"} · Thời gian: {receipt.confirmed_at ?? receipt.created_at}</p>
      <ReceiptItems receipt={receipt} print />
      <p className="tabular-nums">
        Tổng: {receipt.total_shipments} vận đơn · {receipt.total_bags} túi · {receipt.total_weight_gram.toLocaleString("vi-VN")} g
      </p>
      <div className="flex justify-around py-10">
        <p>Người giao<br />(Ký, ghi rõ họ tên)</p>
        <p>Người nhận<br />(Ký, ghi rõ họ tên)</p>
      </div>
    </article>
  );

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-w-4xl">
          <DialogTitle>Xem trước bảng kê</DialogTitle>
          <DialogDescription>In bảng kê theo dữ liệu phiếu đã tải từ hệ thống.</DialogDescription>
          <div>{content}</div>
          <Button
            onClick={() => {
              if (printing.current) return;
              printing.current = true;
              try {
                window.print();
              } finally {
                printing.current = false;
              }
            }}
          >
            In bảng kê
          </Button>
        </DialogContent>
      </Dialog>
      {createPortal(
        <div className="warehouse-history-print">
          <style media="print" data-warehouse-print>{"@page { size: A4; margin: 12mm; }"}</style>
          {content}
        </div>,
        document.body,
      )}
    </>
  );
}
