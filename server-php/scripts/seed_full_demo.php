<?php

declare(strict_types=1);

require dirname(__DIR__) . '/vendor/autoload.php';

use App\Core\Crypto;
use App\Core\UlidGenerator;

$envFile = dirname(__DIR__) . '/.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
            continue;
        }
        [$k, $v] = explode('=', $line, 2);
        $k = trim($k);
        $v = trim($v, " \t\n\r\0\x0B\"'");
        putenv("$k=$v");
        $_ENV[$k] = $v;
        $_SERVER[$k] = $v;
    }
}

function connectDb(): PDO
{
    $host = $_ENV['DB_HOST'] ?? '127.0.0.1';
    $port = $_ENV['DB_PORT'] ?? '3306';
    $db   = $_ENV['DB_DATABASE'] ?? $_ENV['DB_NAME'] ?? '';
    $user = $_ENV['DB_USERNAME'] ?? $_ENV['DB_USER'] ?? 'root';
    $pass = $_ENV['DB_PASSWORD'] ?? $_ENV['DB_PASS'] ?? '';

    $pdo = new PDO("mysql:host=$host;port=$port;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 30,
    ]);
    $pdo->exec("SET SESSION wait_timeout = 300, interactive_timeout = 300");
    return $pdo;
}

$pdo = connectDb();

function bulkInsert(PDO &$pdo, string $prefix, array $rows, string $suffix = ''): void
{
    if ($rows === []) {
        return;
    }
    foreach (array_chunk($rows, 50) as $chunk) {
        $cols = count($chunk[0]);
        $rowPlaceholder = '(' . implode(', ', array_fill(0, $cols, '?')) . ')';
        $sql = $prefix . ' VALUES ' . implode(', ', array_fill(0, count($chunk), $rowPlaceholder)) . ($suffix !== '' ? ' ' . $suffix : '');
        $params = [];
        foreach ($chunk as $r) {
            foreach ($r as $val) {
                $params[] = $val;
            }
        }
        for ($attempt = 1; $attempt <= 2; $attempt++) {
            try {
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                break;
            } catch (PDOException $e) {
                $msg = $e->getMessage();
                if ($attempt === 1 && (str_contains($msg, '2006') || str_contains($msg, '2013') || str_contains($msg, 'gone away'))) {
                    $pdo = connectDb();
                    continue;
                }
                throw $e;
            }
        }
    }
}

$now = date('Y-m-d H:i:s');
$ago2h = date('Y-m-d H:i:s', strtotime('-2 hours'));
$ago1d = date('Y-m-d H:i:s', strtotime('-1 day'));
$ago2d = date('Y-m-d H:i:s', strtotime('-2 days'));
$in1d = date('Y-m-d H:i:s', strtotime('+1 day'));
$in2d = date('Y-m-d H:i:s', strtotime('+2 days'));

echo "=== 1. CAP NHAT PHAN QUYEN & PHAM VI CHI NHANH ===\n";

$permMap = [];
foreach ($pdo->query("SELECT id, code FROM permissions") as $r) {
    $permMap[$r['code']] = (int) $r['id'];
}

$roleMap = [];
foreach ($pdo->query("SELECT id, code FROM roles") as $r) {
    $roleMap[$r['code']] = (int) $r['id'];
}

$roleGrants = [
    'super_admin' => array_keys($permMap),
    'system_admin' => array_keys($permMap),
    'receptionist' => ['users.read', 'finance.read'],
    'warehouse_staff' => ['shipments.read', 'network.read'],
    'branch_accountant' => ['shipments.read', 'users.read'],
    'hq_accountant' => ['shipments.read', 'users.read', 'compensation.approve'],
    'branch_manager' => ['shipments.read', 'finance.remit'],
    'board_director' => ['shipments.read'],
    'system_dev' => ['shipment.read', 'network.read', 'users.read', 'pricing.read', 'ops.read', 'warehouse.read', 'finance.read', 'compensation.read'],
    'pickup_delivery_driver' => ['ops.read_assigned', 'finance.read_own'],
    'linehaul_driver' => ['ops.read_assigned'],
];

$rpRows = [];
foreach ($roleGrants as $roleCode => $codes) {
    if (!isset($roleMap[$roleCode])) continue;
    $rid = $roleMap[$roleCode];
    foreach ($codes as $pCode) {
        if (isset($permMap[$pCode])) {
            $rpRows[] = [$rid, $permMap[$pCode], $now];
        }
    }
}
bulkInsert($pdo, "INSERT IGNORE INTO role_has_permissions (role_id, permission_id, created_at)", $rpRows);

$extraScopes = [
    [23, 'post_office', 26, null],
    [23, 'post_office', 28, null],
    [24, 'warehouse', 25, 17],
    [24, 'warehouse', 27, 19],
];
$chkScope = $pdo->prepare("SELECT id FROM user_branch_scopes WHERE user_id = ? AND scope_type = ? AND IFNULL(branch_id, 0) = IFNULL(?, 0) AND IFNULL(warehouse_id, 0) = IFNULL(?, 0)");
$scopeRows = [];
foreach ($extraScopes as [$uid, $st, $bid, $wid]) {
    $chkScope->execute([$uid, $st, $bid, $wid]);
    if (!$chkScope->fetch()) {
        $scopeRows[] = [$uid, $st, $bid, $wid, 0, 13, $now, $now];
    }
}
bulkInsert($pdo, "INSERT INTO user_branch_scopes (user_id, scope_type, branch_id, warehouse_id, is_primary, assigned_by, created_at, updated_at)", $scopeRows);

echo "=== 2. CAU HINH HE THONG, DOI TAC 3PL & PHUONG TIEN ===\n";

$settings = [
    ['general', 'company_name', 'Công ty Cổ phần Chuyển phát nhanh Vietstar', 'string', 0, 'Tên doanh nghiệp hiển thị trên phiếu in', 13, $now, $now],
    ['general', 'hotline_support', '1900 6868', 'string', 0, 'Tổng đài hỗ trợ khách hàng toàn quốc', 13, $now, $now],
    ['pricing', 'vat_rate_percent', '8', 'decimal', 0, 'Thuế suất VAT áp dụng cho cước vận chuyển (%)', 13, $now, $now],
    ['pricing', 'cod_fee_percent', '1.2', 'decimal', 0, 'Phí thu hộ COD mặc định (%)', 13, $now, $now],
    ['pricing', 'min_cod_fee_vnd', '5000', 'integer', 0, 'Phí thu hộ COD tối thiểu (VNĐ)', 13, $now, $now],
    ['sla', 'max_delivery_attempts', '3', 'integer', 0, 'Số lần phát tối đa trước khi chuyển hoàn', 13, $now, $now],
    ['sla', 'max_storage_hours', '72', 'integer', 0, 'Thời gian lưu kho tối đa tại bưu cục (giờ)', 13, $now, $now],
    ['finance', 'driver_cod_hold_limit_vnd', '20000000', 'integer', 0, 'Hạn mức tiền COD tối đa tài xế được giữ trong ngày (VNĐ)', 13, $now, $now],
    ['finance', 'auto_lock_remittance_hours', '24', 'integer', 0, 'Thời hạn kế toán trung tâm đối soát phiếu nộp tiền (giờ)', 13, $now, $now],
    ['operations', 'gps_refresh_interval_sec', '30', 'integer', 0, 'Chu kỳ cập nhật tọa độ GPS tài xế (giây)', 13, $now, $now],
    ['operations', 'require_pod_photo_on_delivery', 'true', 'boolean', 0, 'Bắt buộc chụp ảnh bằng chứng giao hàng (POD)', 13, $now, $now],
    ['security', 'session_idle_timeout_min', '120', 'integer', 0, 'Thời gian tự đăng xuất khi không thao tác (phút)', 13, $now, $now],
];
bulkInsert(
    $pdo,
    "INSERT INTO system_settings (setting_group, setting_key, setting_value, value_type, is_secret, description, updated_by, created_at, updated_at)",
    $settings,
    "ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)"
);

$partnerRows = [
    ['SEED-AIR-VNA', 'Vietnam Airlines Cargo Agent', 'airline_agent', 'Trần Quốc Tuấn', '0903112233', 'https://cargo-api.example.vn/v1', 1, 13, 13, $now, $now],
    ['SEED-3PL-GHN', 'Đối tác Giao hàng Chặng cuối Miền Nam', 'lastmile_3pl', 'Lê Minh Phương', '0908445566', 'https://3pl-partner.example.vn/webhook', 1, 13, 13, $now, $now],
    ['SEED-LH-BACNAM', 'Vận tải Đường bộ Bắc Nam Express', 'linehaul_carrier', 'Nguyễn Văn Hùng', '0912778899', 'https://bacnam-fleet.example.vn/api', 1, 13, 13, $now, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO third_party_partners (code, name, partner_type, contact_person, contact_phone, api_endpoint, is_active, created_by, updated_by, created_at, updated_at)", $partnerRows);
$partnerId = (int) ($pdo->query("SELECT id FROM third_party_partners LIMIT 1")->fetchColumn() ?: 2);

$vehicleRows = [
    [26, null, '65B1-456.78', 'motorbike', 80.00, 23, 'available', 13, 13, $now, $now],
    [25, $partnerId, '65C-789.10', 'truck_heavy', 5000.00, 24, 'in_transit', 13, 13, $now, $now],
    [27, $partnerId, '51D-334.56', 'truck_light', 2500.00, 24, 'available', 13, 13, $now, $now],
    [28, null, '59P2-889.12', 'motorbike', 80.00, 23, 'available', 13, 13, $now, $now],
    [4, null, '43C-556.79', 'van', 1200.00, 23, 'available', 13, 13, $now, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO vehicles (branch_id, partner_id, plate_number, vehicle_type, max_payload_kg, default_driver_id, status, created_by, updated_by, created_at, updated_at)", $vehicleRows);
$vehicleId = (int) ($pdo->query("SELECT id FROM vehicles LIMIT 1")->fetchColumn() ?: 2);

echo "=== 3. YEU CAU LAY HANG & 24 VAN DON DA TRANG THAI ===\n";

$pickups = [
    ['SEED-PK-001', 15, 26, 'driver_pickup', 'Lê Ngọc Mai', '0939100001', 6, 310, 3010, '120 Đường 30/4, Phường Tân An, Ninh Kiều, Cần Thơ', 10.0321, 105.7842, 2, 2400, 'Gọi trước 15 phút khi tới cổng', 23, 'assigned'],
    ['SEED-PK-002', 20, 26, 'driver_pickup', 'Công ty TNHH Thời trang An Nhiên', '0939100002', 6, 310, 3010, '45 Nguyễn Trãi, Phường Tân An, Ninh Kiều, Cần Thơ', 10.0355, 105.7860, 5, 6500, 'Nhận hàng tại kho tầng trệt', 23, 'accepted'],
    ['SEED-PK-003', 16, 26, 'driver_pickup', 'Phạm Hoàng Nam', '0939100003', 6, 310, 3010, '88 Mậu Thân, Ninh Kiều, Cần Thơ', 10.0412, 105.7751, 1, 1200, 'Hàng điện tử dễ vỡ', null, 'pending'],
    ['SEED-PK-004', 21, 28, 'driver_pickup', 'Công ty Cổ phần Điện tử Minh Phát', '0909200004', 3, 309, 3009, '210 Cộng Hòa, Phường 4, Tân Bình, TP.HCM', 10.8012, 106.6523, 4, 8000, 'Lấy hàng giờ hành chính', 23, 'picked_up'],
    ['SEED-PK-005', 17, 28, 'counter_dropoff', 'Trần Thị Hương', '0909200005', 3, 309, 3009, '15 Út Tịch, Phường 4, Tân Bình, TP.HCM', 10.7985, 106.6580, 1, 900, 'Khách mang ra quầy bưu cục', null, 'picked_up'],
    ['SEED-PK-006', 22, 26, 'driver_pickup', 'Hộ kinh doanh Đặc sản Miền Tây', '0939100006', 6, 310, 3010, '19 Hai Bà Trưng, Bến Ninh Kiều, Cần Thơ', 10.0338, 105.7885, 3, 4500, 'Khách hẹn lại chiều mai', 23, 'pickup_failed'],
    ['SEED-PK-007', 18, 15, 'driver_pickup', 'Võ Minh Tâm', '0905300007', 2, 201, 2001, '62 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng', 16.0715, 108.2241, 2, 3000, 'Giao điều phối Đà Nẵng', 23, 'assigned'],
    ['SEED-PK-008', 19, 28, 'driver_pickup', 'Nguyễn Thảo Vy', '0909200008', 3, 301, 3001, '72 Lê Thánh Tôn, Bến Nghé, Quận 1, TP.HCM', 10.7782, 106.7019, 1, 1500, 'Khách hủy đơn đổi lịch', null, 'cancelled'],
];

$pkRows = [];
foreach ($pickups as $pk) {
    $assignedBy = $pk[15] ? 15 : null;
    $assignedAt = $pk[15] ? $ago2h : null;
    $pickedUpAt = $pk[16] === 'picked_up' ? $ago2h : null;
    $failReason = $pk[16] === 'pickup_failed' ? 'Cửa hàng đóng cửa nghỉ trưa, đã gọi điện hẹn lại' : null;
    $cancelReason = $pk[16] === 'cancelled' ? 'Khách hàng yêu cầu hủy phiếu lấy hàng' : null;
    $pkRows[] = [
        UlidGenerator::generate(), $pk[0], $pk[1], $pk[2], $pk[3], $pk[4],
        Crypto::encrypt($pk[5]), Crypto::hashPhone($pk[5]), Crypto::maskPhone($pk[5]),
        $pk[6], $pk[7], $pk[8], $pk[9], $pk[10], $pk[11], $pk[12], $pk[13], $pk[14],
        $pk[15], $assignedBy, $assignedAt, $in1d, $pk[16], $pickedUpAt, $failReason, $cancelReason,
        1, 15, $ago1d, $now
    ];
}
bulkInsert($pdo, "INSERT IGNORE INTO pickup_requests (public_id, request_code, customer_id, branch_id, pickup_mode, sender_name, sender_phone_encrypted, sender_phone_hash, sender_phone_masked, province_id, district_id, ward_id, pickup_address, latitude, longitude, estimated_parcel_count, estimated_weight_gram, note, assigned_driver_id, assigned_by, assigned_at, sla_deadline_at, status, picked_up_at, failure_reason, cancel_reason, version, created_by, created_at, updated_at)", $pkRows);

$shipmentsData = [
    ['VS26SEED001', 15, 26, 28, 26, null, 23, 9, 10, 'Lê Ngọc Mai', '0939100001', 6, 310, 3010, '120 Đường 30/4, Ninh Kiều, Cần Thơ', 'Nguyễn Thị Lan', '0908111001', 3, 309, 3009, '55 Hoàng Văn Thụ, Tân Bình, TP.HCM', 1200, 500000, 'ngttn', 32000, 450000, 'pending_pickup', 0, 'Đơn mới chờ tài xế tới lấy'],
    ['VS26SEED002', 20, 26, 28, 26, null, 23, 8, 10, 'Công ty Thời trang An Nhiên', '0939100002', 6, 310, 3010, '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 'Trần Minh Khôi', '0908111002', 3, 301, 3001, '18 Đồng Khởi, Quận 1, TP.HCM', 1800, 1200000, 'ngtts', 48000, 980000, 'picked_up', 1, 'Tài xế PDR đã lấy hàng, chờ nhập kho Bưu cục Ninh Kiều'],
    ['VS26SEED003', 16, 26, 15, 26, null, 23, 9, 11, 'Phạm Hoàng Nam', '0939100003', 6, 310, 3010, '88 Mậu Thân, Ninh Kiều, Cần Thơ', 'Lê Văn Tám', '0905111003', 2, 201, 2001, '90 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', 2500, 3500000, 'nntn', 55000, 0, 'picked_up', 0, 'Chờ quét nhập kho Ninh Kiều'],
    ['VS26SEED004', 20, 26, 28, 25, 17, null, 9, 10, 'Công ty Thời trang An Nhiên', '0939100002', 6, 310, 3010, '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 'Phạm Thu Hà', '0908111004', 3, 309, 3009, '102 Trường Chinh, Tân Bình, TP.HCM', 1500, 800000, 'ngtts', 35000, 750000, 'in_warehouse', 0, 'Đang lưu tại CT-HUB chờ đóng túi đi HCM'],
    ['VS26SEED005', 22, 26, 3, 25, 17, null, 10, 12, 'Đặc sản Miền Tây', '0939100006', 6, 310, 3010, '19 Hai Bà Trưng, Ninh Kiều, Cần Thơ', 'Đỗ Quang Vinh', '0912111005', 1, 101, 1001, '25 Hàng Gai, Hoàn Kiếm, Hà Nội', 4200, 900000, 'ngttn', 68000, 850000, 'in_warehouse', 0, 'Đang lưu tại CT-HUB chờ đóng túi đi Hà Nội'],
    ['VS26SEED006', 17, 28, 26, 26, 18, null, 8, 9, 'Trần Thị Hương', '0909200005', 3, 309, 3009, '15 Út Tịch, Tân Bình, TP.HCM', 'Huỳnh Gia Bảo', '0939111006', 6, 310, 3010, '14 Hòa Bình, Ninh Kiều, Cần Thơ', 800, 200000, 'ngttn', 38000, 0, 'in_warehouse', 1, 'Đã về kho Bưu cục Ninh Kiều, chờ xuất giao'],
    ['VS26SEED007', 21, 28, 26, 26, 18, null, 9, 11, 'Công ty Điện tử Minh Phát', '0909200004', 3, 309, 3009, '210 Cộng Hòa, Tân Bình, TP.HCM', 'Nguyễn Hữu Phước', '0939111007', 6, 310, 3010, '200 Đường 3/2, Ninh Kiều, Cần Thơ', 3100, 4200000, 'ngtts', 52000, 3900000, 'in_warehouse', 0, 'Đã về kho Bưu cục Ninh Kiều, chờ xuất giao'],
    ['VS26SEED008', 20, 26, 28, 25, 17, null, 9, 10, 'Công ty Thời trang An Nhiên', '0939100002', 6, 310, 3010, '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 'Võ Ngọc Hân', '0908111008', 3, 309, 3009, '33 Bàu Cát, Tân Bình, TP.HCM', 1400, 650000, 'ngtts', 32000, 620000, 'bagged', 0, 'Đã đóng túi SEED-BAG-001'],
    ['VS26SEED009', 15, 26, 28, 25, 17, null, 9, 10, 'Lê Ngọc Mai', '0939100001', 6, 310, 3010, '120 Đường 30/4, Ninh Kiều, Cần Thơ', 'Lý Quốc Anh', '0908111009', 3, 301, 3001, '88 Nguyễn Huệ, Quận 1, TP.HCM', 1100, 400000, 'ngttn', 30000, 350000, 'bagged', 0, 'Đã đóng túi SEED-BAG-001'],
    ['VS26SEED010', 22, 26, 3, 25, 17, null, 10, 12, 'Đặc sản Miền Tây', '0939100006', 6, 310, 3010, '19 Hai Bà Trưng, Ninh Kiều, Cần Thơ', 'Bùi Thị Bích', '0912111010', 1, 101, 1001, '12 Tràng Tiền, Hoàn Kiếm, Hà Nội', 5000, 1500000, 'ngttn', 75000, 1400000, 'bagged', 0, 'Đã niêm phong trong túi SEED-BAG-002'],
    ['VS26SEED011', 21, 26, 28, 25, 17, 24, 8, 11, 'Công ty Điện tử Minh Phát', '0939100002', 6, 310, 3010, '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 'Đặng Thanh Sơn', '0908111011', 3, 309, 3009, '12 Hoàng Hoa Thám, Tân Bình, TP.HCM', 2200, 2800000, 'ngtts', 46000, 2500000, 'in_transit', 1, 'Đang trung chuyển trên xe 65C-123.45 Cần Thơ -> HCM'],
    ['VS26SEED012', 20, 26, 28, 25, 17, 24, 9, 10, 'Công ty Thời trang An Nhiên', '0939100002', 6, 310, 3010, '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 'Ngô Thùy Trang', '0908111012', 3, 309, 3009, '77 Phổ Quang, Tân Bình, TP.HCM', 1600, 720000, 'ngtts', 34000, 700000, 'in_transit', 0, 'Đang trung chuyển tuyến Cần Thơ -> HCM'],
    ['VS26SEED013', 18, 15, 28, 4, null, 24, 9, 13, 'Võ Minh Tâm', '0905300007', 2, 201, 2001, '62 Bạch Đằng, Hải Châu, Đà Nẵng', 'Trịnh Công Danh', '0908111013', 3, 301, 3001, '99 Pasteur, Quận 1, TP.HCM', 6500, 3000000, 'nntn', 82000, 0, 'in_transit', 0, 'Đang trung chuyển tuyến Đà Nẵng -> HCM'],
    ['VS26SEED014', 21, 28, 26, 26, 18, 23, 8, 11, 'Công ty Điện tử Minh Phát', '0909200004', 3, 309, 3009, '210 Cộng Hòa, Tân Bình, TP.HCM', 'Trần Hoàng Duy', '0939111014', 6, 310, 3010, '56 Lý Tự Trọng, Ninh Kiều, Cần Thơ', 1900, 1800000, 'ngtts', 42000, 1650000, 'out_for_delivery', 1, 'Tài xế PDR đang đi giao tại Ninh Kiều'],
    ['VS26SEED015', 15, 26, 28, 28, 20, 23, 9, 10, 'Lê Ngọc Mai', '0939100001', 6, 310, 3010, '120 Đường 30/4, Ninh Kiều, Cần Thơ', 'Phan Thị Kim Oanh', '0908111015', 3, 309, 3009, '140 Lê Văn Sỹ, Tân Bình, TP.HCM', 1300, 550000, 'ngttn', 32000, 500000, 'out_for_delivery', 0, 'Tài xế PDR đang đi giao tại Tân Bình'],
    ['VS26SEED016', 18, 28, 15, 15, null, 23, 9, 10, 'Võ Minh Tâm', '0909200004', 3, 301, 3001, '10 Nguyễn Trãi, Quận 1, TP.HCM', 'Lê Quang Hải', '0905111016', 2, 201, 2001, '35 Trần Phú, Hải Châu, Đà Nẵng', 1700, 600000, 'ngttn', 36000, 580000, 'out_for_delivery', 0, 'Tài xế PDR đang đi giao tại Sơn Trà - Đà Nẵng'],
    ['VS26SEED017', 21, 28, 26, 26, null, 23, 9, 11, 'Công ty Điện tử Minh Phát', '0909200004', 3, 309, 3009, '210 Cộng Hòa, Tân Bình, TP.HCM', 'Nguyễn Văn An', '0939111017', 6, 310, 3010, '101 Trần Hưng Đạo, Ninh Kiều, Cần Thơ', 2100, 2200000, 'ngtts', 40000, 1850000, 'delivered', 0, 'Giao thành công - Tài xế PDR đang giữ COD 1.850.000đ'],
    ['VS26SEED018', 20, 28, 26, 26, null, 23, 9, 10, 'Công ty Thời trang An Nhiên', '0909200004', 3, 309, 3009, '45 Nguyễn Trãi, Cần Thơ', 'Lê Thị Bích Ngọc', '0939111018', 6, 310, 3010, '22 Nguyễn Việt Hồng, Ninh Kiều, Cần Thơ', 1400, 950000, 'ngttn', 32000, 920000, 'delivered', 0, 'Giao thành công - Tài xế PDR đang giữ COD 920.000đ'],
    ['VS26SEED019', 15, 26, 28, 28, null, 23, 9, 10, 'Lê Ngọc Mai', '0939100001', 6, 310, 3010, '120 Đường 30/4, Ninh Kiều, Cần Thơ', 'Trương Minh Tuấn', '0908111019', 3, 309, 3009, '89 Nguyễn Thái Bình, Tân Bình, TP.HCM', 1600, 1400000, 'ngttn', 35000, 1250000, 'delivered', 0, 'Giao thành công tại Tân Bình - PDR đang giữ COD'],
    ['VS26SEED020', 22, 26, 15, 15, null, 23, 9, 12, 'Đặc sản Miền Tây', '0939100006', 6, 310, 3010, '19 Hai Bà Trưng, Ninh Kiều, Cần Thơ', 'Hoàng Thị Mai', '0905111020', 2, 201, 2001, '120 Lê Duẩn, Hải Châu, Đà Nẵng', 3200, 1100000, 'ngttn', 48000, 1050000, 'delivered', 0, 'Giao thành công tại Đà Nẵng - PDR đang giữ COD'],
    ['VS26SEED021', 20, 28, 26, 26, null, 23, 9, 10, 'Công ty Thời trang An Nhiên', '0939100002', 3, 309, 3009, '210 Cộng Hòa, Tân Bình, TP.HCM', 'Đoàn Thị Thanh', '0939111021', 6, 310, 3010, '68 Hùng Vương, Ninh Kiều, Cần Thơ', 1500, 1600000, 'ngtts', 38000, 1500000, 'delivered', 0, 'Đã thu COD về chi nhánh & nộp trung tâm'],
    ['VS26SEED022', 21, 26, 28, 28, null, 23, 8, 11, 'Công ty Điện tử Minh Phát', '0909200004', 6, 310, 3010, '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 'Phạm Quốc Cường', '0908111022', 3, 309, 3009, '150 Hoàng Văn Thụ, Tân Bình, TP.HCM', 2800, 5500000, 'ngtts', 62000, 5200000, 'delivered', 1, 'Đã đối soát hóa đơn doanh nghiệp'],
    ['VS26SEED023', 16, 26, 28, 28, 20, 23, 9, 11, 'Phạm Hoàng Nam', '0939100003', 6, 310, 3010, '88 Mậu Thân, Ninh Kiều, Cần Thơ', 'Vũ Đức Thắng', '0908111023', 3, 309, 3009, '44 Ấp Bắc, Tân Bình, TP.HCM', 2400, 3200000, 'ngttn', 45000, 3000000, 'incident', 0, 'Vỡ màn hình trong quá trình vận chuyển - Đã lập biên bản sự cố'],
    ['VS26SEED024', 19, 26, 15, 15, null, 23, 9, 10, 'Nguyễn Thảo Vy', '0909200008', 6, 310, 3010, '72 Lê Thánh Tôn, Quận 1, TP.HCM', 'Đinh Văn Long', '0905111024', 2, 201, 2001, '19 Phan Châu Trinh, Hải Châu, Đà Nẵng', 1900, 1200000, 'ngttn', 40000, 1100000, 'pending_return', 0, 'Giao thất bại 3 lần - Chờ duyệt chuyển hoàn'],
];

$shipRows = [];
foreach ($shipmentsData as $s) {
    $isDelivered = $s[26] === 'delivered';
    $isCounterPaid = $s[23] === 'ngttn' ? 1 : 0;
    $vat = round($s[24] * 0.08, 2);
    $base = $s[24] - $vat;
    $attempts = $isDelivered ? 1 : ($s[26] === 'pending_return' ? 3 : ($s[26] === 'out_for_delivery' ? 1 : 0));
    $pickedAt = $s[26] === 'pending_pickup' ? null : $ago1d;
    $deliveredAt = $isDelivered ? $ago2h : null;

    $shipRows[] = [
        UlidGenerator::generate(), $s[0], 'normal', $s[1],
        $s[2], $s[3], $s[4], $s[5], $s[6],
        $s[7], $s[8],
        $s[9], Crypto::encrypt($s[10]), Crypto::hashPhone($s[10]), Crypto::maskPhone($s[10]),
        $s[11], $s[12], $s[13], $s[14],
        $s[15], Crypto::encrypt($s[16]), Crypto::hashPhone($s[16]), Crypto::maskPhone($s[16]),
        $s[17], $s[18], $s[19], $s[20],
        $isDelivered ? $s[15] : null, 1, $s[21], $s[21], $s[21],
        $s[22], $s[23], $isCounterPaid,
        $base, 0, 0, $vat, $s[24], $s[25],
        $s[27], $attempts, $s[26], $in2d, $pickedAt, $deliveredAt, $s[28],
        1, 14, 14, $ago2d, $now
    ];
}

bulkInsert($pdo, "INSERT IGNORE INTO shipments (
    public_id, tracking_code, shipment_type, customer_id,
    origin_branch_id, destination_branch_id, current_branch_id, current_warehouse_id, assigned_driver_id,
    service_type_id, cargo_category_id,
    sender_name, sender_phone_encrypted, sender_phone_hash, sender_phone_masked,
    sender_province_id, sender_district_id, sender_ward_id, sender_address,
    recipient_name, recipient_phone_encrypted, recipient_phone_hash, recipient_phone_masked,
    recipient_province_id, recipient_district_id, recipient_ward_id, recipient_address,
    actual_recipient_name, parcel_count, total_actual_weight_gram, total_volumetric_weight_gram, chargeable_weight_gram,
    declared_value, payment_method, is_counter_freight_paid,
    base_freight_amount, surcharge_amount, vas_amount, vat_amount, total_freight_amount, cod_amount,
    is_priority, delivery_attempt_count, status, sla_deadline_at, picked_up_at, delivered_at, note,
    version, created_by, updated_by, created_at, updated_at
)", $shipRows);

$shipMap = [];
foreach ($pdo->query("SELECT id, tracking_code, status, origin_branch_id, destination_branch_id, current_warehouse_id, chargeable_weight_gram, total_freight_amount, cod_amount FROM shipments WHERE tracking_code LIKE 'VS26SEED%'") as $r) {
    $shipMap[$r['tracking_code']] = $r;
}

$existingHistSids = [];
foreach ($pdo->query("SELECT DISTINCT shipment_id FROM shipment_status_history WHERE shipment_id IN (SELECT id FROM shipments WHERE tracking_code LIKE 'VS26SEED%')") as $r) {
    $existingHistSids[(int) $r['shipment_id']] = true;
}

$parcelRows = [];
$histRows = [];
foreach ($shipMap as $code => $sh) {
    $sid = (int) $sh['id'];
    $w = (int) $sh['chargeable_weight_gram'];
    $parcelRows[] = [$sid, 1, $code . '-P01', 30.00, 20.00, 15.00, $w, $w, $w, 'Kiện tiêu chuẩn', $ago2d];

    if (!isset($existingHistSids[$sid])) {
        $histRows[] = [$sid, sprintf('%08x-0000-4000-8000-%012x', $sid, 1), null, 'pending_pickup', $sh['origin_branch_id'], null, 14, 'Tiếp nhận tạo vận đơn trên hệ thống', 10.034185, 105.787582, 1, $ago2d, $ago2d];
        if ($sh['status'] !== 'pending_pickup') {
            $histRows[] = [$sid, sprintf('%08x-0000-4000-8000-%012x', $sid, 2), 'pending_pickup', 'picked_up', $sh['origin_branch_id'], null, 23, 'Tài xế lấy hàng thành công từ người gửi', 10.035500, 105.786000, 1, $ago1d, $ago1d];
        }
        if (in_array($sh['status'], ['in_warehouse', 'bagged', 'in_transit', 'out_for_delivery', 'delivered', 'incident', 'pending_return'], true)) {
            $histRows[] = [$sid, sprintf('%08x-0000-4000-8000-%012x', $sid, 3), 'picked_up', 'in_warehouse', $sh['origin_branch_id'], $sh['current_warehouse_id'], 16, 'Đã nhập kho khai thác và phân tuyến', 10.034185, 105.787582, 1, $ago1d, $ago1d];
        }
        if ($sh['status'] === 'delivered') {
            $histRows[] = [$sid, sprintf('%08x-0000-4000-8000-%012x', $sid, 4), 'out_for_delivery', 'delivered', $sh['destination_branch_id'], null, 23, 'Giao hàng thành công cho người nhận', 10.033800, 105.788500, 1, $ago2h, $ago2h];
        }
    }
}
bulkInsert($pdo, "INSERT IGNORE INTO shipment_parcels (shipment_id, parcel_index, parcel_barcode, length_cm, width_cm, height_cm, actual_weight_gram, volumetric_weight_gram, chargeable_weight_gram, description, created_at)", $parcelRows);
bulkInsert($pdo, "INSERT IGNORE INTO shipment_status_history (shipment_id, client_event_uuid, from_status, to_status, branch_id, warehouse_id, actor_id, description, latitude, longitude, is_public_visible, occurred_at, created_at)", $histRows);

echo "=== 4. KHO VAN: TUI NIEM PHONG, PHIEU NHAP/XUAT & KIEM KE ===\n";

$bagRows = [
    [UlidGenerator::generate(), 'SEED-BAG-001', 'SEAL-SEED-8801', 17, 19, 2, 2500, 'open', null, null, null, null, 1, 16, 16, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-BAG-002', 'SEAL-SEED-8802', 17, 21, 1, 5000, 'sealed', 16, $ago2h, null, null, 1, 16, 16, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-BAG-003', 'SEAL-SEED-8803', 19, 18, 1, 3100, 'opened', 16, $ago1d, 16, $ago2h, 1, 16, 16, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO manifest_bags (public_id, bag_code, seal_number, origin_warehouse_id, destination_warehouse_id, shipment_count, total_weight_gram, status, sealed_by, sealed_at, opened_by, opened_at, version, created_by, updated_by, created_at, updated_at)", $bagRows);

$bagMap = [];
foreach ($pdo->query("SELECT id, bag_code FROM manifest_bags WHERE bag_code LIKE 'SEED-BAG-%'") as $r) {
    $bagMap[$r['bag_code']] = (int) $r['id'];
}
$bagItemRows = [];
if (isset($bagMap['SEED-BAG-001'], $shipMap['VS26SEED008'], $shipMap['VS26SEED009'])) {
    $bagItemRows[] = [$bagMap['SEED-BAG-001'], $shipMap['VS26SEED008']['id'], 16, $ago2h];
    $bagItemRows[] = [$bagMap['SEED-BAG-001'], $shipMap['VS26SEED009']['id'], 16, $ago2h];
}
if (isset($bagMap['SEED-BAG-002'], $shipMap['VS26SEED010'])) {
    $bagItemRows[] = [$bagMap['SEED-BAG-002'], $shipMap['VS26SEED010']['id'], 16, $ago2h];
}
bulkInsert($pdo, "INSERT IGNORE INTO manifest_bag_items (bag_id, shipment_id, scanned_in_by, scanned_in_at)", $bagItemRows);

$recRows = [
    [UlidGenerator::generate(), 'SEED-WH-IN-001', 'inbound', 18, null, 23, null, null, null, 2, 0, 4300, 'confirmed', 16, $ago1d, null, 'Nhập kho các kiện lấy mới tại Bưu cục Ninh Kiều', 1, 16, 16, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-WH-LH-001', 'outbound_linehaul', 17, 19, 24, $vehicleId, $partnerId, 'MAWB-VS-20261202', 2, 1, 3800, 'handed_over', 16, $ago2h, $ago2h, 'Xuất trung chuyển tuyến CT-HUB -> HCM-HUB', 1, 16, 16, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-WH-DL-001', 'outbound_delivery', 18, null, 23, null, null, null, 2, 0, 3900, 'draft', null, null, null, 'Bảng kê xuất giao hàng buổi chiều tại Ninh Kiều (nháp)', 1, 16, 16, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-WH-DL-002', 'outbound_delivery', 20, null, 23, null, null, null, 1, 0, 1300, 'handed_over', 16, $ago2h, $ago2h, 'Đã bàn giao tài xế PDR đi phát tại Tân Bình', 1, 16, 16, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO warehouse_receipts (public_id, receipt_code, receipt_type, warehouse_id, target_warehouse_id, driver_id, vehicle_id, partner_id, mawb_number, total_shipments, total_bags, total_weight_gram, status, confirmed_by, confirmed_at, handed_over_at, note, version, created_by, updated_by, created_at, updated_at)", $recRows);

$recMap = [];
foreach ($pdo->query("SELECT id, receipt_code FROM warehouse_receipts WHERE receipt_code LIKE 'SEED-WH-%'") as $r) {
    $recMap[$r['receipt_code']] = (int) $r['id'];
}
$chkRecItem = $pdo->prepare("SELECT id FROM warehouse_receipt_items WHERE receipt_id = ? LIMIT 1");
$recItemRows = [];
if (isset($recMap['SEED-WH-IN-001'])) {
    $chkRecItem->execute([$recMap['SEED-WH-IN-001']]);
    if (!$chkRecItem->fetch()) {
        $recItemRows[] = [$recMap['SEED-WH-IN-001'], $shipMap['VS26SEED002']['id'], null, 'new_pickup', 0, 16, $ago1d];
        $recItemRows[] = [$recMap['SEED-WH-IN-001'], $shipMap['VS26SEED003']['id'], null, 'new_pickup', 0, 16, $ago1d];
    }
}
if (isset($recMap['SEED-WH-DL-001'])) {
    $chkRecItem->execute([$recMap['SEED-WH-DL-001']]);
    if (!$chkRecItem->fetch()) {
        $recItemRows[] = [$recMap['SEED-WH-DL-001'], $shipMap['VS26SEED006']['id'], null, null, 0, 16, $ago2h];
        $recItemRows[] = [$recMap['SEED-WH-DL-001'], $shipMap['VS26SEED007']['id'], null, null, 0, 16, $ago2h];
    }
}
bulkInsert($pdo, "INSERT INTO warehouse_receipt_items (receipt_id, shipment_id, bag_id, inbound_source_type, is_wrong_route, scanned_by, scanned_at)", $recItemRows);

$audRows = [
    ['SEED-AUD-001', 17, 16, 3, 3, 0, 0, 'completed', $ago2h, 'Kiểm kê định kỳ cuối ca tại CT-HUB', $ago1d, $now],
    ['SEED-AUD-002', 18, 16, 2, 1, 1, 0, 'in_progress', null, 'Kiểm kê tồn kho Bưu cục Ninh Kiều', $ago2h, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO warehouse_stock_audits (audit_code, warehouse_id, auditor_id, total_expected_count, total_scanned_count, missing_count, overdue_return_count, status, completed_at, note, created_at, updated_at)", $audRows);

$audMap = [];
foreach ($pdo->query("SELECT id, audit_code FROM warehouse_stock_audits WHERE audit_code LIKE 'SEED-AUD-%'") as $r) {
    $audMap[$r['audit_code']] = (int) $r['id'];
}
$chkAudItem = $pdo->prepare("SELECT id FROM warehouse_stock_audit_items WHERE audit_id = ? LIMIT 1");
$audItemRows = [];
if (isset($audMap['SEED-AUD-001'])) {
    $chkAudItem->execute([$audMap['SEED-AUD-001']]);
    if (!$chkAudItem->fetch()) {
        $audItemRows[] = [$audMap['SEED-AUD-001'], $shipMap['VS26SEED004']['id'], 'in_warehouse', 'matched', 0, $ago2h, 'Đúng vị trí kệ A1'];
        $audItemRows[] = [$audMap['SEED-AUD-001'], $shipMap['VS26SEED005']['id'], 'in_warehouse', 'matched', 0, $ago2h, 'Đúng vị trí kệ A2'];
    }
}
if (isset($audMap['SEED-AUD-002'])) {
    $chkAudItem->execute([$audMap['SEED-AUD-002']]);
    if (!$chkAudItem->fetch()) {
        $audItemRows[] = [$audMap['SEED-AUD-002'], $shipMap['VS26SEED006']['id'], 'in_warehouse', 'matched', 0, $ago2h, 'Kiện có mặt tại quầy'];
        $audItemRows[] = [$audMap['SEED-AUD-002'], $shipMap['VS26SEED007']['id'], 'in_warehouse', 'missing', 0, null, 'Đang rà soát lại khu vực hàng giá trị cao'];
    }
}
bulkInsert($pdo, "INSERT INTO warehouse_stock_audit_items (audit_id, shipment_id, system_status, scan_result, propose_return, scanned_at, note)", $audItemRows);

echo "=== 5. SU CO, DEN BU & PHE DUYET NGOAI LE ===\n";

$incRows = [
    [UlidGenerator::generate(), 'SEED-INC-001', $shipMap['VS26SEED023']['id'], 28, 'damaged', 'high', 'Hộp hàng bị móp góc và nứt màn hình khi bốc xếp tại kho Tân Bình', '[]', 16, 'investigating', 'Đang trích xuất camera kho Tân Bình', 15, null, null, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-INC-002', $shipMap['VS26SEED024']['id'], 15, 'delayed', 'medium', 'Khách hàng phản ánh giao trễ hơn cam kết SLA 12 giờ do mưa lớn', '[]', 23, 'resolved', 'Đã liên hệ xin lỗi khách hàng và sắp xếp phát lại', 15, 19, $ago2h, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-INC-003', $shipMap['VS26SEED005']['id'], 25, 'wet_contaminated', 'low', 'Bao bì ngoài hơi ẩm do thời tiết, đã bọc lại màng PE bảo vệ hàng bên trong', '[]', 16, 'closed', 'Hàng hóa bên trong nguyên vẹn', 15, 19, $ago2h, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-INC-004', $shipMap['VS26SEED011']['id'], 27, 'wrong_delivery', 'critical', 'Phân loại nhầm tuyến bưu cục phát, đã điều chuyển lại đúng tuyến', '[]', 15, 'reported', null, 15, null, null, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO shipment_incidents (public_id, incident_code, shipment_id, branch_id, incident_type, severity, description, evidence_urls, responsible_user_id, status, resolution_note, reported_by, resolved_by, resolved_at, created_at, updated_at)", $incRows);

$incMap = [];
foreach ($pdo->query("SELECT id, incident_code FROM shipment_incidents WHERE incident_code LIKE 'SEED-INC-%'") as $r) {
    $incMap[$r['incident_code']] = (int) $r['id'];
}

$cmpRows = [
    [UlidGenerator::generate(), 'SEED-CMP-001', $shipMap['VS26SEED023']['id'], $incMap['SEED-INC-001'] ?? null, 28, 'bank_transfer', 'shared', 3200000, 2500000, 1500000, 1000000, 16, '[]', 'pending_approval', 14, null, null, null, null, null, null, 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-CMP-002', $shipMap['VS26SEED024']['id'], $incMap['SEED-INC-002'] ?? null, 15, 'invoice_offset', 'company_100', 200000, 200000, 200000, 0, null, '[]', 'approved', 14, 19, $ago2h, null, null, null, null, 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-CMP-003', $shipMap['VS26SEED005']['id'], $incMap['SEED-INC-003'] ?? null, 25, 'cash_voucher', 'company_100', 150000, 150000, 150000, 0, null, '[]', 'paid', 14, 19, $ago1d, null, 18, $ago2h, 'UNC-CMP-20261202-01', 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-CMP-004', $shipMap['VS26SEED011']['id'], $incMap['SEED-INC-004'] ?? null, 27, 'bank_transfer', 'staff_100', 500000, 0, 0, 0, 15, '[]', 'rejected', 14, 19, $ago2h, 'Kiện hàng đã được điều chuyển đúng tuyến, chưa phát sinh thiệt hại thực tế', null, null, null, 1, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO compensations (public_id, compensation_code, shipment_id, incident_id, branch_id, compensation_method, cost_allocation_type, claimed_amount, approved_amount, company_share_amount, staff_share_amount, responsible_user_id, evidence_urls, status, requested_by, approved_by, approved_at, reject_reason, paid_by, paid_at, payment_reference, version, created_at, updated_at)", $cmpRows);

$aprRows = [
    [UlidGenerator::generate(), 'SEED-APR-001', $shipMap['VS26SEED024']['id'], 15, 'approve_return', 'Người nhận từ chối nhận hàng sau 3 lần phát, đề nghị duyệt chuyển hoàn về Cần Thơ', '[]', 'pending', 15, null, null, null, 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-APR-002', $shipMap['VS26SEED014']['id'], 26, 'extra_redelivery', 'Khách đi công tác về muộn, xin phát lại lần thứ 4', '[]', 'approved', 15, 19, $ago2h, 'Đồng ý hỗ trợ phát lại miễn phí 1 lần', 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-APR-003', $shipMap['VS26SEED018']['id'], 26, 'cancel_delivered_shipment', 'Yêu cầu hủy trạng thái đã giao do nhập nhầm mã', '[]', 'rejected', 15, 19, $ago1d, 'Khách hàng đã xác nhận nhận hàng và thanh toán COD', 1, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO shipment_approval_requests (public_id, request_code, shipment_id, branch_id, approval_type, reason, evidence_urls, status, requested_by, reviewed_by, reviewed_at, review_note, version, created_at, updated_at)", $aprRows);

echo "=== 6. TAI CHINH & KE TOAN COD 2 CAP, HOA DON NGTTS ===\n";

$colRows = [
    [UlidGenerator::generate(), 'SEED-COL-001', 26, 23, 17, 1, 1500000, 'locked', $ago1d, 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-COL-002', 28, 23, 17, 1, 5200000, 'locked', $ago1d, 1, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO cash_collections (public_id, collection_code, branch_id, driver_id, accountant_id, shipment_count, total_amount, status, locked_at, version, created_at, updated_at)", $colRows);

$colMap = [];
foreach ($pdo->query("SELECT id, collection_code FROM cash_collections WHERE collection_code LIKE 'SEED-COL-%'") as $r) {
    $colMap[$r['collection_code']] = (int) $r['id'];
}

$invRows = [
    [UlidGenerator::generate(), 'SEED-INV-001', 20, date('Y-m-01'), date('Y-m-t'), 1, 38000, 1500000, 0, 1462000, 'company_pays_customer', 'issued', $in2d, null, null, null, 1, 18, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-INV-002', 21, date('Y-m-01', strtotime('-1 month')), date('Y-m-t', strtotime('-1 month')), 1, 62000, 5200000, 0, 5138000, 'company_pays_customer', 'settled', $ago1d, 18, $ago2h, 'VCB-SETTLE-20261202', 1, 18, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO customer_invoices (public_id, invoice_code, customer_id, billing_period_start, billing_period_end, total_shipments, total_freight_ngtts, total_cod_collected, compensation_offset_amount, net_payable_amount, direction, status, due_date, settled_by, settled_at, payment_reference, version, created_by, created_at, updated_at)", $invRows);

$invMap = [];
foreach ($pdo->query("SELECT id, invoice_code FROM customer_invoices WHERE invoice_code LIKE 'SEED-INV-%'") as $r) {
    $invMap[$r['invoice_code']] = (int) $r['id'];
}

$chkInvItem = $pdo->prepare("SELECT id FROM customer_invoice_items WHERE invoice_id = ? LIMIT 1");
$invItemRows = [];
if (isset($invMap['SEED-INV-001'])) {
    $chkInvItem->execute([$invMap['SEED-INV-001']]);
    if (!$chkInvItem->fetch()) {
        $invItemRows[] = [$invMap['SEED-INV-001'], $shipMap['VS26SEED021']['id'], 38000, 1500000, 1462000, $ago1d];
    }
}
if (isset($invMap['SEED-INV-002'])) {
    $chkInvItem->execute([$invMap['SEED-INV-002']]);
    if (!$chkInvItem->fetch()) {
        $invItemRows[] = [$invMap['SEED-INV-002'], $shipMap['VS26SEED022']['id'], 62000, 5200000, 5138000, $ago1d];
    }
}
bulkInsert($pdo, "INSERT INTO customer_invoice_items (invoice_id, shipment_id, freight_amount, cod_amount, net_amount, created_at)", $invItemRows);

$codSeeds = [
    [$shipMap['VS26SEED017']['id'], 23, 26, null, 'cod_recipient', 1850000, 1850000, 'driver_holding', $ago2h, null, null],
    [$shipMap['VS26SEED018']['id'], 23, 26, null, 'cod_recipient', 920000, 920000, 'driver_holding', $ago2h, null, null],
    [$shipMap['VS26SEED019']['id'], 23, 28, null, 'cod_recipient', 1250000, 1250000, 'driver_holding', $ago2h, null, null],
    [$shipMap['VS26SEED020']['id'], 23, 15, null, 'cod_recipient', 1050000, 1050000, 'driver_holding', $ago2h, null, null],
    [$shipMap['VS26SEED021']['id'], 23, 26, $colMap['SEED-COL-001'] ?? null, 'cod_recipient', 1500000, 1500000, 'collected_by_branch', $ago1d, null, $invMap['SEED-INV-001'] ?? null],
    [$shipMap['VS26SEED022']['id'], 23, 28, $colMap['SEED-COL-002'] ?? null, 'cod_recipient', 5200000, 5200000, 'settled_to_customer', $ago1d, $ago2h, $invMap['SEED-INV-002'] ?? null],
];
$chkCod = $pdo->prepare("SELECT id FROM cod_transactions WHERE shipment_id = ? LIMIT 1");
$codInsertRows = [];
foreach ($codSeeds as $cd) {
    $chkCod->execute([$cd[0]]);
    if (!$chkCod->fetch()) {
        $codInsertRows[] = [UlidGenerator::generate(), $cd[0], $cd[1], $cd[2], $cd[3], $cd[4], $cd[5], $cd[6], $cd[7], $cd[8], $cd[9], $cd[10], 1, $ago1d, $now];
    }
}
bulkInsert($pdo, "INSERT INTO cod_transactions (public_id, shipment_id, driver_id, branch_id, collection_id, transaction_type, expected_amount, collected_amount, status, collected_at, settled_to_customer_at, customer_invoice_id, version, created_at, updated_at)", $codInsertRows);

$remRows = [
    [UlidGenerator::generate(), 'SEED-REM-001', 26, 1, 17, null, 1500000, 'bank_transfer', 'Vietcombank', '0111000889999', 'FT26336889901', 'submitted', $ago2h, null, 1, $ago1d, $now],
    [UlidGenerator::generate(), 'SEED-REM-002', 28, 1, 17, 18, 5200000, 'bank_transfer', 'BIDV', '3101000778888', 'FT26336778802', 'verified', $ago1d, $ago2h, 1, $ago1d, $now],
];
bulkInsert($pdo, "INSERT IGNORE INTO cash_remittances (public_id, remittance_code, from_branch_id, to_branch_id, submitted_by, verified_by, total_amount, transfer_method, bank_name, bank_account_no, bank_reference_no, status, submitted_at, verified_at, version, created_at, updated_at)", $remRows);

$remMap = [];
foreach ($pdo->query("SELECT id, remittance_code FROM cash_remittances WHERE remittance_code LIKE 'SEED-REM-%'") as $r) {
    $remMap[$r['remittance_code']] = (int) $r['id'];
}
$chkRemItem = $pdo->prepare("SELECT id FROM cash_remittance_items WHERE remittance_id = ? LIMIT 1");
$remItemRows = [];
if (isset($remMap['SEED-REM-001'], $colMap['SEED-COL-001'])) {
    $chkRemItem->execute([$remMap['SEED-REM-001']]);
    if (!$chkRemItem->fetch()) {
        $remItemRows[] = [$remMap['SEED-REM-001'], $colMap['SEED-COL-001'], 1500000, $ago2h];
    }
}
if (isset($remMap['SEED-REM-002'], $colMap['SEED-COL-002'])) {
    $chkRemItem->execute([$remMap['SEED-REM-002']]);
    if (!$chkRemItem->fetch()) {
        $remItemRows[] = [$remMap['SEED-REM-002'], $colMap['SEED-COL-002'], 5200000, $ago1d];
    }
}
bulkInsert($pdo, "INSERT INTO cash_remittance_items (remittance_id, collection_id, amount, created_at)", $remItemRows);

echo "=== 7. GIAM SAT GPS TAI XE & NHAT KY HE THONG ===\n";

$hasSeedLogs = (int) $pdo->query("SELECT COUNT(*) FROM system_error_logs WHERE stack_trace = 'Seeded diagnostic trace'")->fetchColumn() > 0;
if (!$hasSeedLogs) {

$gpsRows = [
    [23, 26, 10.0341850, 105.7875820, 28.50, 86, 3, $now, $now],
    [24, 25, 10.2512000, 105.9723000, 54.00, 92, 1, $now, $now],
    [23, 28, 10.8012000, 106.6523000, 22.00, 79, 2, $now, $now],
    [23, 15, 16.0677800, 108.2208300, 31.20, 84, 1, $now, $now],
];
bulkInsert($pdo, "INSERT INTO driver_gps_logs (driver_id, branch_id, latitude, longitude, speed_kmh, battery_percent, active_task_count, recorded_at, created_at)", $gpsRows);

$auditRows = [
    [17, 26, 'CREATE', 'cash_collections', $colMap['SEED-COL-001'] ?? 1, null, '{"collection_code":"SEED-COL-001","total_amount":1500000}', '103.74.120.10', 'Mozilla/5.0 InternalPortal', $now],
    [17, 26, 'APPROVE', 'cash_collections', $colMap['SEED-COL-001'] ?? 1, '{"status":"draft"}', '{"status":"locked"}', '103.74.120.10', 'Mozilla/5.0 InternalPortal', $now],
    [18, 1, 'APPROVE', 'cash_remittances', $remMap['SEED-REM-002'] ?? 1, '{"status":"submitted"}', '{"status":"verified"}', '103.74.120.11', 'Mozilla/5.0 InternalPortal', $now],
    [19, 15, 'APPROVE', 'compensations', $incMap['SEED-INC-002'] ?? 1, '{"status":"pending_approval"}', '{"status":"approved","approved_amount":200000}', '103.74.120.12', 'Mozilla/5.0 InternalPortal', $now],
    [16, 25, 'UPDATE', 'manifest_bags', $bagMap['SEED-BAG-002'] ?? 1, '{"status":"open"}', '{"status":"sealed"}', '103.74.120.13', 'Mozilla/5.0 InternalPortal', $now],
];
bulkInsert($pdo, "INSERT INTO audit_logs (user_id, branch_id, action, table_name, record_id, old_values, new_values, ip_address, user_agent, created_at)", $auditRows);

$errRows = [
    ['warning', 'GPS_SIGNAL_DELAY', 'Độ trễ gói tin GPS vượt 15 giây tại khu vực bến phà', 'Seeded diagnostic trace', '/api/v1/driver/gps-ping', 'POST', 24, '113.161.72.10', 1, 22, $now, $now],
    ['error', '3PL_WEBHOOK_TIMEOUT', 'Hết thời gian chờ đồng bộ trạng thái đối tác Mekong Express (retry thành công)', 'Seeded diagnostic trace', '/api/v1/webhooks/3pl/status', 'POST', 22, '103.74.120.25', 1, 22, $now, $now],
    ['warning', 'COD_LIMIT_NEAR_THRESHOLD', 'Tài xế PDR đạt 85% hạn mức giữ tiền COD trong ngày', 'Seeded diagnostic trace', '/api/v1/finance/cod-collections', 'POST', 17, '103.74.120.10', 0, null, null, $now],
    ['critical', 'PRINTER_SPOOL_RETRY', 'Lỗi kết nối tạm thời dịch vụ in tem nhiệt mã vạch', 'Seeded diagnostic trace', '/api/v1/shipments/print-label', 'POST', 14, '103.74.120.14', 1, 21, $now, $now],
];
bulkInsert($pdo, "INSERT INTO system_error_logs (error_level, error_code, message, stack_trace, request_uri, request_method, user_id, ip_address, is_resolved, resolved_by, resolved_at, created_at)", $errRows);

}

echo "\n=== THONG KE DU LIEU SAU KHI SEED ===\n";
$summaryTables = [
    'roles', 'permissions', 'role_has_permissions', 'users', 'user_branch_scopes',
    'branches', 'warehouses', 'third_party_partners', 'vehicles', 'system_settings',
    'pickup_requests', 'shipments', 'shipment_parcels', 'shipment_status_history',
    'manifest_bags', 'manifest_bag_items', 'warehouse_receipts', 'warehouse_receipt_items',
    'warehouse_stock_audits', 'warehouse_stock_audit_items',
    'shipment_incidents', 'compensations', 'shipment_approval_requests',
    'cod_transactions', 'cash_collections', 'cash_remittances', 'customer_invoices',
    'driver_gps_logs', 'audit_logs', 'system_error_logs',
];
foreach ($summaryTables as $tbl) {
    $cnt = $pdo->query("SELECT COUNT(*) FROM `$tbl`")->fetchColumn();
    printf("%-30s : %d rows\n", $tbl, $cnt);
}
echo "\nHOAN TAT SEED DU LIEU MAU THANH CONG!\n";


