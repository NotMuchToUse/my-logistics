import type { RateCalculatorFormValues, WeightConversionRule } from "../types/rate-calculator.types.ts";

export function selectEffectiveMockWeightRule(
  rules: readonly WeightConversionRule[],
  serviceTypeId: number,
  asOfDate: string,
): WeightConversionRule | undefined {
  return rules
    .filter(
      (rule) =>
        rule.is_active === 1 &&
        rule.service_type_id === serviceTypeId &&
        rule.effective_from <= asOfDate &&
        (rule.effective_to === null || rule.effective_to >= asOfDate),
    )
    .sort((first, second) =>
      second.effective_from.localeCompare(first.effective_from),
    )[0];
}

export function calculateMockWeightSummary(
  values: RateCalculatorFormValues,
  conversion: Pick<WeightConversionRule, "divisor">,
) {
  if (!Number.isFinite(conversion.divisor) || conversion.divisor <= 0) {
    throw new Error("Divisor must be a positive finite number.");
  }
  const measurements = [
    values.actualWeightGram,
    values.lengthCm,
    values.widthCm,
    values.heightCm,
  ];
  if (!measurements.every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error("Weight and dimensions must be positive finite numbers.");
  }
  const volumetricWeightGram =
    (values.lengthCm * values.widthCm * values.heightCm * 1000) / conversion.divisor;
  const summary = {
    actualWeightGram: values.actualWeightGram,
    volumetricWeightGram,
    chargeableWeightGram: Math.max(values.actualWeightGram, volumetricWeightGram),
  };
  if (!Object.values(summary).every(Number.isFinite)) {
    throw new Error("Weight inputs must be positive finite numbers.");
  }
  return summary;
}
