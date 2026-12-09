import { Controller, useFormContext, useWatch, type FieldPath } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useShipmentOptions } from "../hooks/useShipmentOptions";
import type { CatalogResource } from "../api/shipment-create.api";
import type { ShipmentDraft } from "../schemas/shipment-create.schema";

export function DraftInput({ name, label, numeric = false, decimal = false, onValueChange }: { name: FieldPath<ShipmentDraft>; label: string; numeric?: boolean; decimal?: boolean; onValueChange?: () => void }) {
  const { register, getFieldState, formState } = useFormContext<ShipmentDraft>();
  const error = getFieldState(name, formState).error;
  const registration = register(name, numeric ? { valueAsNumber: true } : {});
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} className="text-base sm:text-sm" type={numeric ? "number" : "text"} step={numeric ? "any" : undefined} inputMode={numeric || decimal ? "decimal" : name.endsWith("phone") ? "tel" : undefined} {...registration} onChange={(event) => { void registration.onChange(event); onValueChange?.(); }} aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} />{error && <p id={`${name}-error`} role="alert" className="text-sm text-destructive">{error.message}</p>}</div>;
}

export function DraftSelect({ name, label, resource, parentId = null, onChange }: { name: FieldPath<ShipmentDraft>; label: string; resource: CatalogResource; parentId?: number | null; onChange?: () => void }) {
  const { control } = useFormContext<ShipmentDraft>();
  const options = useShipmentOptions(resource, parentId);
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Controller name={name} control={control} render={({ field, fieldState }) => <><Select value={typeof field.value === "number" && field.value > 0 ? String(field.value) : ""} onValueChange={(value) => { field.onChange(Number(value)); onChange?.(); }} disabled={options.loading || options.error || options.rows.length === 0}><SelectTrigger id={name} ref={field.ref} onBlur={field.onBlur} aria-invalid={!!fieldState.error}><SelectValue placeholder="Chọn một giá trị" /></SelectTrigger><SelectContent>{options.rows.map((row) => <SelectItem key={row.id} value={String(row.id)}>{row.name}</SelectItem>)}</SelectContent></Select>{fieldState.error && <p role="alert" className="text-sm text-destructive">{fieldState.error.message}</p>}</>} />{options.loading && <Skeleton className="h-4 w-full" />}{options.error && <div role="alert" className="text-sm">Không tải được danh mục. <Button type="button" variant="outline" onClick={options.retry}>Thử lại</Button></div>}</div>;
}

export function ContactFields({ side, title, onPriceChange }: { side: "sender" | "receiver"; title: string; onPriceChange?: () => void }) {
  const { control, setValue } = useFormContext<ShipmentDraft>();
  const provinceId = useWatch({ control, name: `${side}.provinceId` });
  return (
    <section className="space-y-4 rounded-lg border p-4 sm:p-6">
      <h2 className="font-semibold">{title}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DraftInput name={`${side}.name`} label="Họ và tên" />
        <DraftInput name={`${side}.phone`} label="Số điện thoại" />
        <DraftSelect
          name={`${side}.provinceId`}
          label="Tỉnh/Thành phố"
          resource="provinces"
          onChange={() => {
            setValue(`${side}.districtId`, 0);
            setValue(`${side}.wardId`, 0);
            onPriceChange?.();
          }}
        />
        <DraftSelect
          name={`${side}.wardId`}
          label="Phường/Xã/Đặc khu"
          resource="wards"
          parentId={provinceId}
        />
        <div className="sm:col-span-2">
          <DraftInput name={`${side}.addressDetail`} label="Địa chỉ chi tiết (Số nhà, đường, ấp/khóm)" />
        </div>
      </div>
    </section>
  );
}