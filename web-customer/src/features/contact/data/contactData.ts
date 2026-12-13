import type {
  ContactDepartment,
  ContactHeadquarters,
} from "../types/contact.types";

/* -------------------------------------------------------------------------- */
/* Demo Contact Information (Swap With Real Team Details If Needed)           */
/* -------------------------------------------------------------------------- */

export const CONTACT_DEPARTMENTS: readonly ContactDepartment[] = [
  {
    id: "business",
    iconKey: "business",
    title: "Hợp tác kinh doanh",
    description:
      "Giải đáp thắc mắc, báo giá tuyến riêng và hợp tác vận chuyển cùng VietCargo.",
    departmentName: "Phòng Kinh Doanh",
    hotline: "0901 234 567",
    email: "kinhdoanh@vietcargo.vn",
  },
  {
    id: "support",
    iconKey: "support",
    title: "Chăm sóc khách hàng",
    description:
      "Hỗ trợ tra cứu vận đơn, điều chỉnh lịch lấy hàng và tiếp nhận khiếu nại dịch vụ.",
    departmentName: "Phòng CSKH",
    hotline: "1900 6868",
    email: "cskh@vietcargo.vn",
  },
  {
    id: "recruitment",
    iconKey: "recruitment",
    title: "Tuyển dụng",
    description:
      "Giải đáp thông tin về vị trí tài xế, điều phối kho vận và nhân sự văn phòng.",
    departmentName: "Phòng Nhân Sự",
    hotline: "0901 234 568",
    email: "tuyendung@vietcargo.vn",
  },
];

export const CONTACT_HEADQUARTERS: ContactHeadquarters = {
  name: "Trung tâm điều phối VietCargo",
  address: "Đường Nguyễn Văn Linh, TP. Cần Thơ, Việt Nam",
  workingHours: "07:30 - 20:00 (Thứ 2 - Chủ nhật)",
  latitude: 10.0299,
  longitude: 105.7689,
};
