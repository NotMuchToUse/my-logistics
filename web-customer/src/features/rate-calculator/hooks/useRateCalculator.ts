import { useCallback, useEffect, useRef, useState } from "react";
import {
  calculateRate,
  getRateCalculatorProvinces,
  getRateCalculatorServiceTypes,
  getRateCalculatorValueAddedServices,
  getRateCalculatorWards,
  getRateCalculatorWeightConversionRules,
  type RateCalculationOutcome,
} from "../api/rate-calculator.api";
import { createRateCalculatorSchema } from "../schemas/rate-calculator.schema";
import type {
  Province,
  RateCalculatorFormValues,
  ServiceType,
  ValueAddedService,
  Ward,
  WeightConversionRule,
} from "../types/rate-calculator.types";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "error" in error &&
    typeof error.error === "object" &&
    error.error !== null &&
    "message" in error.error &&
    typeof error.error.message === "string"
  ) {
    return error.error.message;
  }

  return "Không thể tải dữ liệu hoặc tính cước. Vui lòng thử lại.";
}

function fetchRateCalculatorCatalogs() {
  return Promise.all([
    getRateCalculatorProvinces(),
    getRateCalculatorServiceTypes(),
    getRateCalculatorValueAddedServices(),
    getRateCalculatorWeightConversionRules(),
  ]);
}

export function useRateCalculator() {
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [originWards, setOriginWards] = useState<Ward[]>([]);
  const [destinationWards, setDestinationWards] = useState<Ward[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [valueAddedServices, setValueAddedServices] = useState<
    ValueAddedService[]
  >([]);
  const [weightConversionRules, setWeightConversionRules] = useState<
    WeightConversionRule[]
  >([]);
  const [result, setResult] = useState<RateCalculationOutcome | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [calculationError, setCalculationError] = useState<string | null>(null);
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState(true);
  const [isLoadingOriginWards, setIsLoadingOriginWards] = useState(false);
  const [isLoadingDestinationWards, setIsLoadingDestinationWards] =
    useState(false);
  const [isCalculating, setIsCalculating] = useState(false);

  const catalogRequestId = useRef(0);
  const originWardRequestId = useRef(0);
  const destinationWardRequestId = useRef(0);
  const calculationRequestId = useRef(0);
  const isSubmitting = useRef(false);

  const invalidateResult = useCallback(() => {
    calculationRequestId.current += 1;
    isSubmitting.current = false;
    setResult(null);
    setCalculationError(null);
    setIsCalculating(false);
  }, []);

  const loadCatalogs = useCallback(async (): Promise<void> => {
    const requestId = ++catalogRequestId.current;
    setIsLoadingCatalogs(true);
    setCatalogError(null);

    try {
      const [
        loadedProvinces,
        loadedServiceTypes,
        loadedValueAddedServices,
        loadedWeightConversionRules,
      ] = await fetchRateCalculatorCatalogs();

      if (requestId !== catalogRequestId.current) {
        return;
      }

      setProvinces(loadedProvinces);
      setServiceTypes(loadedServiceTypes);
      setValueAddedServices(loadedValueAddedServices);
      setWeightConversionRules(loadedWeightConversionRules);
    } catch (error: unknown) {
      if (requestId === catalogRequestId.current) {
        setCatalogError(getErrorMessage(error));
      }
    } finally {
      if (requestId === catalogRequestId.current) {
        setIsLoadingCatalogs(false);
      }
    }
  }, []);

  useEffect(() => {
    const requestId = ++catalogRequestId.current;
    let isActive = true;

    async function loadInitialCatalogs(): Promise<void> {
      try {
        const [
          loadedProvinces,
          loadedServiceTypes,
          loadedValueAddedServices,
          loadedWeightConversionRules,
        ] = await fetchRateCalculatorCatalogs();

        if (!isActive || requestId !== catalogRequestId.current) {
          return;
        }

        setProvinces(loadedProvinces);
        setServiceTypes(loadedServiceTypes);
        setValueAddedServices(loadedValueAddedServices);
        setWeightConversionRules(loadedWeightConversionRules);
      } catch (error: unknown) {
        if (isActive && requestId === catalogRequestId.current) {
          setCatalogError(getErrorMessage(error));
        }
      } finally {
        if (isActive && requestId === catalogRequestId.current) {
          setIsLoadingCatalogs(false);
        }
      }
    }

    void loadInitialCatalogs();

    return () => {
      isActive = false;
      catalogRequestId.current += 1;
    };
  }, []);

  const handleOriginProvinceChange = useCallback(
    async (
      provinceId: number | null,
      clearWardSelection: () => void,
    ): Promise<void> => {
      clearWardSelection();
      invalidateResult();
      setCatalogError(null);
      setOriginWards([]);

      const requestId = ++originWardRequestId.current;

      if (provinceId === null || provinceId <= 0) {
        setIsLoadingOriginWards(false);
        return;
      }

      setIsLoadingOriginWards(true);

      try {
        const wards = await getRateCalculatorWards(provinceId);

        if (requestId === originWardRequestId.current) {
          setOriginWards(wards);
        }
      } catch (error: unknown) {
        if (requestId === originWardRequestId.current) {
          setCatalogError(getErrorMessage(error));
        }
      } finally {
        if (requestId === originWardRequestId.current) {
          setIsLoadingOriginWards(false);
        }
      }
    },
    [invalidateResult],
  );

  const handleDestinationProvinceChange = useCallback(
    async (
      provinceId: number | null,
      clearWardSelection: () => void,
    ): Promise<void> => {
      clearWardSelection();
      invalidateResult();
      setCatalogError(null);
      setDestinationWards([]);

      const requestId = ++destinationWardRequestId.current;

      if (provinceId === null || provinceId <= 0) {
        setIsLoadingDestinationWards(false);
        return;
      }

      setIsLoadingDestinationWards(true);

      try {
        const wards = await getRateCalculatorWards(provinceId);

        if (requestId === destinationWardRequestId.current) {
          setDestinationWards(wards);
        }
      } catch (error: unknown) {
        if (requestId === destinationWardRequestId.current) {
          setCatalogError(getErrorMessage(error));
        }
      } finally {
        if (requestId === destinationWardRequestId.current) {
          setIsLoadingDestinationWards(false);
        }
      }
    },
    [invalidateResult],
  );

  async function submitRateCalculation(
    formValues: RateCalculatorFormValues,
  ): Promise<void> {
    if (
      isSubmitting.current ||
      isLoadingCatalogs ||
      catalogError !== null
    ) {
      return;
    }

    isSubmitting.current = true;
    const requestId = ++calculationRequestId.current;
    setIsCalculating(true);
    setCalculationError(null);
    setResult(null);

    const schema = createRateCalculatorSchema(provinces, [
      ...originWards,
      ...destinationWards,
    ]);
    const validation = schema.safeParse(formValues);

    if (!validation.success) {
      setCalculationError(
        validation.error.issues[0]?.message ??
          "Vui lòng kiểm tra lại thông tin vận chuyển.",
      );
      isSubmitting.current = false;
      setIsCalculating(false);
      return;
    }

    try {
      const calculation = await calculateRate(validation.data);

      if (requestId === calculationRequestId.current) {
        setResult(calculation);
      }
    } catch (error: unknown) {
      if (requestId === calculationRequestId.current) {
        setCalculationError(getErrorMessage(error));
      }
    } finally {
      if (requestId === calculationRequestId.current) {
        isSubmitting.current = false;
        setIsCalculating(false);
      }
    }
  }

  function resetCalculator(resetForm: () => void): void {
    invalidateResult();
    originWardRequestId.current += 1;
    destinationWardRequestId.current += 1;
    setOriginWards([]);
    setDestinationWards([]);
    setIsLoadingOriginWards(false);
    setIsLoadingDestinationWards(false);
    setCatalogError(null);
    resetForm();
  }

  const error = catalogError ?? calculationError;
  const isLoading =
    isLoadingCatalogs ||
    isLoadingOriginWards ||
    isLoadingDestinationWards ||
    isCalculating;
  const isEmpty = !isLoading && result === null;
  const isCatalogEmpty =
    !isLoadingCatalogs &&
    (provinces.length === 0 || serviceTypes.length === 0);

  return {
    provinces,
    originWards,
    destinationWards,
    serviceTypes,
    valueAddedServices,
    weightConversionRules,
    result,
    error,
    isLoading,
    isLoadingCatalogs,
    isLoadingOriginWards,
    isLoadingDestinationWards,
    isCalculating,
    isEmpty,
    isCatalogEmpty,
    loadCatalogs,
    handleOriginProvinceChange,
    handleDestinationProvinceChange,
    submitRateCalculation,
    invalidateResult,
    resetCalculator,
  };
}
