export type ContactDepartmentIconKey = "business" | "support" | "recruitment";

export interface ContactDepartment {
  id: string;
  iconKey: ContactDepartmentIconKey;
  title: string;
  description: string;
  departmentName: string;
  hotline: string;
  email: string;
}

export interface ContactHeadquarters {
  name: string;
  address: string;
  workingHours: string;
  latitude: number;
  longitude: number;
}

export interface ContactInquiryRecord {
  referenceCode: string;
  subject: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  message: string;
  createdAt: string;
}
