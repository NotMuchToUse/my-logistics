import { z } from "zod";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^(0|\+84)\d{8,10}$/;

/**
 * Normalizes a phone string by removing spaces, dots, and hyphens.
 * Input: raw phone string from form field.
 * Output: digits string with optional leading + sign.
 */
function normalizePhoneInput(raw: string): string {
  return raw.replace(/[\s.-]/g, "");
}

export const contactFormSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(3, "Vui lòng nhập tiêu đề (tối thiểu 3 ký tự).")
    .max(120, "Tiêu đề tối đa 120 ký tự."),
  fullName: z
    .string()
    .trim()
    .min(2, "Vui lòng nhập họ và tên.")
    .max(80, "Họ và tên tối đa 80 ký tự."),
  phone: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập số điện thoại.")
    .refine(
      (value) => PHONE_PATTERN.test(normalizePhoneInput(value)),
      "Số điện thoại không hợp lệ (ví dụ: 0901234567).",
    ),
  email: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email.")
    .refine((value) => EMAIL_PATTERN.test(value), "Địa chỉ email không hợp lệ."),
  address: z.string().trim().max(200, "Địa chỉ tối đa 200 ký tự."),
  message: z
    .string()
    .trim()
    .min(10, "Vui lòng nhập nội dung (tối thiểu 10 ký tự).")
    .max(1500, "Nội dung tối đa 1500 ký tự."),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;
