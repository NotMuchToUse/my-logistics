export type ShipmentHistoryVisibility = "internal" | "public";
export interface ShipmentParty {
  full_name?: string | null;
  name?: string | null;
  phone?: string | null;
  phone_masked?: string | null;
  address?: string | null;
  address_line?: string | null;
  province_name?: string | null;
  district_name?: string | null;
  ward_name?: string | null;
}
export interface ShipmentParcel {
  id: number | string;
  parcel_code?: string | null;
  parcel_barcode?: string | null;
  description?: string | null;
  length_cm?: number | string | null;
  width_cm?: number | string | null;
  height_cm?: number | string | null;
  actual_weight_kg?: number | null;
  volumetric_weight_kg?: number | null;
  chargeable_weight_kg?: number | null;
  actual_weight_g?: number | null;
  volumetric_weight_g?: number | null;
  chargeable_weight_g?: number | null;
  actual_weight_gram?: number | null;
  volumetric_weight_gram?: number | null;
  chargeable_weight_gram?: number | null;
}
export interface ShipmentChargeSnapshot {
  id: number | string;
  code?: string | null;
  name?: string | null;
  vas_name?: string | null;
  vas_name_snapshot?: string | null;
  surcharge_name?: string | null;
  surcharge_name_snapshot?: string | null;
  amount?: number | string | null;
  fee_amount?: number | string | null;
  unit_price?: number | null;
  quantity?: number | null;
}
export interface ShipmentStatusHistory {
  id: number | string;
  status?: string | null;
  to_status?: string | null;
  from_status?: string | null;
  description?: string | null;
  note?: string | null;
  occurred_at?: string | null;
  created_at?: string | null;
  location_name?: string | null;
  visibility?: ShipmentHistoryVisibility | null;
  scope?: ShipmentHistoryVisibility | null;
  is_public?: boolean | null;
  is_public_visible?: boolean | number | null;
}
export interface ShipmentPrintLog {
  id: number | string;
  print_type?: string | null;
  document_type?: string | null;
  printed_at?: string | null;
  created_at?: string | null;
  printed_by_name?: string | null;
  employee_name?: string | null;
  copies?: number | null;
  print_count?: number | null;
}
export interface ShipmentDetail {
  id: number | string;
  public_id: string;
  tracking_code?: string | null;
  status?: string | null;
  service_name?: string | null;
  service_type_name?: string | null;
  origin_branch_name?: string | null;
  destination_branch_name?: string | null;
  payment_method?: string | null;
  is_priority?: boolean | null;
  created_at?: string | null;
  sender?: ShipmentParty | null;
  receiver?: ShipmentParty | null;
  shipment_parcels?: ShipmentParcel[] | null;
  shipment_vas?: ShipmentChargeSnapshot[] | null;
  shipment_surcharges?: ShipmentChargeSnapshot[] | null;
  shipping_fee?: number | string | null;
  base_shipping_fee?: number | string | null;
  base_freight_amount?: number | string | null;
  surcharge_amount?: number | string | null;
  vas_amount?: number | string | null;
  vat_amount?: number | string | null;
  total_freight_amount?: number | string | null;
  freight_fee?: number | string | null;
  cod_amount?: number | string | null;
  cod_fee?: number | string | null;
  status_history?: ShipmentStatusHistory[] | null;
  shipment_status_history?: ShipmentStatusHistory[] | null;
  print_logs?: ShipmentPrintLog[] | null;
}