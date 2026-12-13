export interface PickupAddress {
  id: string;
  label: string;
  address_role: string;
  contact_name: string;
  phone_masked: string;
  address_detail: string;
  province_id: number;
  district_id: number | null;
}

export interface DropoffBranch {
  public_id: string;
  name: string;
  address_detail: string;
  latitude: number | null;
  longitude: number | null;
  operating_hours: string;
}

export interface PickupOptions {
  addresses: PickupAddress[];
  branches: DropoffBranch[];
}

export interface PickupDraft {
  handoverMode: "driver_pickup" | "counter_dropoff";
  addressId: string;
  parcelCount: number;
  weightGram: number;
}

export interface PickupReceipt {
  public_id: string;
  request_code: string;
  created_at: string;
  handover_mode: PickupDraft["handoverMode"];
  estimated_parcel_count: number;
  estimated_weight_gram: number;
  status: string;
  version: number;
}
