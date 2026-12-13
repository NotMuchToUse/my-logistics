import { useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  contactFormSchema,
  type ContactFormValues,
} from "../schemas/contact.schema";
import type { ContactInquiryRecord } from "../types/contact.types";

/* -------------------------------------------------------------------------- */
/* Constants & Local Persistence Helper                                       */
/* -------------------------------------------------------------------------- */

const STORAGE_KEY = "vietcargo_contact_inquiries";

const EMPTY_VALUES: ContactFormValues = {
  subject: "",
  fullName: "",
  phone: "",
  email: "",
  address: "",
  message: "",
};

/**
 * Generates a short human-readable reference code for a submitted inquiry.
 * Output: string formatted as LH-XXXXXX.
 */
function createReferenceCode(): string {
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `LH-${randomDigits}`;
}

/**
 * Appends a submitted contact inquiry to localStorage for demo persistence.
 * Replace this helper with a POST API call when a backend endpoint is added.
 * Input: validated ContactInquiryRecord.
 * Output: void.
 */
function saveInquiryLocally(record: ContactInquiryRecord): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const current = Array.isArray(parsed)
      ? (parsed as ContactInquiryRecord[])
      : [];
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([record, ...current].slice(0, 20)),
    );
  } catch {
    // Ignore storage quota or private browsing errors during UI submission.
  }
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <p id={id} className="text-xs text-destructive" role="alert">
      {message}
    </p>
  );
}

/**
 * Renders the customer contact form with client-side Zod validation,
 * reference code confirmation, and localStorage persistence.
 */
export function ContactForm() {
  const formId = useId();
  const [lastReceipt, setLastReceipt] = useState<ContactInquiryRecord | null>(
    null,
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: EMPTY_VALUES,
  });

  const onSubmit = handleSubmit((values) => {
    const record: ContactInquiryRecord = {
      referenceCode: createReferenceCode(),
      ...values,
      createdAt: new Date().toISOString(),
    };

    saveInquiryLocally(record);
    setLastReceipt(record);
    reset(EMPTY_VALUES);
    toast.success(`Đã ghi nhận liên hệ (${record.referenceCode}).`);
  });

  return (
    <div className="flex flex-col">
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Liên hệ với chúng tôi
        </h2>
        <div
          className="mt-3 h-[3px] w-14 rounded-full bg-primary"
          aria-hidden="true"
        />
      </div>

      {lastReceipt && (
        <div
          className="mb-6 flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm"
          role="status"
          aria-live="polite"
        >
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-foreground">
              Gửi liên hệ thành công — Mã tiếp nhận: {lastReceipt.referenceCode}
            </p>
            <p className="text-muted-foreground">
              VietCargo đã ghi nhận yêu cầu “{lastReceipt.subject}” và sẽ phản
              hồi qua {lastReceipt.phone} hoặc {lastReceipt.email}.
            </p>
            <button
              type="button"
              onClick={() => setLastReceipt(null)}
              className="mt-1 inline-flex text-xs font-medium text-primary hover:underline"
            >
              Ẩn thông báo
            </button>
          </div>
        </div>
      )}

      <form className="space-y-4" noValidate onSubmit={onSubmit}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${formId}-subject`}>
              Tiêu đề
              <span className="ml-1 text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id={`${formId}-subject`}
              placeholder="Nhập tiêu đề"
              className="h-11 bg-muted/40"
              aria-invalid={Boolean(errors.subject)}
              aria-describedby={
                errors.subject ? `${formId}-subject-error` : undefined
              }
              {...register("subject")}
            />
            <FieldError
              id={`${formId}-subject-error`}
              message={errors.subject?.message}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${formId}-full-name`}>
              Họ và tên
              <span className="ml-1 text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id={`${formId}-full-name`}
              autoComplete="name"
              placeholder="Nhập họ và tên"
              className="h-11 bg-muted/40"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={
                errors.fullName ? `${formId}-full-name-error` : undefined
              }
              {...register("fullName")}
            />
            <FieldError
              id={`${formId}-full-name-error`}
              message={errors.fullName?.message}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${formId}-phone`}>
              Số điện thoại
              <span className="ml-1 text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id={`${formId}-phone`}
              type="tel"
              autoComplete="tel"
              placeholder="Nhập số điện thoại"
              className="h-11 bg-muted/40"
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={
                errors.phone ? `${formId}-phone-error` : undefined
              }
              {...register("phone")}
            />
            <FieldError
              id={`${formId}-phone-error`}
              message={errors.phone?.message}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${formId}-email`}>
              Email
              <span className="ml-1 text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id={`${formId}-email`}
              type="email"
              autoComplete="email"
              placeholder="Nhập email"
              className="h-11 bg-muted/40"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? `${formId}-email-error` : undefined
              }
              {...register("email")}
            />
            <FieldError
              id={`${formId}-email-error`}
              message={errors.email?.message}
            />
          </div>
        </div>

        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={`${formId}-address`}>Địa chỉ</Label>
          <Input
            id={`${formId}-address`}
            autoComplete="street-address"
            placeholder="Nhập địa chỉ"
            className="h-11 bg-muted/40"
            aria-invalid={Boolean(errors.address)}
            aria-describedby={
              errors.address ? `${formId}-address-error` : undefined
            }
            {...register("address")}
          />
          <FieldError
            id={`${formId}-address-error`}
            message={errors.address?.message}
          />
        </div>

        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={`${formId}-message`}>
            Nội dung
            <span className="ml-1 text-destructive" aria-hidden="true">
              *
            </span>
          </Label>
          <textarea
            id={`${formId}-message`}
            rows={5}
            placeholder="Nhập nội dung cần hỗ trợ hoặc hợp tác..."
            aria-invalid={Boolean(errors.message)}
            aria-describedby={
              errors.message ? `${formId}-message-error` : undefined
            }
            className="flex w-full resize-y rounded-md border border-input bg-muted/40 px-3 py-2.5 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            {...register("message")}
          />
          <FieldError
            id={`${formId}-message-error`}
            message={errors.message?.message}
          />
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            className="h-12 w-full rounded-full text-sm font-semibold"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Gửi liên hệ
          </Button>
        </div>
      </form>
    </div>
  );
}
