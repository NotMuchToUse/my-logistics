import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { ContactDepartments } from "../components/ContactDepartments";
import { ContactForm } from "../components/ContactForm";
import { ContactMap } from "../components/ContactMap";
import {
  CONTACT_DEPARTMENTS,
  CONTACT_HEADQUARTERS,
} from "../data/contactData";

/**
 * Full customer contact page with breadcrumb, 3 department cards,
 * validated inquiry form, and headquarters Leaflet map.
 */
export function ContactPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <nav
        aria-label="Breadcrumb"
        className="mb-8 flex items-center gap-1.5 text-sm text-muted-foreground"
      >
        <Link to="/" className="transition-colors hover:text-primary">
          Trang chủ
        </Link>
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="font-medium text-primary">Liên hệ</span>
      </nav>

      <div className="space-y-14 lg:space-y-16">
        <ContactDepartments departments={CONTACT_DEPARTMENTS} />

        <section
          aria-label="Biểu mẫu liên hệ và bản đồ trụ sở"
          className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12"
        >
          <div className="lg:col-span-6">
            <ContactForm />
          </div>
          <div className="lg:col-span-6">
            <ContactMap headquarters={CONTACT_HEADQUARTERS} />
          </div>
        </section>
      </div>
    </div>
  );
}

export default ContactPage;
