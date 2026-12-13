import { Briefcase, Headset, Mail, Phone, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type {
  ContactDepartment,
  ContactDepartmentIconKey,
} from "../types/contact.types";

export interface ContactDepartmentsProps {
  departments: readonly ContactDepartment[];
}

const DEPARTMENT_ICONS: Record<ContactDepartmentIconKey, LucideIcon> = {
  business: Briefcase,
  support: Headset,
  recruitment: UserPlus,
};

/**
 * Strips spacing from display phone numbers for tel: links.
 * Input: formatted hotline string.
 * Output: compact numeric string safe for href="tel:...".
 */
function toTelHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, "")}`;
}

/**
 * Renders the 3-column contact department summary grid.
 * Input: departments array containing title, description, hotline, and email.
 * Output: responsive section with direct tel and mailto links.
 */
export function ContactDepartments({ departments }: ContactDepartmentsProps) {
  return (
    <section aria-label="Các bộ phận liên hệ">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-3 lg:gap-10">
        {departments.map((dept) => {
          const Icon = DEPARTMENT_ICONS[dept.iconKey];
          return (
            <article
              key={dept.id}
              className="flex h-full flex-col rounded-xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
            >
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </div>

              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                {dept.title}
              </h2>

              <p className="mt-2.5 flex-1 text-sm leading-relaxed text-muted-foreground">
                {dept.description}
              </p>

              <div
                className="my-4 h-[2px] w-10 rounded-full bg-primary"
                aria-hidden="true"
              />

              <div className="space-y-1.5 text-sm">
                <p className="font-medium text-foreground">
                  {dept.departmentName}
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Hotline:</span>
                  <a
                    href={toTelHref(dept.hotline)}
                    className="font-medium text-foreground transition-colors hover:text-primary hover:underline"
                  >
                    {dept.hotline}
                  </a>
                </p>
                <p className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="shrink-0">Email:</span>
                  <a
                    href={`mailto:${dept.email}`}
                    className="truncate font-medium text-foreground transition-colors hover:text-primary hover:underline"
                  >
                    {dept.email}
                  </a>
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
