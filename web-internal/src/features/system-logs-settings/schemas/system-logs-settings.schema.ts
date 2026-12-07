import { z } from "zod";
import type {
  DemoAuditLogQuery,
  DemoErrorLogQuery,
  DemoJsonValue,
  DemoSetting,
  DemoSettingUpdate,
  DemoSettingsQuery,
} from "../types/system-logs-settings.types.ts";

// Length limits and setting policies are demo conventions, not backend contracts.
export const demoIdSchema = z
  .number({ error: "Định danh không hợp lệ." })
  .refine((value) => Number.isSafeInteger(value) && value > 0, {
    error: "Định danh phải là số nguyên dương an toàn.",
  });

export const demoPaginationQuerySchema = z.strictObject(
  {
    page: demoIdSchema,
    per_page: demoIdSchema.max(100, "Mỗi trang tối đa 100 dòng.").default(30),
  },
  { error: "Phân trang không hợp lệ." },
);

export const demoDateSchema = z
  .string({ error: "Ngày không hợp lệ." })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD.")
  .refine((value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
  }, "Ngày không tồn tại.");

const demoFilterSchema = (max: number) =>
  z
    .string({ error: "Bộ lọc không hợp lệ." })
    .max(max, `Bộ lọc tối đa ${max} ký tự.`)
    .refine((value) => value.trim().length > 0, "Bộ lọc không được để trống.");

const dateRangeShape = {
  from: demoDateSchema.optional(),
  to: demoDateSchema.optional(),
};

function validDateRange(value: { from?: string; to?: string }): boolean {
  return value.from === undefined || value.to === undefined || value.from <= value.to;
}

export const demoAuditLogQuerySchema = z
  .strictObject(
    {
      ...demoPaginationQuerySchema.shape,
      user_id: demoIdSchema.optional(),
      action: demoFilterSchema(100).optional(),
      table_name: demoFilterSchema(100).optional(),
      record_id: demoIdSchema.optional(),
      ...dateRangeShape,
    },
    { error: "Bộ lọc audit không hợp lệ." },
  )
  .refine(validDateRange, {
    path: ["to"],
    error: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
  }) satisfies z.ZodType<DemoAuditLogQuery>;

// Validating raw Demo JSON does not sanitize it for display.
export const demoJsonValueSchema: z.ZodType<DemoJsonValue> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number().finite(),
    z.string(),
    z.array(demoJsonValueSchema),
    z.record(z.string(), demoJsonValueSchema),
  ]),
);

export const demoAuditValuesSchema = z.strictObject(
  {
    old_values: demoJsonValueSchema,
    new_values: demoJsonValueSchema,
  },
  { error: "Dữ liệu so sánh không hợp lệ." },
);

export const demoErrorSeveritySchema = z.enum(
  ["warning", "error", "critical"],
  { error: "Mức độ lỗi Demo không hợp lệ." },
);

export const demoErrorLogQuerySchema = z
  .strictObject(
    {
      ...demoPaginationQuerySchema.shape,
      level: demoErrorSeveritySchema.optional(),
      error_code: demoFilterSchema(100).optional(),
      keyword: demoFilterSchema(200).optional(),
      ...dateRangeShape,
    },
    { error: "Bộ lọc lỗi không hợp lệ." },
  )
  .refine(validDateRange, {
    path: ["to"],
    error: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
  }) satisfies z.ZodType<DemoErrorLogQuery>;

export const demoSettingsQuerySchema = z.strictObject(
  {
    group: demoFilterSchema(100).optional(),
    key: demoFilterSchema(100).optional(),
  },
  { error: "Bộ lọc cấu hình không hợp lệ." },
) satisfies z.ZodType<DemoSettingsQuery>;

export const demoSettingUpdateSchema = z.strictObject(
  {
    key: demoFilterSchema(100),
    value: z.union([z.string().max(4096), z.number().finite(), z.boolean()]),
  },
  { error: "Dữ liệu cập nhật không hợp lệ." },
) satisfies z.ZodType<DemoSettingUpdate>;

export type DemoSettingPolicy = { editable: boolean } & (
  | { value_type: "string"; min_length: number; max_length: number }
  | { value_type: "number"; min: number; max: number; integer: boolean }
  | { value_type: "boolean" }
);

// Both arguments must come from trusted demo service state, not the update request.
export function createDemoSettingUpdateSchema(
  setting: DemoSetting,
  allowlist: ReadonlyMap<string, DemoSettingPolicy>,
) {
  return demoSettingUpdateSchema.superRefine((update, context) => {
    const policy = allowlist.get(update.key);
    if (!policy || update.key !== setting.key || !policy.editable || !setting.editable) {
      context.addIssue({
        code: "custom",
        path: ["key"],
        message: "Cấu hình không được phép cập nhật.",
      });
      return;
    }

    if (policy.value_type !== setting.value_type || typeof update.value !== policy.value_type) {
      context.addIssue({
        code: "custom",
        path: ["value"],
        message: "Kiểu giá trị cấu hình không hợp lệ.",
      });
      return;
    }

    let valid = false;
    if (policy.value_type === "string" && typeof update.value === "string") {
      valid =
        Number.isSafeInteger(policy.min_length) &&
        Number.isSafeInteger(policy.max_length) &&
        policy.min_length >= 0 &&
        policy.max_length <= 4096 &&
        policy.min_length <= policy.max_length &&
        update.value.length >= policy.min_length &&
        update.value.length <= policy.max_length;
    } else if (policy.value_type === "number" && typeof update.value === "number") {
      valid =
        Number.isFinite(policy.min) &&
        Number.isFinite(policy.max) &&
        policy.min <= policy.max &&
        update.value >= policy.min &&
        update.value <= policy.max &&
        (!policy.integer || Number.isSafeInteger(update.value));
    } else if (policy.value_type === "boolean" && typeof update.value === "boolean") {
      valid = true;
    }

    if (!valid) {
      context.addIssue({
        code: "custom",
        path: ["value"],
        message: "Giá trị không đáp ứng giới hạn cấu hình Demo.",
      });
    }
  });
}
