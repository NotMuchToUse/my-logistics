import axiosClient from "@/core/api/axiosClient";
import { fetchAllPages } from "@/core/api/fetchAllPages";
import type { ApiSuccessResponse } from "@/types/api.types";
import type {
  Province,
  RateCalculatorFormValues,
  RateCalculationResult,
  ServiceType,
  ValueAddedService,
  Ward,
  WeightConversionRule,
} from "../types/rate-calculator.types";

export interface RateCalculationOutcome {
  weightSummary: {
    actualWeightGram: number;
    volumetricWeightGram: number;
    chargeableWeightGram: number;
  };
  response: ApiSuccessResponse<RateCalculationResult>;
}

export async function getRateCalculatorProvinces(): Promise<Province[]> {
  return fetchAllPages<Province>("/api/v1/public/provinces");
}

export async function getRateCalculatorWards(
  provinceId: number,
): Promise<Ward[]> {
  return fetchAllPages<Ward>("/api/v1/public/wards", {
    province_id: provinceId,
  });
}

export async function getRateCalculatorServiceTypes(): Promise<ServiceType[]> {
  return fetchAllPages<ServiceType>("/api/v1/master-data/service-types");
}

export async function getRateCalculatorValueAddedServices(): Promise<
  ValueAddedService[]
> {
  return fetchAllPages<ValueAddedService>(
    "/api/v1/master-data/value-added-services",
  );
}

export async function getRateCalculatorWeightConversionRules(
  serviceTypeId?: number,
): Promise<WeightConversionRule[]> {
  const rules = await fetchAllPages<WeightConversionRule>(
    "/api/v1/master-data/weight-conversion-rules",
  );
  return serviceTypeId === undefined
    ? rules
    : rules.filter((rule) => rule.service_type_id === serviceTypeId);
}

export async function calculateRate(
  formValues: RateCalculatorFormValues,
): Promise<RateCalculationOutcome> {
  const response = await axiosClient.post<
    ApiSuccessResponse<RateCalculationResult>
  >("/api/v1/public/calculate-rate", {
    sender_province_id: formValues.originProvinceId,
    sender_ward_id: formValues.originWardId,
    recipient_province_id: formValues.destinationProvinceId,
    recipient_ward_id: formValues.destinationWardId,
    service_type_id: formValues.serviceTypeId,
    parcels: [
      {
        actual_weight_gram: formValues.actualWeightGram,
        length_cm: formValues.lengthCm,
        width_cm: formValues.widthCm,
        height_cm: formValues.heightCm,
      },
    ],
    vas_ids: formValues.valueAddedServiceIds,
  });
  const data = response.data.data;

  return {
    response: response.data,
    weightSummary: {
      actualWeightGram: data.total_actual_weight_gram,
      volumetricWeightGram: data.total_volumetric_weight_gram,
      chargeableWeightGram: data.chargeable_weight_gram,
    },
  };
}
