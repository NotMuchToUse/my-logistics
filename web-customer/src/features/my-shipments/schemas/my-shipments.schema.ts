import { z } from "zod";

export const cancelPickupRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập lý do hủy.")
    .max(255, "Lý do hủy không được vượt quá 255 ký tự."),
});

export type CancelPickupRequestValues = z.infer<
  typeof cancelPickupRequestSchema
>;
