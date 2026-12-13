import { z } from "zod";

const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export const changePasswordSchema = z
  .object({
    current_password: z
      .string()
      .min(1, "Vui lòng nhập mật khẩu hiện tại."),
    new_password: z
      .string()
      .min(1, "Vui lòng nhập mật khẩu mới.")
      .regex(
        PASSWORD_POLICY_REGEX,
        "Mật khẩu mới phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số.",
      ),
    new_password_confirmation: z
      .string()
      .min(1, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((data) => data.new_password === data.new_password_confirmation, {
    path: ["new_password_confirmation"],
    message: "Xác nhận mật khẩu mới không khớp.",
  })
  .refine((data) => data.new_password !== data.current_password, {
    path: ["new_password"],
    message: "Mật khẩu mới phải khác mật khẩu hiện tại.",
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
