import { z } from "zod";
import type {
  Province,
  RateCalculatorFormValues,
  Ward,
} from "../types/rate-calculator.types";

type ProvinceField = "originProvinceId" | "destinationProvinceId";
type WardField = "originWardId" | "destinationWardId";

function positiveNumberField(label: string, integer = false) {
  const numberSchema = z
    .number({
      error: (issue) =>
        issue.input === undefined
          ? `Vui lòng nhập ${label}.`
          : `${label} phải là số hợp lệ.`,
    })
    .finite(`${label} phải là số hợp lệ.`)
    .positive(`${label} phải lớn hơn 0.`);

  const validatedNumber = integer
    ? numberSchema.int(`${label} phải là số nguyên.`)
    : numberSchema;

  return z.preprocess((value: unknown) => {
    if (typeof value !== "string") {
      return value;
    }

    const trimmedValue = value.trim();

    if (trimmedValue.length === 0) {
      return undefined;
    }

    const numericValue = Number(trimmedValue);
    return Number.isNaN(numericValue) ? value : numericValue;
  }, validatedNumber);
}

export function createRateCalculatorSchema(
  provinces: readonly Province[],
  wards: readonly Ward[],
) {
  const schema = z
    .object({
      originProvinceId: positiveNumberField(
        "Tỉnh/Thành phố gửi",
        true,
      ),
      originWardId: positiveNumberField("Phường/Xã gửi", true),
      destinationProvinceId: positiveNumberField(
        "Tỉnh/Thành phố nhận",
        true,
      ),
      destinationWardId: positiveNumberField("Phường/Xã nhận", true),
      actualWeightGram: positiveNumberField("Trọng lượng thực"),
      lengthCm: positiveNumberField("Chiều dài"),
      widthCm: positiveNumberField("Chiều rộng"),
      heightCm: positiveNumberField("Chiều cao"),
      serviceTypeId: positiveNumberField("Dịch vụ vận chuyển", true),
      valueAddedServiceIds: z
        .array(positiveNumberField("Dịch vụ giá trị gia tăng", true))
        .default([]),
    })
    .superRefine((values, context) => {
      function validateAddress(
        provinceId: number,
        wardId: number,
        provinceField: ProvinceField,
        wardField: WardField,
      ): void {
        const provinceExists = provinces.some(
          (province) => province.id === provinceId && province.is_active === 1,
        );

        if (!provinceExists) {
          context.addIssue({
            code: "custom",
            path: [provinceField],
            message: "Vui lòng chọn Tỉnh/Thành phố hợp lệ.",
          });
        }

        const ward = wards.find(
          (item) => item.id === wardId && item.is_active === 1,
        );

        if (!ward) {
          context.addIssue({
            code: "custom",
            path: [wardField],
            message: "Vui lòng chọn Phường/Xã hợp lệ.",
          });
          return;
        }

        if (ward.province_id !== provinceId) {
          context.addIssue({
            code: "custom",
            path: [wardField],
            message: "Phường/Xã không thuộc Tỉnh/Thành phố đã chọn.",
          });
        }
      }

      validateAddress(
        values.originProvinceId,
        values.originWardId,
        "originProvinceId",
        "originWardId",
      );
      validateAddress(
        values.destinationProvinceId,
        values.destinationWardId,
        "destinationProvinceId",
        "destinationWardId",
      );
    });

  return schema satisfies z.ZodType<RateCalculatorFormValues>;
}
