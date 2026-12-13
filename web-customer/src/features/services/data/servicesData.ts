export interface ServicePackageItem {
  id: "parcel" | "ftl" | "ltl";
  title: string;
  subtitle: string;
}

export interface ServiceHighlightCard {
  id: string;
  title: string;
  subtitle: string;
  imageSlotLabel: string;
  imageSrc?: string;
  imageAlt?: string;
}

export interface ServiceCoreValueItem {
  id: "fast" | "saving" | "convenient";
  label: string;
}

export interface ServiceDetailBlock {
  id: string;
  title: string;
  bullets: string[];
  imageSlotLabel: string;
  imageSrc?: string;
  imageAlt?: string;
  imageHint: string;
  imagePosition: "left" | "right";
  showRateButton?: boolean;
}

export interface ServicePillarItem {
  id: "lcl" | "fcl" | "bulk";
  title: string;
  bullets: string[];
}

export interface ServicePillarSection {
  title: string;
  items: ServicePillarItem[];
}

export interface ServicePageContent {
  slug: string;
  categoryLabel: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  heroImageLabel: string;
  heroImageSrc?: string;
  heroImageAlt?: string;
  introSubtitle: string;
  introVariant: "split-packages" | "three-cards" | "two-cards" | "three-icons";
  primaryImageLabel?: string;
  primaryImageSrc?: string;
  primaryImageAlt?: string;
  secondaryImageLabel?: string;
  secondaryImageSrc?: string;
  secondaryImageAlt?: string;
  packages?: ServicePackageItem[];
  highlightCards?: ServiceHighlightCard[];
  coreValues?: ServiceCoreValueItem[];
  blocks: ServiceDetailBlock[];
  pillarSection?: ServicePillarSection;
}

export interface RelatedServiceCard {
  slug: string;
  title: string;
  imageSlotLabel: string;
  imageSrc?: string;
  imageAlt?: string;
  group?: "transport" | "support";
}

export const SERVICE_MENU_TREE = [
  {
    label: "Dịch vụ chung",
    slug: "dich-vu-chung",
    to: "/services",
  },
  {
    label: "Vận tải",
    slug: "van-tai",
    to: "/services/van-tai-duong-bo",
    children: [
      {
        label: "Vận tải đường bộ",
        slug: "van-tai-duong-bo",
        to: "/services/van-tai-duong-bo",
      },
      {
        label: "Vận tải đường sắt",
        slug: "van-tai-duong-sat",
        to: "/services/van-tai-duong-sat",
      },
      {
        label: "Vận tải đường biển",
        slug: "van-tai-duong-bien",
        to: "/services/van-tai-duong-bien",
      },
      {
        label: "Vận tải đường hàng không",
        slug: "van-tai-duong-hang-khong",
        to: "/services/van-tai-duong-hang-khong",
      },
    ],
  },
  {
    label: "Hải quan",
    slug: "hai-quan",
    to: "/services/hai-quan",
  },
  {
    label: "Kho bãi",
    slug: "kho-bai",
    to: "/services/kho-bai",
  },
  {
    label: "Đóng gói & Chia chọn",
    slug: "dong-goi-chia-chon",
    to: "/services/dong-goi-chia-chon",
  },
  {
    label: "Giao hàng điểm cuối",
    slug: "giao-hang-diem-cuoi",
    to: "/services/giao-hang-diem-cuoi",
  },
];

export const RELATED_SERVICES: RelatedServiceCard[] = [
  {
    slug: "van-tai-duong-bo",
    title: "Vận tải đường bộ",
    group: "transport",
    imageSlotLabel: "Khung ảnh dịch vụ Vận tải đường bộ (4:5)",
    imageSrc: "/images/services/road-freight.jpg",
    imageAlt: "Dịch vụ vận tải đường bộ VietCargo",
  },
  {
    slug: "van-tai-duong-sat",
    title: "Vận tải đường sắt",
    group: "transport",
    imageSlotLabel: "Khung ảnh dịch vụ Vận tải đường sắt (4:5)",
    imageSrc: "/images/services/rail-freight.jpg",
    imageAlt: "Dịch vụ vận tải đường sắt VietCargo",
  },
  {
    slug: "van-tai-duong-bien",
    title: "Vận tải đường biển",
    group: "transport",
    imageSlotLabel: "Khung ảnh dịch vụ Vận tải đường biển (4:5)",
    imageSrc: "/images/services/sea-freight.jpg",
    imageAlt: "Dịch vụ vận tải đường biển VietCargo",
  },
  {
    slug: "van-tai-duong-hang-khong",
    title: "Vận tải đường hàng không",
    group: "transport",
    imageSlotLabel: "Khung ảnh dịch vụ Vận tải đường hàng không (4:5)",
    imageSrc: "/images/services/air-freight.jpg",
    imageAlt: "Dịch vụ vận tải đường hàng không VietCargo",
  },
  {
    slug: "hai-quan",
    title: "Hải quan",
    group: "support",
    imageSlotLabel: "Khung ảnh dịch vụ Hải quan (4:5)",
    imageSrc: "/images/services/customs.jpg",
    imageAlt: "Dịch vụ hải quan VietCargo",
  },
  {
    slug: "kho-bai",
    title: "Kho bãi",
    group: "support",
    imageSlotLabel: "Khung ảnh dịch vụ Kho bãi (4:5)",
    imageSrc: "/images/services/warehouse.jpg",
    imageAlt: "Dịch vụ kho bãi VietCargo",
  },
  {
    slug: "dong-goi-chia-chon",
    title: "Đóng gói & Chia chọn",
    group: "support",
    imageSlotLabel: "Khung ảnh Đóng gói & Chia chọn (4:5)",
    imageSrc: "/images/services/packing-sorting.jpg",
    imageAlt: "Dịch vụ đóng gói và chia chọn VietCargo",
  },
  {
    slug: "giao-hang-diem-cuoi",
    title: "Giao hàng điểm cuối",
    group: "support",
    imageSlotLabel: "Khung ảnh dịch vụ Giao hàng điểm cuối (4:5)",
    imageSrc: "/images/services/last-mile.jpg",
    imageAlt: "Dịch vụ giao hàng điểm cuối VietCargo",
  },
];

export const TRANSPORT_SERVICE_CARDS: RelatedServiceCard[] = RELATED_SERVICES.filter(
  (item) => item.group === "transport",
);

export const SUPPORT_SERVICE_CARDS: RelatedServiceCard[] = RELATED_SERVICES.filter(
  (item) => item.group === "support",
);

const ROAD_TRANSPORT_CONTENT: ServicePageContent = {
  slug: "van-tai-duong-bo",
  categoryLabel: "Vận tải",
  title: "Dịch vụ vận tải đường bộ",
  seoTitle: "Dịch vụ vận tải đường bộ toàn quốc & xuyên biên giới | VietCargo",
  seoDescription:
    "Hệ thống hơn 5.000 xe tải và container vận chuyển hàng hóa đến 34/34 tỉnh thành và xuyên biên giới. Gửi kiện, gửi lô, gửi hàng nguyên chuyến tối ưu chi phí.",
  heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ vận tải đường bộ (1920 × 420px)",
  heroImageSrc: "/images/road-freight-hero.png",
  heroImageAlt: "Dịch vụ vận tải đường bộ VietCargo",
  introSubtitle:
    "Hệ thống hơn 5.000 xe tải & container có khả năng vận chuyển hàng hóa đến 34/34 tỉnh thành và xuyên biên giới (Cross Border)",
  introVariant: "split-packages",
  primaryImageLabel: "Khung ảnh chính — Đội ngũ khai thác & xếp dỡ hàng hóa (4:3)",
  primaryImageSrc: "/images/road-freight-operations.png",
  primaryImageAlt: "Đội ngũ khai thác và xếp dỡ hàng hóa VietCargo",
  secondaryImageLabel: "Khung ảnh phụ góc phải — Bãi tập kết xe tải đường dài (1:1)",
  secondaryImageSrc: "/images/road-freight-yard.png",
  secondaryImageAlt: "Bãi tập kết xe tải đường dài VietCargo",
  packages: [
    {
      id: "parcel",
      title: "Gửi kiện",
      subtitle: "Đóng gói cẩn thận, đúng quy trình",
    },
    {
      id: "ftl",
      title: "Gửi hàng nguyên chuyến",
      subtitle: "Chi phí tối ưu",
    },
    {
      id: "ltl",
      title: "Gửi lô",
      subtitle: "Thời gian nhanh chóng",
    },
  ],
  blocks: [
    {
      id: "noi-dia",
      title: "Vận chuyển nội địa",
      bullets: [
        "5.000 điểm giao nhận phủ khắp cả nước",
        "3.000 xe ô tô phục vụ 30.000 tấn hàng mỗi ngày",
        "Hệ thống vận tải linh hoạt",
      ],
      imageSlotLabel: "Khung ảnh Vận chuyển nội địa — Đoàn xe vận tải tuyến Bắc Nam (16:10)",
      imageSrc: "/images/road-freight-domestic.png",
      imageAlt: "Đoàn xe vận tải nội địa tuyến Bắc Nam VietCargo",
      imageHint: "Gắn ảnh thực tế đội xe đường bộ hoặc bãi trung chuyển tại đây",
      imagePosition: "right",
      showRateButton: true,
    },
    {
      id: "xuyen-bien-gioi",
      title: "Vận chuyển quốc tế xuyên biên giới",
      bullets: [
        "Chuyên tuyến: Việt Nam - Trung Quốc, Lào, Campuchia, Thái Lan, Myanmar...",
        "Vận chuyển hàng quá khổ, siêu trường, siêu trọng...",
        "Giảm tối đa thời gian hàng trung chuyển và hàng tồn kho",
        "Thời gian vận chuyển nhanh",
        "Tiết kiệm chi phí",
      ],
      imageSlotLabel: "Khung ảnh Vận chuyển quốc tế xuyên biên giới — Bãi container & cửa khẩu (16:10)",
      imageSrc: "/images/road-freight-cross-border.png",
      imageAlt: "Vận chuyển quốc tế xuyên biên giới qua bãi container và cửa khẩu",
      imageHint: "Gắn ảnh cảng cạn ICD hoặc xe container cửa khẩu tại đây",
      imagePosition: "left",
      showRateButton: true,
    },
  ],
};

const RAIL_TRANSPORT_CONTENT: ServicePageContent = {
  slug: "van-tai-duong-sat",
  categoryLabel: "Vận tải",
  title: "Dịch vụ vận tải đường sắt",
  seoTitle: "Dịch vụ vận tải đường sắt chuyên tuyến Bắc Nam | VietCargo",
  seoDescription:
    "Hệ thống đường sắt chuyên tuyến Bắc Nam, có khả năng vận chuyển 900 tấn hàng hóa mỗi ngày đến 34/34 tỉnh thành và xuyên biên giới (Cross Border).",
  heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ vận tải đường sắt (1920 × 420px)",
  heroImageSrc: "/images/rail-freight-hero.png",
  heroImageAlt: "Dịch vụ vận tải đường sắt VietCargo",
  introSubtitle:
    "Hệ thống đường sắt chuyên tuyến Bắc Nam, có khả năng vận chuyển 900 tấn hàng hóa mỗi ngày đến 34/34 tỉnh thành và xuyên biên giới (Cross Border)",
  introVariant: "three-cards",
  highlightCards: [
    {
      id: "trains",
      title: "12 Chuyến tàu",
      subtitle: "Chuyên tuyến Bắc Nam",
      imageSlotLabel: "Khung ảnh thẻ 1 — Đầu máy & đoàn tàu chuyên tuyến Bắc Nam (16:10)",
      imageSrc: "/images/rail-freight-locomotive.png",
      imageAlt: "Đầu máy và đoàn tàu chuyên tuyến Bắc Nam VietCargo",
    },
    {
      id: "wagons",
      title: "50 Toa tàu",
      subtitle: "Chuyên dụng chở hàng",
      imageSlotLabel: "Khung ảnh thẻ 2 — Toa tàu container chuyên dụng chở hàng (16:10)",
      imageSrc: "/images/rail-freight-wagons.png",
      imageAlt: "Toa tàu container chuyên dụng chở hàng VietCargo",
    },
    {
      id: "capacity",
      title: "900 tấn hàng",
      subtitle: "Phục vụ mỗi ngày",
      imageSlotLabel: "Khung ảnh thẻ 3 — Kho bãi & năng lực khai thác 900 tấn/ngày (16:10)",
      imageSrc: "/images/rail-freight-warehouse.png",
      imageAlt: "Kho bãi và năng lực khai thác 900 tấn mỗi ngày VietCargo",
    },
  ],
  blocks: [
    {
      id: "dich-vu-van-chuyen-duong-sat",
      title: "Dịch vụ vận chuyển",
      bullets: [
        "Vận chuyển hàng kết nối từ Ga đến Kho",
        "Vận chuyển hàng nguyên lô, nguyên toa, nguyên Container",
        "Vận chuyển hàng lẻ",
      ],
      imageSlotLabel: "Khung ảnh Dịch vụ vận chuyển — Đoàn tàu hàng tuyến Bắc Nam (16:10)",
      imageSrc: "/images/rail-freight-service.png",
      imageAlt: "Đoàn tàu chở hàng chuyên tuyến Bắc Nam VietCargo",
      imageHint: "Gắn ảnh đoàn tàu chở hàng tuyến Bắc Nam tại đây",
      imagePosition: "right",
      showRateButton: false,
    },
    {
      id: "uu-diem-vuot-troi-duong-sat",
      title: "Ưu điểm vượt trội",
      bullets: [
        "Tốc độ vận chuyển nhanh, hạn chế tối đa rủi ro",
        "Chi phí vận chuyển thấp",
        "Thân thiện với môi trường",
        "Vận chuyển đa dạng mọi loại hàng hóa",
      ],
      imageSlotLabel: "Khung ảnh Ưu điểm vượt trội — Toa tàu container trên đường ray (16:10)",
      imageSrc: "/images/rail-freight-advantages.png",
      imageAlt: "Ưu điểm vượt trội vận tải container đường sắt VietCargo",
      imageHint: "Gắn ảnh toa tàu container đường sắt tại đây",
      imagePosition: "left",
      showRateButton: false,
    },
  ],
};

const SEA_TRANSPORT_CONTENT: ServicePageContent = {
  slug: "van-tai-duong-bien",
  categoryLabel: "Vận tải",
  title: "Dịch vụ vận tải đường biển",
  seoTitle: "Dịch vụ vận tải đường biển nội địa & quốc tế (FCL/LCL/Bulk) | VietCargo",
  seoDescription:
    "Các tuyến đi thẳng thông qua mạng lưới đại lý lâu năm và là đối tác chiến lược với các hãng tàu lớn: COSCO, SITC, CMA - CGM, IAL, EMC.",
  heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ vận tải đường biển (1920 × 420px)",
  heroImageSrc: "/images/sea-freight-hero.png",
  heroImageAlt: "Dịch vụ vận tải đường biển VietCargo",
  introSubtitle:
    "Các tuyến đi thẳng thông qua mạng lưới đại lý lâu năm và là đối tác chiến lược với các hãng tàu lớn: COSCO, SITC, CMA - CGM, IAL, EMC",
  introVariant: "two-cards",
  highlightCards: [
    {
      id: "daily-tonnage",
      title: "10.000 - 60.000 tấn",
      subtitle: "Tải trọng hàng hoá mỗi ngày",
      imageSlotLabel: "Khung ảnh thẻ 1 — Tàu container cảng biển (10.000 - 60.000 tấn/ngày)",
      imageSrc: "/images/sea-freight-vessel.png",
      imageAlt: "Tàu container cảng biển tải trọng 10.000 đến 60.000 tấn mỗi ngày VietCargo",
    },
    {
      id: "monthly-capacity",
      title: "100.000 - 150.000 tấn",
      subtitle: "Công suất mỗi tháng",
      imageSlotLabel: "Khung ảnh thẻ 2 — Cầu cảng & bãi container quốc tế (100.000 - 150.000 tấn/tháng)",
      imageSrc: "/images/sea-freight-port.png",
      imageAlt: "Cầu cảng và bãi container quốc tế công suất 100.000 đến 150.000 tấn mỗi tháng VietCargo",
    },
  ],
  blocks: [
    {
      id: "duong-thuy-noi-dia",
      title: "Dịch vụ vận chuyển đường thuỷ nội địa",
      bullets: [
        "Uy tín và có mối quan hệ rộng rãi với các hãng tàu lớn: Gemadept, Vinafco, GLS, Vsico, Hải An, Viễn Đông...",
        "Mạng lưới phục vụ bao gồm các cảng và các cảng nước sâu trên cả nước.",
        "Thiết kế các gói dịch vụ vận chuyển phù hợp với từng loại hàng hóa...",
      ],
      imageSlotLabel: "Khung ảnh Vận chuyển đường thuỷ nội địa — Tàu chở container trên biển (16:10)",
      imageSrc: "/images/sea-freight-inland.png",
      imageAlt: "Dịch vụ vận chuyển đường thuỷ nội địa VietCargo",
      imageHint: "Gắn ảnh tàu container vận chuyển đường thuỷ nội địa tại đây",
      imagePosition: "right",
      showRateButton: true,
    },
  ],
  pillarSection: {
    title: "Vận tải đường biển quốc tế và gom hàng lẻ (LCL)",
    items: [
      {
        id: "lcl",
        title: "Gom hàng lẻ (LCL) tại kho CFS:",
        bullets: [
          "Lịch trình đóng hàng lẻ cố định",
          "Đội ngũ nhân viên nhiều kinh nghiệm & am hiểu nghiệp vụ",
          "Tiết kiệm chi phí và thời gian cho chủ hàng",
        ],
      },
      {
        id: "fcl",
        title: "Vận chuyển nguyên container (FCL)",
        bullets: [
          "Thời gian vận chuyển nhanh",
          "Chi phí vận chuyển rẻ nhờ tận dụng tối đa không gian của container",
          "Hàng hóa được quản lý nghiêm ngặt",
        ],
      },
      {
        id: "bulk",
        title: "Vận chuyển nguyên tàu (Bulk)",
        bullets: [
          "Hình thức vận chuyển nguyên một con tàu để chở hàng có trọng lượng được tính theo đơn vị nghìn tấn",
          "Phù hợp với nhóm hàng hóa như: sắt, nhôm, đồng, than, gỗ, xi măng, cát sỏi,...",
        ],
      },
    ],
  },
};

const AIR_TRANSPORT_CONTENT: ServicePageContent = {
  slug: "van-tai-duong-hang-khong",
  categoryLabel: "Vận tải",
  title: "Dịch vụ vận tải đường hàng không",
  seoTitle: "Dịch vụ vận tải đường hàng không nội địa & quốc tế | VietCargo",
  seoDescription:
    "Làm chủ tất cả đường bay nội địa và hơn 220 sân bay Quốc tế lớn. Hoạt động liên tục tại 22 sân bay, đáp ứng 200 tấn hàng hóa/ngày và dịch vụ AOG nhanh chóng.",
  heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ vận tải đường hàng không (1920 × 420px)",
  heroImageSrc: "/images/air-freight-hero.png",
  heroImageAlt: "Dịch vụ vận tải đường hàng không VietCargo",
  introSubtitle:
    "Làm chủ tất cả đường bay nội địa và hơn 220 sân bay Quốc tế lớn",
  introVariant: "three-icons",
  coreValues: [
    {
      id: "fast",
      label: "Nhanh chóng",
    },
    {
      id: "saving",
      label: "Tiết kiệm",
    },
    {
      id: "convenient",
      label: "Tiện lợi",
    },
  ],
  blocks: [
    {
      id: "hang-khong-noi-dia",
      title: "Dịch vụ vận tải hàng không nội địa",
      bullets: [
        "Hoạt động liên tục tại 22 sân bay",
        "Lịch trình bay cố định",
        "Đáp ứng 200 tấn hàng hóa/ ngày",
        "Chuyên tuyến Hà Nội - Đà Nẵng - Hồ Chí Minh - Cần Thơ",
      ],
      imageSlotLabel: "Khung ảnh Vận tải hàng không nội địa — Máy bay khai thác hàng hóa tại sân bay (16:10)",
      imageSrc: "/images/air-freight-domestic.png",
      imageAlt: "Dịch vụ vận tải hàng không nội địa VietCargo",
      imageHint: "Gắn ảnh khai thác hàng hóa tại sân bay nội địa tại đây",
      imagePosition: "right",
      showRateButton: true,
    },
    {
      id: "hang-khong-quoc-te",
      title: "Vận tải hàng không quốc tế",
      bullets: [
        "Chuyên tuyến Mỹ, Malaysia, Singapore, Nhật Bản, Đài Loan, Trung Quốc.",
        "Đối tác chiến lược của Eva Air, China Airline, Singapore Airline,..",
        "Nhận vận chuyển mọi hàng hóa (không nằm trong danh mục cấm)",
        "Dịch vụ AOG nhanh chóng, an toàn tuyệt đối",
      ],
      imageSlotLabel: "Khung ảnh Vận tải hàng không quốc tế — Sân bay quốc tế & máy bay chở hàng (16:10)",
      imageSrc: "/images/air-freight-international.png",
      imageAlt: "Vận tải hàng không quốc tế VietCargo",
      imageHint: "Gắn ảnh máy bay cất cánh hoặc ga hàng hóa quốc tế tại đây",
      imagePosition: "left",
      showRateButton: true,
    },
  ],
};

const OTHER_SERVICES_MAP: Record<string, ServicePageContent> = {
  "van-tai-duong-sat": RAIL_TRANSPORT_CONTENT,
  "van-tai-duong-bien": SEA_TRANSPORT_CONTENT,
  "van-tai-duong-hang-khong": AIR_TRANSPORT_CONTENT,
  "dich-vu-chung": {
    slug: "dich-vu-chung",
    categoryLabel: "Dịch vụ",
    title: "Hệ sinh thái dịch vụ Logistics VietCargo",
    seoTitle: "Dịch vụ Logistics & Chuyển phát trọn gói | VietCargo",
    seoDescription:
      "Giải pháp vận tải đa phương thức, kho bãi, đóng gói chia chọn, thông quan hải quan và giao hàng điểm cuối toàn quốc.",
    heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ tổng hợp VietCargo (1920 × 420px)",
    introSubtitle:
      "Cung cấp chuỗi giải pháp logistics khép kín từ lấy hàng tận nơi, trung chuyển liên vùng đến giao hàng điểm cuối.",
    introVariant: "split-packages",
    primaryImageLabel: "Khung ảnh chính — Trung tâm khai thác tổng hợp (4:3)",
    secondaryImageLabel: "Khung ảnh phụ — Hệ thống băng chuyền tự động (1:1)",
    packages: ROAD_TRANSPORT_CONTENT.packages,
    blocks: ROAD_TRANSPORT_CONTENT.blocks,
  },
  "hai-quan": {
    slug: "hai-quan",
    categoryLabel: "Dịch vụ",
    title: "Dịch vụ khai báo hải quan",
    seoTitle: "Dịch vụ khai báo hải quan & thông quan xuất nhập khẩu | VietCargo",
    seoDescription:
      "Tư vấn thủ tục hải quan, áp mã HS, kiểm tra chuyên ngành và thông quan nhanh chóng tại cửa khẩu, cảng biển, sân bay.",
    heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ Hải quan (1920 × 420px)",
    heroImageSrc: "/images/customs-hero.jpg",
    heroImageAlt: "Dịch vụ hải quan VietCargo",
    introSubtitle:
      "Hỗ trợ trọn gói thủ tục thông quan xuất nhập khẩu chính ngạch tại cửa khẩu đường bộ, cảng biển và cảng hàng không.",
    introVariant: "split-packages",
    primaryImageLabel: "Khung ảnh chính — Thông quan hàng hóa xuất nhập khẩu (4:3)",
    secondaryImageLabel: "Khung ảnh phụ — Kiểm hóa tại cửa khẩu (1:1)",
    packages: ROAD_TRANSPORT_CONTENT.packages,
    blocks: ROAD_TRANSPORT_CONTENT.blocks,
  },
  "kho-bai": {
    slug: "kho-bai",
    categoryLabel: "Dịch vụ",
    title: "Dịch vụ kho bãi & lưu trữ",
    seoTitle: "Dịch vụ cho thuê kho bãi & quản lý tồn kho | VietCargo",
    seoDescription:
      "Hệ thống kho tiêu chuẩn tại các trung tâm kinh tế lớn, quản lý nhập xuất tồn theo mã vạch thời gian thực.",
    heroImageLabel: "Khung ảnh Hero Banner — Dịch vụ Kho bãi (1920 × 420px)",
    heroImageSrc: "/images/warehouse-hero.png",
    heroImageAlt: "Dịch vụ kho bãi VietCargo",
    introSubtitle:
      "Hệ thống kho phân phối hiện đại tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ đáp ứng lưu trữ ngắn hạn và dài hạn.",
    introVariant: "split-packages",
    primaryImageLabel: "Khung ảnh chính — Hệ thống kệ kho tiêu chuẩn (4:3)",
    secondaryImageLabel: "Khung ảnh phụ — Xe nâng & xuất nhập kho (1:1)",
    packages: ROAD_TRANSPORT_CONTENT.packages,
    blocks: ROAD_TRANSPORT_CONTENT.blocks,
  },
  "dong-goi-chia-chon": {
    slug: "dong-goi-chia-chon",
    categoryLabel: "Dịch vụ",
    title: "Dịch vụ đóng gói & chia chọn",
    seoTitle: "Dịch vụ đóng gói, dán nhãn & chia chọn đơn hàng | VietCargo",
    seoDescription:
      "Gia cố bao bì, đóng kiện gỗ, dán nhãn mã vạch và phân tuyến tự động theo từng điểm giao.",
    heroImageLabel: "Khung ảnh Hero Banner — Đóng gói & Chia chọn (1920 × 420px)",
    heroImageSrc: "/images/packing-hero.jpg",
    heroImageAlt: "Dịch vụ đóng gói và chia chọn hàng hóa VietCargo",
    introSubtitle:
      "Chuẩn hóa quy cách đóng gói theo từng nhóm hàng dễ vỡ, hàng điện tử, hàng cồng kềnh và chia chọn tự động theo tuyến.",
    introVariant: "split-packages",
    primaryImageLabel: "Khung ảnh chính — Dây chuyền chia chọn tự động (4:3)",
    secondaryImageLabel: "Khung ảnh phụ — Đóng gói bảo vệ hàng hóa (1:1)",
    packages: ROAD_TRANSPORT_CONTENT.packages,
    blocks: ROAD_TRANSPORT_CONTENT.blocks,
  },
  "giao-hang-diem-cuoi": {
    slug: "giao-hang-diem-cuoi",
    categoryLabel: "Dịch vụ",
    title: "Dịch vụ giao hàng điểm cuối",
    seoTitle: "Dịch vụ giao hàng chặng cuối & thu hộ COD | VietCargo",
    seoDescription:
      "Đội ngũ bưu tá giao hàng tận tay người nhận trên toàn quốc, hỗ trợ thu hộ COD và đối soát minh bạch.",
    heroImageLabel: "Khung ảnh Hero Banner — Giao hàng điểm cuối (1920 × 420px)",
    heroImageSrc: "/images/last-mile-hero.jpg",
    heroImageAlt: "Dịch vụ giao hàng điểm cuối VietCargo",
    introSubtitle:
      "Mạng lưới bưu tá phủ rộng đến từng xã, phường đảm bảo giao tận tay người nhận đúng hẹn và thu hộ COD chính xác.",
    introVariant: "split-packages",
    primaryImageLabel: "Khung ảnh chính — Bưu tá giao hàng tận tay khách hàng (4:3)",
    secondaryImageLabel: "Khung ảnh phụ — Xác nhận giao nhận điện tử (1:1)",
    packages: ROAD_TRANSPORT_CONTENT.packages,
    blocks: ROAD_TRANSPORT_CONTENT.blocks,
  },
};

export function getServiceBySlug(slug?: string): ServicePageContent {
  if (!slug || slug === "van-tai-duong-bo") {
    return ROAD_TRANSPORT_CONTENT;
  }
  return OTHER_SERVICES_MAP[slug] ?? ROAD_TRANSPORT_CONTENT;
}