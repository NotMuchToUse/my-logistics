export type ActiveFlag = 0 | 1;

export type FeeType = "fixed" | "percentage";

export interface Province {
  id: number;
  code: string;
  name: string;
  region: string;
  is_active: ActiveFlag;
}

export interface District {
  id: number;
  province_id: number;
  code: string;
  name: string;
  is_remote_area: ActiveFlag;
  is_active: ActiveFlag;
}

export interface ServiceType {
  id: number;
  code: string;
  name: string;
  description: string;
  estimated_days_min: number;
  estimated_days_max: number;
  is_active: ActiveFlag;
}

export interface ValueAddedService {
  id: number;
  code: string;
  name: string;
  fee_type: FeeType;
  fee_value: number;
  min_fee: number;
  max_fee: number;
  is_active: ActiveFlag;
}

export interface WeightConversionRule {
  id: number;
  service_type_id: number;
  divisor: number;
  min_chargeable_gram: number;
  effective_from: string;
  effective_to: string | null;
  is_active: ActiveFlag;
}

export interface RateResultValueAddedService {
  id: number;
  code: string;
  name: string;
  fee_type: FeeType;
  fee_value: number;
}

export interface RateResultSurcharge {
  id: number;
  code: string;
  name: string;
  fee_type: FeeType;
  fee_value: number;
}

export interface RateCalculationResult {
  service: {
    id: number;
    code: string;
    name: string;
  };
  zone_type: string;
  parcel_count: number;
  total_actual_weight_gram: number;
  total_volumetric_weight_gram: number;
  chargeable_weight_gram: number;
  base_freight_amount: number;
  surcharge_amount: number;
  vas_amount: number;
  vat_amount: number;
  total_freight_amount: number;
  vas_items: Array<{
    id: number;
    code: string;
    name: string;
    fee_amount: number | string;
  }>;
  surcharge_items: Array<{
    id: number;
    code: string;
    name: string;
    fee_amount: number | string;
  }>;
  estimated_delivery_hours: number;
}

export interface RateCalculationSuccessResponse {
  success: true;
  message: string;
  data: RateCalculationResult;
  meta: {
    timestamp: string;
  };
}

export interface RateCalculatorFormValues {
  originProvinceId: number;
  originDistrictId: number;
  destinationProvinceId: number;
  destinationDistrictId: number;
  actualWeightGram: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  serviceTypeId: number;
  valueAddedServiceIds: number[];
}
