export interface ShipmentStatusHistoryItem {
  from_status: string | null;
  to_status: string;
  description: string;
  branch_code?: string | null;
  branch_name?: string | null;
  occurred_at: string;
}

export interface TrackingParty {
  name: string | null;
  phone_masked: string | null;
  province_name?: string | null;
  district_name?: string | null;
}

export interface TrackingBranch {
  code: string | null;
  name: string | null;
}

export interface PublicTrackingShipment {
  public_id: string;
  tracking_code: string;
  shipment_type: string;
  status: string;
  is_priority: boolean;
  service: TrackingBranch;
  sender: TrackingParty;
  recipient: TrackingParty;
  origin_branch: TrackingBranch;
  destination_branch: TrackingBranch;
  parcel_count: number;
  total_actual_weight_gram: number;
  chargeable_weight_gram: number;
  payment_method: string;
  total_freight_amount: string;
  cod_amount: string;
  sla_deadline_at: string | null;
  picked_up_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  delivered_at: string | null;
  timeline: ShipmentStatusHistoryItem[];
}

export interface TrackingSearchResult {
  tracking_code: string;
  shipment?: PublicTrackingShipment;
  error?: string;
}
