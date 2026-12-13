// ---------------------------------------------------------------------------
// Types & Mock Data (tam thoi luu trong code truoc khi tich hop CMS)
// ---------------------------------------------------------------------------

export interface ArticleSection {
  heading?: string;
  paragraphs: string[];
}

export interface ArticleItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  date: string;
  readTime: string;
  author: string;
  imageSrc: string;
  imageAlt: string;
  summary: string;
  sections: ArticleSection[];
  tags: string[];
  featured?: boolean;
}

export const ARTICLES: ArticleItem[] = [
  {
    id: "news-1",
    slug: "mo-rong-truc-van-tai-lien-vung",
    featured: true,
    category: "Hợp tác & Hạ tầng",
    imageSrc: "/images/articles/article-1-hub.jpg",
    imageAlt: "Trung tâm khai thác và kho vận hiện đại VietCargo",
    title: "VietCargo mở rộng trục vận tải liên vùng và trung tâm khai thác tự động",
    date: "08 - 12 - 2026",
    readTime: "4 phút đọc",
    author: "Ban biên tập VietCargo",
    summary:
      "Nâng cấp năng lực trung chuyển tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ giúp rút ngắn thời gian toàn trình đơn hàng liên tỉnh.",
    sections: [
      {
        paragraphs: [
          "Trong quý IV/2026, VietCargo chính thức đưa vào vận hành các phân khu khai thác nâng cấp tại bốn đầu mối trọng điểm gồm Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ nhằm đáp ứng lưu lượng hàng hóa tăng cao dịp cuối năm.",
          "Hệ thống trung tâm khai thác mới được tích hợp quy trình quét mã vạch tự động theo từng kiện hàng, giảm thời gian phân tuyến tại kho xuống dưới 30 phút và hạn chế tối đa nhầm lẫn trong khâu chia chọn.",
        ],
      },
      {
        heading: "Tối ưu kết nối trục Bắc – Trung – Nam",
        paragraphs: [
          "Các chuyến xe tuyến trục được tăng tần suất xuất bến cố định mỗi ngày, kết nối trực tiếp giữa kho tổng miền Bắc, miền Trung, TP. Hồ Chí Minh và khu vực Đồng bằng sông Cửu Long.",
          "Khách hàng cá nhân và doanh nghiệp có thể theo dõi từng mốc nhập kho, xuất tuyến và giao hàng trực tiếp trên cổng tra cứu vận đơn theo thời gian thực.",
        ],
      },
      {
        heading: "Hướng tới tiêu chuẩn vận hành đồng bộ",
        paragraphs: [
          "Cùng với việc mở rộng hạ tầng kho bãi, VietCargo tiếp tục chuẩn hóa quy cách đóng gói, dán nhãn mã vạch và đào tạo đội ngũ điều phối để đảm bảo tỷ lệ giao đúng hẹn ổn định trên toàn mạng lưới.",
        ],
      },
    ],
    tags: ["Hạ tầng", "Trung chuyển", "VietCargo"],
  },
  {
    id: "news-2",
    slug: "toi-uu-bieu-cuoc-tmdt",
    category: "Doanh nghiệp",
    imageSrc: "/images/articles/article-2-pricing.jpg",
    imageAlt: "Nhân viên vận hành xử lý đơn hàng thương mại điện tử cạnh thùng carton",
    title: "VietCargo tối ưu biểu cước chuyển phát thương mại điện tử toàn quốc",
    date: "02 - 12 - 2026",
    readTime: "3 phút đọc",
    author: "Ban biên tập VietCargo",
    summary:
      "Áp dụng công thức tính trọng lượng quy đổi minh bạch và hỗ trợ ước tính cước tức thì trước khi tạo yêu cầu gửi hàng.",
    sections: [
      {
        paragraphs: [
          "Chi phí vận chuyển là yếu tố then chốt quyết định biên lợi nhuận của các shop online và doanh nghiệp thương mại điện tử. VietCargo vừa cập nhật khung biểu cước linh hoạt theo nấc khối lượng và vùng giao nhận.",
          "Người gửi có thể sử dụng công cụ Ước tính cước ngay trên cổng khách hàng để kiểm tra chi tiết cước chính, phụ phí, dịch vụ cộng thêm và VAT trước khi xác nhận đơn.",
        ],
      },
      {
        heading: "Minh bạch từ khâu báo giá đến đối soát COD",
        paragraphs: [
          "Mọi thông số về trọng lượng thực tế, trọng lượng quy đổi theo kích thước thùng và phụ phí hàng cồng kềnh đều được hiển thị rõ ràng trong bảng tính cước và lịch sử vận đơn.",
          "Doanh nghiệp có sản lượng ổn định hàng tháng có thể đăng ký tài khoản khách hàng để được áp dụng chính sách chiết khấu riêng và lịch đối soát COD định kỳ.",
        ],
      },
    ],
    tags: ["Biểu cước", "Thương mại điện tử", "COD"],
  },
  {
    id: "news-3",
    slug: "dong-bo-hanh-trinh-giao-nhan",
    category: "Công nghệ",
    imageSrc: "/images/articles/article-3-tracking.jpg",
    imageAlt: "Tài xế giao nhận đối chiếu thông tin vận đơn trước khi phát hàng",
    title: "Đồng bộ hành trình giao nhận theo thời gian thực giữa tài xế và khách hàng",
    date: "25 - 11 - 2026",
    readTime: "4 phút đọc",
    author: "Đội ngũ Sản phẩm VietCargo",
    summary:
      "Mọi thao tác lấy hàng, trung chuyển và giao thành công đều được cập nhật tức thì lên hệ thống tra cứu công khai.",
    sections: [
      {
        paragraphs: [
          "Ứng dụng VietCargo Driver kết nối trực tiếp với hệ thống quản lý vận đơn trung tâm, giúp người gửi và người nhận nắm bắt chính xác thời điểm bưu tá đến lấy và phát hàng.",
          "Thay vì chờ tổng hợp dữ liệu cuối ngày, mỗi lần tài xế quét mã tại điểm lấy hàng, kho trung chuyển hay điểm phát đều tạo ra bản ghi trạng thái ngay lập tức.",
        ],
      },
      {
        heading: "Giảm cuộc gọi hỏi trạng thái đơn hàng",
        paragraphs: [
          "Nhờ mốc thời gian và địa điểm cập nhật rõ ràng trên trang Tra cứu vận đơn, bộ phận chăm sóc khách hàng của nhà bán hàng có thể chủ động gửi mã vận đơn để người mua tự theo dõi.",
        ],
      },
    ],
    tags: ["Công nghệ", "Tra cứu vận đơn", "Driver App"],
  },
  {
    id: "news-4",
    slug: "van-tai-duong-bo-tuyen-co-dinh",
    category: "Vận tải",
    imageSrc: "/images/articles/article-4-road.jpg",
    imageAlt: "Xe tải vận chuyển hàng hóa trên tuyến cao tốc liên tỉnh",
    title: "Vận tải đường bộ: Giải pháp kết nối hàng hóa linh hoạt theo tuyến cố định",
    date: "18 - 11 - 2026",
    readTime: "3 phút đọc",
    author: "Ban biên tập VietCargo",
    summary:
      "Đội xe tải trọng đa dạng từ xe van nội đô đến xe container đường dài đáp ứng nhu cầu gửi hàng lẻ lẫn hàng nguyên chuyến.",
    sections: [
      {
        paragraphs: [
          "Các tuyến xe xuất bến cố định mỗi ngày giúp ổn định lịch trình giao nhận giữa các khu công nghiệp, đô thị lớn và mạng lưới bưu cục tuyến huyện.",
          "Tùy theo khối lượng và độ gấp của lô hàng, doanh nghiệp có thể chọn hình thức gửi kiện lẻ, gửi lô ghép chuyến (LTL) hoặc thuê nguyên xe (FTL) để tối ưu ngân sách vận hành.",
        ],
      },
      {
        heading: "Chủ động điều phối và kiểm soát an toàn",
        paragraphs: [
          "Từng phương tiện được lên lịch kiểm tra kỹ thuật định kỳ, niêm phong kẹp chì rõ ràng đối với hàng nguyên chuyến và có biên bản bàn giao đầy đủ ở cả hai đầu kho.",
        ],
      },
    ],
    tags: ["Đường bộ", "FTL", "LTL"],
  },
  {
    id: "news-5",
    slug: "mo-rong-diem-gui-va-lay-hang-tan-noi",
    category: "Dịch vụ",
    imageSrc: "/images/articles/article-5-pickup.jpg",
    imageAlt: "Nhân viên giao nhận cầm các kiện hàng sẵn sàng gửi đi",
    title: "Mở rộng điểm gửi hàng tại quầy và dịch vụ lấy hàng tận nơi theo khung giờ",
    date: "10 - 11 - 2026",
    readTime: "3 phút đọc",
    author: "Ban biên tập VietCargo",
    summary:
      "Khách hàng dễ dàng tìm bưu cục gần nhất trên bản đồ hoặc đặt lịch tài xế đến lấy hàng trực tiếp từ sổ địa chỉ đã lưu.",
    sections: [
      {
        paragraphs: [
          "Tính năng Tìm bưu cục cho phép lọc theo tỉnh/thành phố, quận/huyện và trạng thái nhận hàng tại quầy để người gửi chủ động sắp xếp thời gian di chuyển.",
          "Với khách hàng bận rộn hoặc có nhiều kiện hàng mỗi ngày, chức năng đặt lịch lấy hàng tận nơi giúp rút ngắn thao tác nhập địa chỉ nhờ dữ liệu đồng bộ từ sổ địa chỉ cá nhân.",
        ],
      },
      {
        heading: "Linh hoạt cho cả khách lẻ lẫn cửa hàng nhỏ",
        paragraphs: [
          "Khung giờ lấy hàng được chia rõ theo buổi sáng và buổi chiều để tài xế sắp xếp tuyến hợp lý, giảm thời gian chờ đợi cho người gửi.",
        ],
      },
    ],
    tags: ["Bưu cục", "Lấy hàng tận nơi", "Sổ địa chỉ"],
  },
  {
    id: "news-6",
    slug: "kinh-nghiem-khai-bao-hai-quan-dien-tu",
    category: "Hải quan & XNK",
    imageSrc: "/images/articles/article-6-customs.jpg",
    imageAlt: "Cảng biển container và cần cẩu bốc dỡ hàng xuất nhập khẩu",
    title: "Kinh nghiệm chuẩn bị chứng từ và khai báo hải quan điện tử nhanh chóng",
    date: "03 - 11 - 2026",
    readTime: "5 phút đọc",
    author: "Bộ phận Hải quan VietCargo",
    summary:
      "Tổng hợp các bước rà soát hóa đơn thương mại, mã HS và giấy chứng nhận xuất xứ giúp lô hàng thông quan thuận lợi.",
    sections: [
      {
        paragraphs: [
          "Trước khi mở tờ khai hải quan điện tử, việc đối chiếu chính xác thông tin giữa hợp đồng, hóa đơn thương mại (Invoice), phiếu đóng gói (Packing List) và vận đơn (Bill of Lading) giúp hạn chế tối đa tình trạng phải sửa đổi tờ khai.",
        ],
      },
      {
        heading: "Xác định đúng mã HS và biểu thuế suất",
        paragraphs: [
          "Mã số hàng hóa (HS code) quyết định trực tiếp mức thuế xuất nhập khẩu cũng như yêu cầu kiểm tra chuyên ngành hoặc giấy phép đi kèm.",
          "Doanh nghiệp nên chuẩn bị sẵn tài liệu kỹ thuật, thành phần sản phẩm và hình ảnh thực tế để bộ phận khai báo phân loại chính xác ngay từ đầu.",
        ],
      },
      {
        heading: "Chủ động chuẩn bị hồ sơ C/O",
        paragraphs: [
          "Đối với các thị trường có hiệp định thương mại tự do, giấy chứng nhận xuất xứ (C/O) hợp lệ giúp doanh nghiệp tiết kiệm đáng kể chi phí thuế nhập khẩu và nâng cao tính cạnh tranh cho lô hàng.",
        ],
      },
    ],
    tags: ["Hải quan", "Mã HS", "Xuất nhập khẩu"],
  },
];

export const ARTICLE_CATEGORIES: string[] = [
  "Tất cả",
  ...Array.from(new Set(ARTICLES.map((item) => item.category))),
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function getArticleBySlug(slug: string): ArticleItem | undefined {
  return ARTICLES.find((item) => item.slug === slug);
}

export function getRelatedArticles(
  currentSlug: string,
  limit = 3,
): ArticleItem[] {
  const current = getArticleBySlug(currentSlug);
  const others = ARTICLES.filter((item) => item.slug !== currentSlug);
  if (!current) {
    return others.slice(0, limit);
  }
  const sameCategory = others.filter(
    (item) => item.category === current.category,
  );
  const differentCategory = others.filter(
    (item) => item.category !== current.category,
  );
  return [...sameCategory, ...differentCategory].slice(0, limit);
}