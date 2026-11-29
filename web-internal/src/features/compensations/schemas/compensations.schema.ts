import { z } from "zod";
import type {
  DemoCompensationApproval,
  DemoCompensationProposal,
  DemoVnd,
} from "../types/compensations.types.ts";

// These limits and fields are for the isolated demo, not a Compensation API contract.
export const demoVndSchema = z.custom<DemoVnd>(
  (value) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
  { error: "Số tiền phải là số nguyên VND không âm và an toàn." },
);

const positiveVndSchema = demoVndSchema.refine((value) => value > 0, {
  error: "Số tiền phải lớn hơn 0.",
});

const demoIdSchema = z
  .string({ error: "Định danh không hợp lệ." })
  .regex(/^[1-9]\d*$/, "Định danh phải là chuỗi số nguyên dương.");

export const demoCompensationMethodSchema = z.enum(
  ["bank_transfer", "cash_voucher", "invoice_offset"],
  { error: "Hình thức đền bù không hợp lệ." },
);

export const demoAllocationMethodSchema = z.enum(
  ["company_100", "staff_100", "shared"],
  { error: "Hình thức phân bổ không hợp lệ." },
);

const demoScopeSchema = z.strictObject(
  {
    scope_type: z.enum(
      ["hq_all", "region_center", "branch", "post_office", "warehouse"],
      { error: "Loại phạm vi không hợp lệ." },
    ),
    branch_id: z
      .number({ error: "Chi nhánh không hợp lệ." })
      .refine((value) => Number.isSafeInteger(value) && value > 0, {
        error: "Chi nhánh không hợp lệ.",
      })
      .nullable(),
    warehouse_id: z
      .number({ error: "Kho không hợp lệ." })
      .refine((value) => Number.isSafeInteger(value) && value > 0, {
        error: "Kho không hợp lệ.",
      })
      .nullable(),
  },
  { error: "Phạm vi không hợp lệ." },
);

function normalizedEvidenceUrl(value: string): string | null {
  if (
    /\s/u.test(value) ||
    Array.from(value).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

const demoEvidenceUrlsSchema = z
  .array(
    z
      .string({ error: "URL chứng từ phải là chuỗi." })
      .max(500, "URL chứng từ tối đa 500 ký tự.")
      .trim()
      .min(1, "URL chứng từ không được để trống.")
      .refine((value) => normalizedEvidenceUrl(value) !== null, {
        error: "URL chứng từ phải là HTTPS hợp lệ, không chứa thông tin đăng nhập.",
      }),
    { error: "Danh sách chứng từ không hợp lệ." },
  )
  .max(10, "Tối đa 10 chứng từ.")
  .superRefine((urls, context) => {
    const seen = new Set<string>();
    urls.forEach((value, index) => {
      const normalized = normalizedEvidenceUrl(value);
      if (normalized !== null && seen.has(normalized)) {
        context.addIssue({
          code: "custom",
          path: [index],
          message: "URL chứng từ bị trùng.",
        });
      } else if (normalized !== null) {
        seen.add(normalized);
      }
    });
  });

export const demoCompensationProposalSchema = z.strictObject(
  {
    incident_id: demoIdSchema,
    shipment_id: demoIdSchema,
    scope: demoScopeSchema,
    claimed_amount: positiveVndSchema,
    evidence_urls: demoEvidenceUrlsSchema,
  },
  { error: "Dữ liệu đề xuất không hợp lệ." },
) satisfies z.ZodType<DemoCompensationProposal>;

const demoApprovalFieldsSchema = z.strictObject(
  {
    compensation_method: demoCompensationMethodSchema,
    approved_amount: positiveVndSchema,
    allocation_method: demoAllocationMethodSchema,
    company_liability_amount: demoVndSchema,
    staff_liability_amount: demoVndSchema,
    responsible_user_id: z
      .string({ error: "Người chịu trách nhiệm không hợp lệ." })
      .trim()
      .nullable(),
  },
  { error: "Dữ liệu phê duyệt không hợp lệ." },
);

export function createDemoCompensationApprovalSchema(
  proposal: Pick<DemoCompensationProposal, "claimed_amount">,
) {
  return demoApprovalFieldsSchema
    .superRefine((approval, context) => {
      const claimed = positiveVndSchema.safeParse(proposal.claimed_amount);
      if (!claimed.success) {
        context.addIssue({
          code: "custom",
          path: ["approved_amount"],
          message: "Số tiền yêu cầu của hồ sơ không hợp lệ.",
        });
      } else if (approval.approved_amount > claimed.data) {
        context.addIssue({
          code: "custom",
          path: ["approved_amount"],
          message: "Số tiền duyệt không được vượt số tiền yêu cầu.",
        });
      }

      const { approved_amount, company_liability_amount, staff_liability_amount } = approval;
      const total = company_liability_amount + staff_liability_amount;
      if (!Number.isSafeInteger(total)) {
        context.addIssue({
          code: "custom",
          path: ["staff_liability_amount"],
          message: "Tổng phân bổ vượt giới hạn số nguyên an toàn.",
        });
      } else if (total !== approved_amount) {
        context.addIssue({
          code: "custom",
          path: ["staff_liability_amount"],
          message: "Tổng phân bổ phải bằng số tiền duyệt.",
        });
      }

      if (approval.allocation_method === "company_100" && staff_liability_amount !== 0) {
        context.addIssue({
          code: "custom",
          path: ["staff_liability_amount"],
          message: "Công ty chịu 100% thì phần nhân viên phải bằng 0.",
        });
      }
      if (approval.allocation_method === "staff_100" && company_liability_amount !== 0) {
        context.addIssue({
          code: "custom",
          path: ["company_liability_amount"],
          message: "Nhân viên chịu 100% thì phần công ty phải bằng 0.",
        });
      }
      if (approval.allocation_method === "shared") {
        if (company_liability_amount === 0) {
          context.addIssue({
            code: "custom",
            path: ["company_liability_amount"],
            message: "Phần công ty phải lớn hơn 0 khi cùng chia sẻ.",
          });
        }
        if (staff_liability_amount === 0) {
          context.addIssue({
            code: "custom",
            path: ["staff_liability_amount"],
            message: "Phần nhân viên phải lớn hơn 0 khi cùng chia sẻ.",
          });
        }
      }
      if (staff_liability_amount > 0 && !approval.responsible_user_id) {
        context.addIssue({
          code: "custom",
          path: ["responsible_user_id"],
          message: "Vui lòng chọn người chịu trách nhiệm.",
        });
      }
    })
    .transform((approval) => ({
      ...approval,
      responsible_user_id:
        approval.staff_liability_amount === 0 ? null : approval.responsible_user_id,
    })) satisfies z.ZodType<DemoCompensationApproval>;
}
