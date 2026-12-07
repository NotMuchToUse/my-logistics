<?php

declare(strict_types=1);

use App\Core\Crypto;
use App\Core\Database;
use App\Core\UlidGenerator;
use Dotenv\Dotenv;

$projectRoot = dirname(__DIR__);
require $projectRoot . '/vendor/autoload.php';
Dotenv::createImmutable($projectRoot)->safeLoad();

const TESTALL_EMAIL = 'test.all@vietstar.vn';
const TESTALL_PASSWORD = 'Vietstar@2026';

/**
 * Insert a fixture row or update the row found by its stable business key.
 *
 * @param array<string, mixed> $identity
 * @param array<string, mixed> $values
 */
function persistFixture(PDO $pdo, string $table, array $identity, array $values): int
{
    foreach ([$table, ...array_keys($identity), ...array_keys($values)] as $identifier) {
        if (!preg_match('/^[a-zA-Z_][a-zA-Z0-9_]*$/', $identifier)) {
            throw new RuntimeException('Invalid fixture SQL identifier.');
        }
    }

    $where = [];
    $parameters = [];
    foreach ($identity as $column => $value) {
        $placeholder = ':identity_' . $column;
        $where[] = "`{$column}` <=> {$placeholder}";
        $parameters[$placeholder] = $value;
    }

    $lookup = $pdo->prepare("SELECT id FROM `{$table}` WHERE " . implode(' AND ', $where) . ' LIMIT 1');
    $lookup->execute($parameters);
    $existingId = $lookup->fetchColumn();

    if ($existingId !== false) {
        $updates = array_diff_key($values, $identity, ['public_id' => true, 'created_at' => true]);
        if ($updates !== []) {
            $sets = [];
            $updateParameters = [':fixture_id' => (int) $existingId];
            foreach ($updates as $column => $value) {
                $placeholder = ':update_' . $column;
                $sets[] = "`{$column}` = {$placeholder}";
                $updateParameters[$placeholder] = $value;
            }
            $update = $pdo->prepare("UPDATE `{$table}` SET " . implode(', ', $sets) . ' WHERE id = :fixture_id');
            $update->execute($updateParameters);
        }

        return (int) $existingId;
    }

    $columns = array_keys($values);
    $placeholders = array_map(static fn (string $column): string => ':insert_' . $column, $columns);
    $insertParameters = [];
    foreach ($values as $column => $value) {
        $insertParameters[':insert_' . $column] = $value;
    }
    $insert = $pdo->prepare(
        "INSERT INTO `{$table}` (`" . implode('`, `', $columns) . '`) VALUES (' .
        implode(', ', $placeholders) . ')',
    );
    $insert->execute($insertParameters);

    return (int) $pdo->lastInsertId();
}

/**
 * @param array<string, mixed> $identity
 * @return array<string, mixed>|null
 */
function findFixture(PDO $pdo, string $table, array $identity): ?array
{
    $where = [];
    $parameters = [];
    foreach ($identity as $column => $value) {
        $where[] = "`{$column}` <=> :{$column}";
        $parameters[":{$column}"] = $value;
    }
    $statement = $pdo->prepare("SELECT * FROM `{$table}` WHERE " . implode(' AND ', $where) . ' LIMIT 1');
    $statement->execute($parameters);
    $row = $statement->fetch(PDO::FETCH_ASSOC);

    return $row === false ? null : $row;
}

function requireId(PDO $pdo, string $table, string $column, string|int $value): int
{
    $statement = $pdo->prepare("SELECT id FROM `{$table}` WHERE `{$column}` = :value LIMIT 1");
    $statement->execute([':value' => $value]);
    $id = $statement->fetchColumn();
    if ($id === false) {
        throw new RuntimeException("Required {$table}.{$column} fixture was not found.");
    }

    return (int) $id;
}

function encodedJson(mixed $value): string
{
    return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function eventUuid(string $trackingCode, int $sequence): string
{
    $hex = substr(hash('sha256', $trackingCode . ':' . $sequence), 0, 32);

    return substr($hex, 0, 8) . '-' . substr($hex, 8, 4) . '-' . substr($hex, 12, 4) . '-' .
        substr($hex, 16, 4) . '-' . substr($hex, 20, 12);
}

try {
    $environment = strtolower(trim((string) ($_ENV['APP_ENV'] ?? '')));
    $databaseName = trim((string) ($_ENV['DB_DATABASE'] ?? ''));
    if (!in_array($environment, ['local', 'development', 'dev', 'testing'], true)) {
        throw new RuntimeException('Refusing to seed: APP_ENV must be local, development, dev, or testing.');
    }
    if ($databaseName === '' || preg_match('/(^|[_-])prod(uction)?([_-]|$)/i', $databaseName) === 1) {
        throw new RuntimeException('Refusing to seed an empty or production-named database.');
    }

    $pdo = Database::getConnection();
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
    $pdo->beginTransaction();

    $staffPhone = '0907000000';
    $testAllId = persistFixture($pdo, 'users', ['email' => TESTALL_EMAIL], [
        'public_id' => UlidGenerator::generate(),
        'employee_code' => 'TESTALL',
        'full_name' => 'Nguyễn Quốc Khang (Full Test)',
        'email' => TESTALL_EMAIL,
        'phone_encrypted' => Crypto::encrypt($staffPhone),
        'phone_hash' => Crypto::hashPhone($staffPhone),
        'phone_masked' => Crypto::maskPhone($staffPhone),
        'password_hash' => password_hash(
            TESTALL_PASSWORD,
            defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT,
        ),
        'user_type' => 'staff',
        'must_change_password' => 0,
        'is_active' => 1,
        'updated_by' => null,
        'deleted_at' => null,
    ]);

    $roleIds = [];
    foreach ($pdo->query('SELECT id, code FROM roles') as $role) {
        $roleIds[(string) $role['code']] = (int) $role['id'];
    }
    if ($roleIds === []) {
        throw new RuntimeException('No roles exist in the database; run the auth role seed first.');
    }
    $assignRole = $pdo->prepare(
        'INSERT IGNORE INTO user_has_roles (user_id, role_id, assigned_by) VALUES (:user_id, :role_id, :assigned_by)',
    );
    foreach ($roleIds as $roleId) {
        $assignRole->execute([
            ':user_id' => $testAllId,
            ':role_id' => $roleId,
            ':assigned_by' => $testAllId,
        ]);
    }
    foreach (['system_admin', 'super_admin'] as $privilegedRole) {
        if (isset($roleIds[$privilegedRole])) {
            $grantPermissions = $pdo->prepare(
                'INSERT IGNORE INTO role_has_permissions (role_id, permission_id)
                 SELECT :role_id, id FROM permissions',
            );
            $grantPermissions->execute([':role_id' => $roleIds[$privilegedRole]]);
        }
    }

    $pdrId = requireId($pdo, 'users', 'employee_code', 'PDR');
    $ldrId = requireId($pdo, 'users', 'employee_code', 'LDR');
    $accountantId = requireId($pdo, 'users', 'employee_code', 'BAC');
    $hqAccountantId = requireId($pdo, 'users', 'employee_code', 'HAC');
    $coordinatorId = requireId($pdo, 'users', 'employee_code', 'CDN');
    $warehouseStaffId = requireId($pdo, 'users', 'employee_code', 'WHS');

    $findProvince = static function (string $code, string $name, string $region) use ($pdo): int {
        return persistFixture($pdo, 'provinces', ['code' => $code], [
            'code' => $code,
            'name' => $name,
            'region' => $region,
            'is_active' => 1,
        ]);
    };
    $provinceIds = [
        'HN' => $findProvince('TEST-HN', 'Hà Nội', 'north'),
        'DN' => $findProvince('TEST-DN', 'Đà Nẵng', 'central'),
        'HCM' => $findProvince('TEST-HCM', 'Thành phố Hồ Chí Minh', 'south'),
        'CT' => $findProvince('DEMO26-CT', 'Cần Thơ', 'south'),
    ];

    $findDistrict = static function (
        string $code,
        int $provinceId,
        string $name,
        bool $remote = false,
    ) use ($pdo): int {
        return persistFixture($pdo, 'districts', ['code' => $code], [
            'province_id' => $provinceId,
            'code' => $code,
            'name' => $name,
            'is_remote_area' => $remote ? 1 : 0,
            'is_active' => 1,
        ]);
    };
    $districtIds = [
        'HN' => $findDistrict('TEST-HN-01', $provinceIds['HN'], 'Hoàn Kiếm'),
        'DN' => $findDistrict('TEST-DN-01', $provinceIds['DN'], 'Hải Châu'),
        'HCM' => $findDistrict('TEST-HCM-01', $provinceIds['HCM'], 'Quận 1'),
        'TB' => $findDistrict('DEMO26-HCM-TB', $provinceIds['HCM'], 'Tân Bình'),
        'CT' => $findDistrict('DEMO26-CT-NK', $provinceIds['CT'], 'Ninh Kiều'),
        'REMOTE' => $findDistrict('DEMO26-HCM-CD', $provinceIds['HCM'], 'Côn Đảo', true),
    ];
    $findWard = static function (string $code, int $districtId, string $name) use ($pdo): int {
        return persistFixture($pdo, 'wards', ['code' => $code], [
            'district_id' => $districtId,
            'code' => $code,
            'name' => $name,
            'is_active' => 1,
        ]);
    };
    $wardIds = [
        'HN' => $findWard('TEST-HN-W01', $districtIds['HN'], 'Hàng Trống'),
        'DN' => $findWard('TEST-DN-W01', $districtIds['DN'], 'Thạch Thang'),
        'HCM' => $findWard('TEST-HCM-W01', $districtIds['HCM'], 'Bến Nghé'),
        'TB' => $findWard('DEMO26-HCM-TB-W01', $districtIds['TB'], 'Phường 4'),
        'CT' => $findWard('DEMO26-CT-TA', $districtIds['CT'], 'Tân An'),
        'REMOTE' => $findWard('DEMO26-HCM-CD-W01', $districtIds['REMOTE'], 'An Hải'),
    ];

    $branchDefinitions = [
        'CT-HUB' => [
            'parent' => null, 'parent_code' => 'TEST-HQ', 'name' => 'Trung tâm khai thác Cần Thơ',
            'type' => 'regional_hub', 'location' => 'CT', 'address' => '2 Hòa Bình, phường Tân An, Ninh Kiều, Cần Thơ',
            'lat' => 10.0298, 'lng' => 105.7687, 'phone' => '02923810001',
        ],
        'CT-NK' => [
            'parent' => 'CT-HUB', 'name' => 'Bưu cục Ninh Kiều',
            'type' => 'post_office', 'location' => 'CT', 'address' => '11 Nguyễn Trãi, phường Tân An, Ninh Kiều, Cần Thơ',
            'lat' => 10.0342, 'lng' => 105.7814, 'phone' => '02923810002',
        ],
        'HCM-HUB' => [
            'parent' => null, 'parent_code' => 'TEST-HQ', 'name' => 'Trung tâm khai thác TP. Hồ Chí Minh',
            'type' => 'regional_hub', 'location' => 'HCM', 'address' => '1 Nguyễn Văn Linh, phường Tân Thuận, TP. Hồ Chí Minh',
            'lat' => 10.7294, 'lng' => 106.7198, 'phone' => '02838100001',
        ],
        'HCM-TB' => [
            'parent' => 'HCM-HUB', 'name' => 'Bưu cục Tân Bình',
            'type' => 'post_office', 'location' => 'TB', 'address' => '55 Trường Sơn, phường 4, Tân Bình, TP. Hồ Chí Minh',
            'lat' => 10.8014, 'lng' => 106.6628, 'phone' => '02838100002',
        ],
        'HN-HUB' => [
            'parent' => null, 'parent_code' => 'TEST-REGION-NORTH', 'name' => 'Trung tâm khai thác Hà Nội',
            'type' => 'regional_hub', 'location' => 'HN', 'address' => '12 Lê Thánh Tông, Hoàn Kiếm, Hà Nội',
            'lat' => 21.0245, 'lng' => 105.8580, 'phone' => '02438100001',
        ],
        'DN-HC' => [
            'parent' => null, 'parent_code' => 'TEST-BRANCH-DN', 'name' => 'Bưu cục Hải Châu',
            'type' => 'post_office', 'location' => 'DN', 'address' => '20 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng',
            'lat' => 16.0678, 'lng' => 108.2208, 'phone' => '02363810001',
        ],
    ];
    $branches = [];
    foreach ($branchDefinitions as $code => $definition) {
        $location = $definition['location'];
        $parentId = isset($definition['parent'])
            ? $branches[$definition['parent']]
            : requireId($pdo, 'branches', 'code', (string) $definition['parent_code']);
        $branches[$code] = persistFixture($pdo, 'branches', ['code' => $code], [
            'public_id' => UlidGenerator::generate(),
            'parent_branch_id' => $parentId,
            'code' => $code,
            'name' => $definition['name'],
            'branch_type' => $definition['type'],
            'province_id' => $provinceIds[$location === 'TB' ? 'HCM' : $location],
            'district_id' => $districtIds[$location],
            'ward_id' => $wardIds[$location],
            'address_line' => $definition['address'],
            'latitude' => $definition['lat'],
            'longitude' => $definition['lng'],
            'hotline_phone' => $definition['phone'],
            'operating_hours' => '07:00-20:00',
            'accepts_counter_dropoff' => $definition['type'] === 'post_office' ? 1 : 0,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
    }
    $branches['TEST-HQ'] = requireId($pdo, 'branches', 'code', 'TEST-HQ');

    foreach ([
        ['CT-NK', 'VCTNK'],
        ['HCM-TB', 'VHCTB'],
        ['HN-HUB', 'VHNH'],
        ['DN-HC', 'VDNHC'],
    ] as [$branchCode, $prefix]) {
        persistFixture($pdo, 'tracking_number_ranges', [
            'branch_id' => $branches[$branchCode],
        ], [
            'branch_id' => $branches[$branchCode],
            'prefix' => $prefix,
            'range_start' => 50000,
            'range_end' => 59999,
            'current_number' => 50015,
            'status' => 'active',
            'created_by' => $testAllId,
        ]);
    }

    $warehouseDefinitions = [
        'CT-HUB-WH' => ['CT-HUB', 'Trung tâm khai thác Cần Thơ', 'hub_sorting', '2 Hòa Bình, Ninh Kiều, Cần Thơ', 10.0298, 105.7687],
        'CT-NK-WH' => ['CT-NK', 'Kho Bưu cục Ninh Kiều', 'post_office_storage', '11 Nguyễn Trãi, Ninh Kiều, Cần Thơ', 10.0342, 105.7814],
        'HCM-HUB-WH' => ['HCM-HUB', 'Trung tâm khai thác TP. Hồ Chí Minh', 'hub_sorting', '1 Nguyễn Văn Linh, TP. Hồ Chí Minh', 10.7294, 106.7198],
        'HCM-TB-WH' => ['HCM-TB', 'Kho Bưu cục Tân Bình', 'post_office_storage', '55 Trường Sơn, Tân Bình, TP. Hồ Chí Minh', 10.8014, 106.6628],
        'HN-HUB-WH' => ['HN-HUB', 'Trung tâm khai thác Hà Nội', 'hub_sorting', '12 Lê Thánh Tông, Hoàn Kiếm, Hà Nội', 21.0245, 105.8580],
        'DN-HC-WH' => ['DN-HC', 'Kho Bưu cục Hải Châu', 'post_office_storage', '20 Bạch Đằng, Hải Châu, Đà Nẵng', 16.0678, 108.2208],
    ];
    $warehouses = [];
    foreach ($warehouseDefinitions as $code => [$branchCode, $name, $type, $address, $latitude, $longitude]) {
        $warehouses[$code] = persistFixture($pdo, 'warehouses', ['code' => $code], [
            'public_id' => UlidGenerator::generate(),
            'branch_id' => $branches[$branchCode],
            'code' => $code,
            'name' => $name,
            'warehouse_type' => $type,
            'address_line' => $address,
            'latitude' => $latitude,
            'longitude' => $longitude,
            'max_capacity_parcels' => 15000,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
    }

    $scopeRows = $pdo->prepare(
        'UPDATE user_branch_scopes SET is_primary = 0, updated_at = NOW() WHERE user_id = :user_id',
    );
    $scopeRows->execute([':user_id' => $testAllId]);
    $scopeUpsert = static function (
        string $scopeType,
        ?int $branchId,
        ?int $warehouseId,
        bool $isPrimary = false,
    ) use ($pdo, $testAllId): void {
        persistFixture($pdo, 'user_branch_scopes', [
            'user_id' => $testAllId,
            'scope_type' => $scopeType,
            'branch_id' => $branchId,
            'warehouse_id' => $warehouseId,
        ], [
            'user_id' => $testAllId,
            'scope_type' => $scopeType,
            'branch_id' => $branchId,
            'warehouse_id' => $warehouseId,
            'is_primary' => $isPrimary ? 1 : 0,
            'assigned_by' => $testAllId,
        ]);
    };
    $scopeUpsert('hq_all', null, null);
    $allBranches = $pdo->query(
        'SELECT id, code, branch_type FROM branches WHERE is_active = 1 AND deleted_at IS NULL',
    )->fetchAll(PDO::FETCH_ASSOC);
    foreach ($allBranches as $branch) {
        if ((string) $branch['branch_type'] === 'hq') {
            continue;
        }
        $scopeType = match ((string) $branch['branch_type']) {
            'regional_hub' => 'region_center',
            'branch' => 'branch',
            'post_office' => 'post_office',
            default => null,
        };
        if ($scopeType !== null) {
            $scopeUpsert(
                $scopeType,
                (int) $branch['id'],
                null,
                (string) $branch['code'] === 'CT-HUB',
            );
        }
    }
    $allWarehouses = $pdo->query(
        'SELECT id, branch_id FROM warehouses WHERE is_active = 1 AND deleted_at IS NULL',
    )->fetchAll(PDO::FETCH_ASSOC);
    foreach ($allWarehouses as $warehouse) {
        $scopeUpsert('warehouse', (int) $warehouse['branch_id'], (int) $warehouse['id']);
    }

    $services = [
        'EXPRESS' => ['Hỏa tốc', 'Phát hàng ưu tiên trong ngày hoặc ngày kế tiếp.', 1, 1],
        'STANDARD' => ['Chuyển phát nhanh', 'Dịch vụ chuyển phát nhanh liên tỉnh.', 1, 3],
        'ECONOMY' => ['Tiết kiệm', 'Dịch vụ chuyển phát tiết kiệm.', 2, 5],
        'BULKY' => ['Hàng cồng kềnh', 'Vận chuyển hàng kích thước hoặc khối lượng lớn.', 2, 6],
    ];
    $serviceIds = [];
    foreach ($services as $code => [$name, $description, $minimumDays, $maximumDays]) {
        $serviceIds[$code] = persistFixture($pdo, 'service_types', ['code' => $code], [
            'code' => $code,
            'name' => $name,
            'description' => $description,
            'estimated_days_min' => $minimumDays,
            'estimated_days_max' => $maximumDays,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
    }

    $categories = [
        'DOCS' => ['Tài liệu doanh nghiệp', 'Hồ sơ, chứng từ và tài liệu văn phòng.', 0],
        'APPAREL' => ['Thời trang', 'Quần áo, phụ kiện thời trang đã đóng gói.', 0],
        'ELECTRONICS' => ['Linh kiện điện tử', 'Linh kiện điện tử cần đóng gói chống sốc.', 1],
        'FOOD' => ['Đặc sản và thực phẩm khô', 'Đặc sản đóng gói, không thuộc hàng tươi sống.', 0],
        'BULKY' => ['Hàng cồng kềnh', 'Hàng hóa có kích thước lớn.', 1],
    ];
    $categoryIds = [];
    foreach ($categories as $code => [$name, $description, $specialHandling]) {
        $categoryIds[$code] = persistFixture($pdo, 'cargo_categories', ['code' => $code], [
            'code' => $code,
            'name' => $name,
            'description' => $description,
            'requires_special_handling' => $specialHandling,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
    }

    $vasDefinitions = [
        'INSURANCE' => ['Bảo hiểm hàng hóa', 'percentage', 0.5, 5000, 500000],
        'FRAGILE' => ['Xử lý hàng dễ vỡ', 'fixed', 8000, 8000, 8000],
        'SIGNATURE' => ['Ký nhận người nhận', 'fixed', 5000, 5000, 5000],
    ];
    $vasIds = [];
    foreach ($vasDefinitions as $code => [$name, $feeType, $feeValue, $minimumFee, $maximumFee]) {
        $vasIds[$code] = persistFixture($pdo, 'value_added_services', ['code' => $code], [
            'code' => $code,
            'name' => $name,
            'fee_type' => $feeType,
            'fee_value' => $feeValue,
            'min_fee' => $minimumFee,
            'max_fee' => $maximumFee,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
    }
    $surchargeDefinitions = [
        'COD_COLLECTION' => ['Thu hộ COD', 'fixed', 5000, 0],
        'REMOTE_AREA' => ['Phụ phí vùng xa', 'fixed', 15000, 1],
        'OVERSIZE' => ['Phụ phí hàng cồng kềnh', 'fixed', 25000, 0],
    ];
    $surchargeIds = [];
    foreach ($surchargeDefinitions as $code => [$name, $feeType, $feeValue, $autoApplied]) {
        $surchargeIds[$code] = persistFixture($pdo, 'surcharges', ['code' => $code], [
            'code' => $code,
            'name' => $name,
            'fee_type' => $feeType,
            'fee_value' => $feeValue,
            'is_auto_applied' => $autoApplied,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
    }

    $zoneRates = [
        'intra_province' => [20000, 30000, 16000, 40000],
        'intra_region' => [28000, 38000, 24000, 50000],
        'inter_region_near' => [38000, 48000, 34000, 65000],
        'inter_region_far' => [48000, 58000, 44000, 80000],
    ];
    $serviceCodes = array_keys($services);
    foreach ($serviceIds as $serviceCode => $serviceId) {
        $serviceIndex = array_search($serviceCode, $serviceCodes, true);
        foreach ($zoneRates as $zone => $prices) {
            persistFixture($pdo, 'pricing_tariffs', [
                'service_type_id' => $serviceId,
                'zone_type' => $zone,
                'min_weight_gram' => 0,
                'effective_from' => '2026-01-01',
            ], [
                'service_type_id' => $serviceId,
                'zone_type' => $zone,
                'min_weight_gram' => 0,
                'max_weight_gram' => 500000,
                'base_price' => $prices[(int) $serviceIndex],
                'step_weight_gram' => 500,
                'step_price' => 2500 + ((int) $serviceIndex * 1000),
                'effective_from' => '2026-01-01',
                'effective_to' => null,
                'is_active' => 1,
                'created_by' => $testAllId,
                'updated_by' => $testAllId,
            ]);
            persistFixture($pdo, 'sla_deadlines', [
                'service_type_id' => $serviceId,
                'zone_type' => $zone,
            ], [
                'service_type_id' => $serviceId,
                'zone_type' => $zone,
                'pickup_sla_minutes' => 120,
                'delivery_sla_hours' => $zone === 'intra_province' ? 24 : ($zone === 'inter_region_far' ? 96 : 48),
                'max_storage_hours' => 24,
                'max_delivery_attempts' => 3,
                'is_active' => 1,
                'created_by' => $testAllId,
                'updated_by' => $testAllId,
            ]);
        }
        persistFixture($pdo, 'weight_conversion_rules', [
            'service_type_id' => $serviceId,
            'effective_from' => '2026-01-01',
        ], [
            'service_type_id' => $serviceId,
            'divisor' => 6000,
            'min_chargeable_gram' => 500,
            'effective_from' => '2026-01-01',
            'effective_to' => null,
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
        ]);
    }

    $partnerId = persistFixture($pdo, 'third_party_partners', ['code' => 'DEMO26-LH'], [
        'code' => 'DEMO26-LH',
        'name' => 'Vận tải liên tỉnh Mekong Express',
        'partner_type' => 'linehaul_carrier',
        'contact_person' => 'Trần Minh Phúc',
        'contact_phone' => '0908123456',
        'api_endpoint' => null,
        'is_active' => 1,
        'created_by' => $testAllId,
        'updated_by' => $testAllId,
        'deleted_at' => null,
    ]);
    $vehicleId = persistFixture($pdo, 'vehicles', ['plate_number' => '65C-123.45'], [
        'branch_id' => $branches['CT-HUB'],
        'partner_id' => $partnerId,
        'plate_number' => '65C-123.45',
        'vehicle_type' => 'truck_light',
        'max_payload_kg' => 3500,
        'default_driver_id' => $ldrId,
        'status' => 'available',
        'created_by' => $testAllId,
        'updated_by' => $testAllId,
        'deleted_at' => null,
    ]);

    $routingPairs = [
        ['CT-NK-WH', 'HCM-TB', 'CT-HUB-WH', 'truck', 9],
        ['CT-HUB-WH', 'HCM-TB', 'HCM-HUB-WH', 'truck', 8],
        ['HCM-HUB-WH', 'HCM-TB', 'HCM-TB-WH', 'truck', 2],
        ['CT-NK-WH', 'HN-HUB', 'CT-HUB-WH', 'truck', 32],
        ['CT-HUB-WH', 'HN-HUB', 'HN-HUB-WH', 'air_cargo', 18],
        ['CT-NK-WH', 'DN-HC', 'CT-HUB-WH', 'truck', 20],
        ['CT-HUB-WH', 'DN-HC', 'DN-HC-WH', 'truck', 18],
        ['HCM-TB-WH', 'CT-NK', 'HCM-HUB-WH', 'truck', 10],
        ['HCM-HUB-WH', 'CT-NK', 'CT-HUB-WH', 'truck', 9],
        ['HCM-TB-WH', 'HN-HUB', 'HCM-HUB-WH', 'truck', 30],
        ['HCM-HUB-WH', 'HN-HUB', 'HN-HUB-WH', 'air_cargo', 17],
        ['HN-HUB-WH', 'DN-HC', 'HN-HUB-WH', 'truck', 16],
    ];
    foreach ($routingPairs as [$originCode, $destinationCode, $nextCode, $mode, $hours]) {
        persistFixture($pdo, 'branch_routing_rules', [
            'origin_warehouse_id' => $warehouses[$originCode],
            'destination_branch_id' => $branches[$destinationCode],
            'next_hop_warehouse_id' => $warehouses[$nextCode],
        ], [
            'origin_warehouse_id' => $warehouses[$originCode],
            'destination_branch_id' => $branches[$destinationCode],
            'next_hop_warehouse_id' => $warehouses[$nextCode],
            'transport_mode' => $mode,
            'estimated_transit_hours' => $hours,
            'is_active' => 1,
        ]);
    }

    $customerDefinitions = [
        ['DEMO-CUST-01', 'individual', null, 'Lê Ngọc Mai', null, 'Cần Thơ', 1000000],
        ['DEMO-CUST-02', 'individual', null, 'Phạm Hoàng Nam', null, 'HCM', 1000000],
        ['DEMO-CUST-03', 'individual', null, 'Trần Thị Hương', null, 'HN', 1000000],
        ['DEMO-CUST-04', 'individual', null, 'Võ Minh Tâm', null, 'DN', 1000000],
        ['DEMO-CUST-05', 'individual', null, 'Nguyễn Thảo Vy', null, 'Cần Thơ', 1000000],
        ['DEMO-CUST-06', 'corporate_postpaid', 'Công ty TNHH Thời trang An Nhiên', 'Đặng Quốc Bảo', '0318899001', 'HCM', 50000000],
        ['DEMO-CUST-07', 'corporate_postpaid', 'Công ty Cổ phần Điện tử Minh Phát', 'Ngô Khánh Linh', '0318899002', 'HN', 80000000],
        ['DEMO-CUST-08', 'corporate_postpaid', 'Hộ kinh doanh Đặc sản Miền Tây', 'Bùi Thanh Trúc', '1801789001', 'Cần Thơ', 30000000],
    ];
    $customerIds = [];
    $customerUsers = [];
    $customerAddressDetails = [];
    $customerUserPasswordHash = password_hash(TESTALL_PASSWORD, PASSWORD_BCRYPT);
    foreach ($customerDefinitions as $index => [$customerCode, $customerType, $companyName, $fullName, $taxCode, $home, $creditLimit]) {
        $customerPhone = sprintf('093800%04d', $index + 1);
        $customerEmail = sprintf('demo.customer%02d@vietstar.vn', $index + 1);
        $customerRole = $customerType === 'individual' ? 'customer_individual' : 'customer_corporate';
        $customerUserId = persistFixture($pdo, 'users', ['email' => $customerEmail], [
            'public_id' => UlidGenerator::generate(),
            'employee_code' => null,
            'full_name' => $fullName,
            'email' => $customerEmail,
            'phone_encrypted' => Crypto::encrypt($customerPhone),
            'phone_hash' => Crypto::hashPhone($customerPhone),
            'phone_masked' => Crypto::maskPhone($customerPhone),
            'password_hash' => $customerUserPasswordHash,
            'user_type' => 'customer',
            'must_change_password' => 0,
            'is_active' => 1,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);
        $customerUsers[$customerCode] = $customerUserId;
        if (isset($roleIds[$customerRole])) {
            $assignRole->execute([
                ':user_id' => $customerUserId,
                ':role_id' => $roleIds[$customerRole],
                ':assigned_by' => $testAllId,
            ]);
        }
        $customerPhoneEncrypted = Crypto::encrypt($customerPhone);
        $customerIds[$customerCode] = persistFixture($pdo, 'customers', ['customer_code' => $customerCode], [
            'public_id' => UlidGenerator::generate(),
            'user_id' => $customerUserId,
            'customer_code' => $customerCode,
            'customer_type' => $customerType,
            'company_name' => $companyName,
            'tax_code' => $taxCode,
            'full_name' => $fullName,
            'phone_encrypted' => $customerPhoneEncrypted,
            'phone_hash' => Crypto::hashPhone($customerPhone),
            'phone_masked' => Crypto::maskPhone($customerPhone),
            'email' => $customerEmail,
            'bank_name' => $customerType === 'corporate_postpaid' ? 'Ngân hàng TMCP Ngoại thương Việt Nam' : null,
            'bank_account_no_encrypted' => $customerType === 'corporate_postpaid' ? Crypto::encrypt('0123456789' . ($index + 1)) : null,
            'bank_account_holder' => $customerType === 'corporate_postpaid' ? mb_strtoupper($fullName) : null,
            'credit_limit' => $creditLimit,
            'billing_cycle' => $customerType === 'corporate_postpaid' ? 'monthly' : 'immediate',
            'is_active' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'deleted_at' => null,
        ]);

        foreach (['privacy_policy', 'personal_data_processing', 'terms_of_service'] as $consentType) {
            persistFixture($pdo, 'user_consents', [
                'user_id' => $customerUserId,
                'consent_type' => $consentType,
                'policy_version' => 'ND13-2026.1',
            ], [
                'user_id' => $customerUserId,
                'consent_type' => $consentType,
                'policy_version' => 'ND13-2026.1',
                'is_granted' => 1,
                'ip_address' => '127.0.0.1',
                'user_agent' => 'Integrated fixture seed',
                'revoked_at' => null,
            ]);
        }

        $homeKey = match ($home) {
            'Cần Thơ' => 'CT',
            default => $home,
        };
        $homeAddresses = [
            'CT' => [
                ['Nhà riêng', '02 Nguyễn Trãi, phường Tân An, Ninh Kiều, Cần Thơ', 'CT', 10.0342, 105.7814],
                ['Văn phòng', '15 Hòa Bình, phường Tân An, Ninh Kiều, Cần Thơ', 'CT', 10.0304, 105.7682],
            ],
            'HCM' => [
                ['Văn phòng', '55 Trường Sơn, phường 4, Tân Bình, TP. Hồ Chí Minh', 'TB', 10.8014, 106.6628],
                ['Kho hàng', '120 Nguyễn Văn Trỗi, phường 8, Phú Nhuận, TP. Hồ Chí Minh', 'HCM', 10.7972, 106.6778],
            ],
            'HN' => [
                ['Nhà riêng', '18 Hàng Trống, Hoàn Kiếm, Hà Nội', 'HN', 21.0284, 105.8508],
                ['Văn phòng', '25 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội', 'HN', 21.0247, 105.8492],
            ],
            'DN' => [
                ['Nhà riêng', '20 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng', 'DN', 16.0678, 108.2208],
                ['Văn phòng', '88 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', 'DN', 16.0611, 108.2191],
            ],
        ];
        foreach ($homeAddresses[$homeKey] as $addressIndex => [$label, $addressLine, $location, $latitude, $longitude]) {
            $districtKey = $location === 'TB' ? 'TB' : $location;
            $wardKey = $location === 'TB' ? 'TB' : $location;
            persistFixture($pdo, 'customer_addresses', [
                'customer_id' => $customerIds[$customerCode],
                'label' => $label,
                'address_line' => $addressLine,
            ], [
                'public_id' => UlidGenerator::generate(),
                'customer_id' => $customerIds[$customerCode],
                'address_type' => $addressIndex === 0 ? 'both' : 'sender',
                'label' => $label,
                'contact_name' => $fullName,
                'phone_encrypted' => Crypto::encrypt($customerPhone),
                'phone_hash' => Crypto::hashPhone($customerPhone),
                'phone_masked' => Crypto::maskPhone($customerPhone),
                'province_id' => $provinceIds[$location === 'TB' ? 'HCM' : $location],
                'district_id' => $districtIds[$districtKey],
                'ward_id' => $wardIds[$wardKey],
                'address_line' => $addressLine,
                'latitude' => $latitude,
                'longitude' => $longitude,
                'is_default' => $addressIndex === 0 ? 1 : 0,
                'deleted_at' => null,
            ]);
        }
        $primaryAddressLocation = $homeAddresses[$homeKey][0][2];
        $primaryLocationKey = $primaryAddressLocation === 'TB' ? 'HCM' : $primaryAddressLocation;
        $customerAddressDetails[$customerCode] = [
            'name' => $fullName,
            'phone' => $customerPhone,
            'province_id' => $provinceIds[$primaryLocationKey],
            'district_id' => $districtIds[$primaryAddressLocation],
            'ward_id' => $wardIds[$primaryAddressLocation],
            'address' => $homeAddresses[$homeKey][0][1],
            'location' => $homeKey,
        ];
    }

    $pickupDefinitions = [
        ['pending', 'driver_pickup', 'CT-NK', 'DEMO-CUST-01', null],
        ['pending', 'counter_dropoff', 'CT-NK', 'DEMO-CUST-05', null],
        ['assigned', 'driver_pickup', 'HCM-TB', 'DEMO-CUST-06', $pdrId],
        ['assigned', 'driver_pickup', 'CT-NK', 'DEMO-CUST-08', $testAllId],
        ['accepted', 'driver_pickup', 'HCM-TB', 'DEMO-CUST-02', $pdrId],
        ['picked_up', 'driver_pickup', 'CT-NK', 'DEMO-CUST-01', $testAllId],
        ['picked_up', 'counter_dropoff', 'DN-HC', 'DEMO-CUST-04', null],
        ['picked_up', 'driver_pickup', 'HCM-TB', 'DEMO-CUST-07', $pdrId],
        ['cancelled', 'driver_pickup', 'CT-NK', 'DEMO-CUST-03', null],
    ];
    $pickupIds = [];
    foreach ($pickupDefinitions as $index => [$status, $mode, $branchCode, $customerCode, $driverId]) {
        $customer = $customerAddressDetails[$customerCode];
        $createdAt = date('Y-m-d H:i:s', strtotime('2026-12-02 08:00:00 +' . ($index * 7) . ' minutes'));
        $requestCode = sprintf('DEMO26-PU-%03d', $index + 1);
        $pickupIds[$index] = persistFixture($pdo, 'pickup_requests', ['request_code' => $requestCode], [
            'public_id' => UlidGenerator::generate(),
            'request_code' => $requestCode,
            'customer_id' => $customerIds[$customerCode],
            'branch_id' => $branches[$branchCode],
            'pickup_mode' => $mode,
            'sender_name' => $customer['name'],
            'sender_phone_encrypted' => Crypto::encrypt($customer['phone']),
            'sender_phone_hash' => Crypto::hashPhone($customer['phone']),
            'sender_phone_masked' => Crypto::maskPhone($customer['phone']),
            'province_id' => $customer['province_id'],
            'district_id' => $customer['district_id'],
            'ward_id' => $customer['ward_id'],
            'pickup_address' => $customer['address'],
            'latitude' => $customer['location'] === 'CT' ? 10.0342 : ($customer['location'] === 'TB' ? 10.8014 : null),
            'longitude' => $customer['location'] === 'CT' ? 105.7814 : ($customer['location'] === 'TB' ? 106.6628 : null),
            'estimated_parcel_count' => 1 + ($index % 3),
            'estimated_weight_gram' => 700 + ($index * 250),
            'note' => 'Yêu cầu lấy hàng mẫu ' . $requestCode,
            'assigned_driver_id' => $driverId,
            'assigned_by' => $driverId === null ? null : $coordinatorId,
            'assigned_at' => $driverId === null ? null : date('Y-m-d H:i:s', strtotime($createdAt . ' +10 minutes')),
            'sla_deadline_at' => date('Y-m-d H:i:s', strtotime($createdAt . ' +2 days')),
            'status' => $status,
            'picked_up_at' => $status === 'picked_up' ? date('Y-m-d H:i:s', strtotime($createdAt . ' +35 minutes')) : null,
            'failure_reason' => null,
            'cancel_reason' => $status === 'cancelled' ? 'Khách hàng chủ động đổi lịch lấy hàng.' : null,
            'version' => 1,
            'created_by' => $testAllId,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
    }

    $shipmentStatuses = [];
    for ($index = 0; $index < 30; $index++) {
        $shipmentStatuses[] = match (true) {
            $index <= 3 => 'pending_pickup',
            $index <= 7 => 'in_warehouse',
            $index <= 9 => 'bagged',
            $index <= 11 => 'in_transit',
            $index <= 15 => 'in_warehouse',
            $index <= 20 => 'out_for_delivery',
            $index <= 25 => 'delivered',
            $index === 26 => 'delivery_failed',
            $index === 27 => 'pending_return',
            $index === 28 => 'returning',
            default => 'returned',
        };
    }
    $shipmentRows = [];
    $recipientNames = [
        'Nguyễn Minh Châu', 'Trần Gia Hân', 'Phạm Quốc Huy', 'Lê Thu Hà', 'Võ Đức Anh',
        'Đặng Ngọc Lan', 'Bùi Thành Đạt', 'Ngô Thị Mai', 'Hồ Minh Quân', 'Đỗ Thanh Tâm',
        'Dương Khánh Linh', 'Phan Hoàng Long', 'Trịnh Mỹ Duyên', 'Lý Anh Khoa', 'Mai Phương Thảo',
        'Cao Quốc Bảo', 'Đinh Thị Ngọc', 'Tạ Minh Tuấn', 'Vũ Quỳnh Như', 'Lâm Thanh Phong',
        'Đoàn Bảo Trân', 'Nguyễn Thế Anh', 'Phạm Hồng Nhung', 'Trần Quốc Việt', 'Lê Bảo Ngọc',
        'Võ Thanh Tùng', 'Đặng Kim Chi', 'Bùi Văn Phúc', 'Ngô Gia Bảo', 'Hồ Thị Thuỳ',
    ];
    $codAmounts = [
        0, 185000, 420000, 1250000, 3800000, 0, 850000, 0, 250000, 690000,
        0, 1750000, 0, 300000, 0, 950000, 0, 1100000, 0, 260000,
        0, 185000, 0, 420000, 3800000, 1250000, 0, 0, 0, 0,
    ];
    $ngttsIndices = [8, 14, 24, 25, 29];
    foreach ($shipmentStatuses as $index => $status) {
        $originCode = $index < 15 ? 'CT-NK' : 'HCM-TB';
        $destinationCode = match (true) {
            $index >= 21 && $index <= 25 => 'CT-NK',
            $index % 4 === 0 => 'HN-HUB',
            $index % 4 === 1 => 'DN-HC',
            $index % 4 === 2 => 'HCM-TB',
            default => 'CT-NK',
        };
        $originWarehouseCode = $originCode === 'CT-NK' ? 'CT-NK-WH' : 'HCM-TB-WH';
        $destinationWarehouseCode = match ($destinationCode) {
            'CT-NK' => 'CT-NK-WH',
            'HCM-TB' => 'HCM-TB-WH',
            'HN-HUB' => 'HN-HUB-WH',
            default => 'DN-HC-WH',
        };
        $customerCode = match ($index) {
            24, 29 => 'DEMO-CUST-06',
            25 => 'DEMO-CUST-07',
            default => array_keys($customerIds)[$index % count($customerIds)],
        };
        if (in_array($index, $ngttsIndices, true)) {
            $customerCode = $index === 25 ? 'DEMO-CUST-07' : 'DEMO-CUST-06';
        }
        $customer = $customerAddressDetails[$customerCode];
        $recipientLocation = $index === 17 ? 'REMOTE' : match ($destinationCode) {
            'CT-NK' => 'CT',
            'HCM-TB' => 'TB',
            'HN-HUB' => 'HN',
            default => 'DN',
        };
        $recipientProvinceId = $recipientLocation === 'REMOTE'
            ? $provinceIds['HCM']
            : $provinceIds[$recipientLocation === 'TB' ? 'HCM' : $recipientLocation];
        $recipientDistrictId = $districtIds[$recipientLocation];
        $recipientWardId = $wardIds[$recipientLocation];
        $recipientAddress = $recipientLocation === 'REMOTE'
            ? '18 đường Tôn Đức Thắng, An Hải, Côn Đảo, TP. Hồ Chí Minh'
            : match ($recipientLocation) {
                'CT' => '15 Hòa Bình, phường Tân An, Ninh Kiều, Cần Thơ',
                'TB' => '55 Trường Sơn, phường 4, Tân Bình, TP. Hồ Chí Minh',
                'HN' => '18 Hàng Trống, Hoàn Kiếm, Hà Nội',
                default => '20 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng',
            };
        $serviceCode = $serviceCodes[$index % count($serviceCodes)];
        $categoryCode = array_keys($categories)[$index % count($categories)];
        $parcelCount = 1 + ($index % 3);
        $actualWeight = 420 + ($index * 117);
        $volumetricWeight = 0;
        $parcelItems = [];
        for ($parcelIndex = 1; $parcelIndex <= $parcelCount; $parcelIndex++) {
            $length = 18 + (($index + $parcelIndex) % 4) * 7;
            $width = 14 + (($index + 2 * $parcelIndex) % 4) * 6;
            $height = 8 + (($index + 3 * $parcelIndex) % 4) * 5;
            $parcelActual = (int) round($actualWeight / $parcelCount) + (($parcelIndex - 1) * 30);
            $parcelVolumetric = (int) ceil(($length * $width * $height * 1000) / 6000);
            $parcelChargeable = max(500, $parcelActual, $parcelVolumetric);
            $parcelItems[] = [
                'parcel_index' => $parcelIndex,
                'parcel_barcode' => sprintf('VS26%08d-P%02d', $index + 1, $parcelIndex),
                'length_cm' => $length,
                'width_cm' => $width,
                'height_cm' => $height,
                'actual_weight_gram' => $parcelActual,
                'volumetric_weight_gram' => $parcelVolumetric,
                'chargeable_weight_gram' => $parcelChargeable,
                'description' => match ($categoryCode) {
                    'DOCS' => 'Hồ sơ chứng từ doanh nghiệp',
                    'APPAREL' => 'Sản phẩm thời trang đóng gói',
                    'ELECTRONICS' => 'Linh kiện điện tử chống sốc',
                    'FOOD' => 'Đặc sản miền Tây đóng gói',
                    default => 'Hàng hóa cồng kềnh',
                },
            ];
            $volumetricWeight += $parcelVolumetric;
        }
        $chargeableWeight = max($actualWeight, $volumetricWeight, $parcelCount * 500);
        $zoneType = $customer['province_id'] === $recipientProvinceId
            ? 'intra_province'
            : (($customer['location'] === 'CT' && $recipientLocation === 'TB') ||
                ($customer['location'] === 'TB' && $recipientLocation === 'CT')
                ? 'inter_region_near'
                : (in_array($customer['location'], ['CT', 'TB'], true) &&
                    in_array($recipientLocation, ['CT', 'TB'], true)
                    ? 'intra_region'
                    : 'inter_region_far'));
        $tariffStatement = $pdo->prepare(
            'SELECT base_price, step_weight_gram, step_price FROM pricing_tariffs
             WHERE service_type_id = :service_type_id AND zone_type = :zone_type AND is_active = 1
               AND effective_from <= :today_from AND (effective_to IS NULL OR effective_to >= :today_to)
             ORDER BY effective_from DESC, id DESC LIMIT 1',
        );
        $tariffStatement->execute([
            ':service_type_id' => $serviceIds[$serviceCode],
            ':zone_type' => $zoneType,
            ':today_from' => '2026-12-02',
            ':today_to' => '2026-12-02',
        ]);
        $tariff = $tariffStatement->fetch(PDO::FETCH_ASSOC);
        if ($tariff === false) {
            throw new RuntimeException("Missing tariff for {$serviceCode}/{$zoneType}.");
        }
        $stepWeight = max(1, (int) $tariff['step_weight_gram']);
        $billableSteps = max(0, (int) ceil(($chargeableWeight - 500) / $stepWeight));
        $baseFreight = (float) $tariff['base_price'] + ($billableSteps * (float) $tariff['step_price']);
        $codAmount = (float) $codAmounts[$index];
        $vasAmount = 0.0;
        $surchargeAmount = 0.0;
        $vasSelections = [];
        if ($index % 6 === 0) {
            $insuranceFee = min(500000, max(5000, round(500000 * 0.005, 2)));
            $vasSelections[] = ['INSURANCE', $insuranceFee];
            $vasAmount += $insuranceFee;
        }
        if ($index % 5 === 0 || $categoryCode === 'ELECTRONICS') {
            $vasSelections[] = ['FRAGILE', 8000.0];
            $vasAmount += 8000.0;
        }
        if ($index % 7 === 0) {
            $vasSelections[] = ['SIGNATURE', 5000.0];
            $vasAmount += 5000.0;
        }
        $surchargeSelections = [];
        if ($codAmount > 0) {
            $surchargeSelections[] = ['COD_COLLECTION', 5000.0];
            $surchargeAmount += 5000.0;
        }
        if ($recipientLocation === 'REMOTE') {
            $surchargeSelections[] = ['REMOTE_AREA', 15000.0];
            $surchargeAmount += 15000.0;
        }
        if ($categoryCode === 'BULKY') {
            $surchargeSelections[] = ['OVERSIZE', 25000.0];
            $surchargeAmount += 25000.0;
        }
        $vatAmount = round(($baseFreight + $vasAmount + $surchargeAmount) * 0.1, 2);
        $totalFreight = $baseFreight + $vasAmount + $surchargeAmount + $vatAmount;
        $trackingCode = sprintf(
            '%s%08d',
            $index < 15 ? 'VCTNK' : 'VHCTB',
            50001 + ($index < 15 ? $index : $index - 15),
        );
        $createdAt = date('Y-m-d H:i:s', strtotime('2026-11-27 08:00:00 +' . ($index * 2) . ' hours'));
        $assignedDriver = $index >= 16 && $index <= 25
            ? ($index >= 23 || $index % 2 === 0 ? $pdrId : $testAllId)
            : (($index >= 26 && $index <= 28) ? $pdrId : null);
        $currentBranchCode = match ($status) {
            'pending_pickup', 'picked_up', 'in_warehouse' => $originCode,
            'bagged', 'in_transit' => $originCode === 'CT-NK' ? 'CT-HUB' : 'HCM-HUB',
            default => $destinationCode,
        };
        $currentWarehouseCode = match ($status) {
            'in_warehouse' => $index >= 12 && $index <= 15 ? $destinationWarehouseCode : $originWarehouseCode,
            'bagged', 'in_transit' => $originCode === 'CT-NK' ? 'CT-HUB-WH' : 'HCM-HUB-WH',
            'out_for_delivery', 'delivery_failed', 'pending_return', 'returning' => $destinationWarehouseCode,
            default => null,
        };
        $pickupId = $index < 9 ? $pickupIds[$index] : null;
        $paymentMethod = in_array($index, $ngttsIndices, true)
            ? 'ngtts'
            : ($index % 4 === 2 ? 'nntn' : 'ngttn');
        $shipmentId = persistFixture($pdo, 'shipments', ['tracking_code' => $trackingCode], [
            'public_id' => UlidGenerator::generate(),
            'tracking_code' => $trackingCode,
            'shipment_type' => $status === 'returned' ? 'return_shipment' : 'normal',
            'parent_shipment_id' => null,
            'pickup_request_id' => $pickupId,
            'customer_id' => $customerIds[$customerCode],
            'origin_branch_id' => $branches[$originCode],
            'destination_branch_id' => $branches[$destinationCode],
            'current_branch_id' => $branches[$currentBranchCode],
            'current_warehouse_id' => $currentWarehouseCode === null ? null : $warehouses[$currentWarehouseCode],
            'assigned_driver_id' => $assignedDriver,
            'service_type_id' => $serviceIds[$serviceCode],
            'cargo_category_id' => $categoryIds[$categoryCode],
            'sender_name' => $customer['name'],
            'sender_phone_encrypted' => Crypto::encrypt($customer['phone']),
            'sender_phone_hash' => Crypto::hashPhone($customer['phone']),
            'sender_phone_masked' => Crypto::maskPhone($customer['phone']),
            'sender_province_id' => $customer['province_id'],
            'sender_district_id' => $customer['district_id'],
            'sender_ward_id' => $customer['ward_id'],
            'sender_address' => $customer['address'],
            'recipient_name' => $recipientNames[$index],
            'recipient_phone_encrypted' => Crypto::encrypt(sprintf('091900%04d', $index + 1)),
            'recipient_phone_hash' => Crypto::hashPhone(sprintf('091900%04d', $index + 1)),
            'recipient_phone_masked' => Crypto::maskPhone(sprintf('091900%04d', $index + 1)),
            'recipient_province_id' => $recipientProvinceId,
            'recipient_district_id' => $recipientDistrictId,
            'recipient_ward_id' => $recipientWardId,
            'recipient_address' => $recipientAddress,
            'actual_recipient_name' => $status === 'delivered' ? $recipientNames[$index] : null,
            'parcel_count' => $parcelCount,
            'total_actual_weight_gram' => $actualWeight,
            'total_volumetric_weight_gram' => $volumetricWeight,
            'chargeable_weight_gram' => $chargeableWeight,
            'declared_value' => 200000 + ($index * 175000),
            'payment_method' => $paymentMethod,
            'is_counter_freight_paid' => $paymentMethod === 'ngttn' ? 1 : 0,
            'base_freight_amount' => $baseFreight,
            'surcharge_amount' => $surchargeAmount,
            'vas_amount' => $vasAmount,
            'vat_amount' => $vatAmount,
            'total_freight_amount' => $totalFreight,
            'cod_amount' => $codAmount,
            'is_priority' => $serviceCode === 'EXPRESS' ? 1 : 0,
            'delivery_attempt_count' => $status === 'delivery_failed' || $status === 'pending_return' ? 1 : 0,
            'status' => $status,
            'sla_deadline_at' => date('Y-m-d H:i:s', strtotime($createdAt . ' +3 days')),
            'storage_deadline' => date('Y-m-d H:i:s', strtotime($createdAt . ' +2 days')),
            'picked_up_at' => $status === 'pending_pickup' ? null : date('Y-m-d H:i:s', strtotime($createdAt . ' +40 minutes')),
            'delivered_at' => in_array($status, ['delivered', 'returned'], true)
                ? date('Y-m-d H:i:s', strtotime($createdAt . ' +1 day'))
                : null,
            'cancelled_at' => null,
            'cancel_reason' => null,
            'note' => 'Vận đơn mẫu liên thông ' . $trackingCode,
            'version' => 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
            'deleted_at' => null,
        ]);
        $shipmentRows[$index] = [
            'id' => $shipmentId,
            'tracking_code' => $trackingCode,
            'status' => $status,
            'origin_branch_id' => $branches[$originCode],
            'destination_branch_id' => $branches[$destinationCode],
            'current_branch_id' => $branches[$currentBranchCode],
            'current_warehouse_id' => $currentWarehouseCode === null ? null : $warehouses[$currentWarehouseCode],
            'assigned_driver_id' => $assignedDriver,
            'customer_id' => $customerIds[$customerCode],
            'customer_code' => $customerCode,
            'cod_amount' => $codAmount,
            'freight_amount' => $totalFreight,
            'created_at' => $createdAt,
            'chargeable_weight_gram' => $chargeableWeight,
            'parcels' => $parcelItems,
            'vas' => $vasSelections,
            'surcharges' => $surchargeSelections,
            'warehouse_code' => $currentWarehouseCode ?? $originWarehouseCode,
            'destination_warehouse_code' => $destinationWarehouseCode,
            'origin_warehouse_code' => $originWarehouseCode,
        ];

        foreach ($parcelItems as $parcel) {
            persistFixture($pdo, 'shipment_parcels', [
                'shipment_id' => $shipmentId,
                'parcel_index' => $parcel['parcel_index'],
            ], [
                'shipment_id' => $shipmentId,
                ...$parcel,
                'created_at' => $createdAt,
            ]);
        }
        foreach ($vasSelections as [$vasCode, $feeAmount]) {
            persistFixture($pdo, 'shipment_vas', [
                'shipment_id' => $shipmentId,
                'vas_id' => $vasIds[$vasCode],
            ], [
                'shipment_id' => $shipmentId,
                'vas_id' => $vasIds[$vasCode],
                'vas_code_snapshot' => $vasCode,
                'vas_name_snapshot' => $vasDefinitions[$vasCode][0],
                'fee_amount' => $feeAmount,
            ]);
        }
        foreach ($surchargeSelections as [$surchargeCode, $feeAmount]) {
            persistFixture($pdo, 'shipment_surcharges', [
                'shipment_id' => $shipmentId,
                'surcharge_id' => $surchargeIds[$surchargeCode],
            ], [
                'shipment_id' => $shipmentId,
                'surcharge_id' => $surchargeIds[$surchargeCode],
                'surcharge_code_snapshot' => $surchargeCode,
                'surcharge_name_snapshot' => $surchargeDefinitions[$surchargeCode][0],
                'fee_amount' => $feeAmount,
            ]);
        }

        $historyStatuses = match ($status) {
            'pending_pickup' => ['pending_pickup'],
            'in_warehouse' => $index >= 12
                ? ['pending_pickup', 'picked_up', 'in_warehouse', 'bagged', 'in_transit', 'in_warehouse']
                : ['pending_pickup', 'picked_up', 'in_warehouse'],
            'bagged' => ['pending_pickup', 'picked_up', 'in_warehouse', 'bagged'],
            'in_transit' => ['pending_pickup', 'picked_up', 'in_warehouse', 'bagged', 'in_transit'],
            'out_for_delivery' => ['pending_pickup', 'picked_up', 'in_warehouse', 'bagged', 'in_transit', 'in_warehouse', 'out_for_delivery'],
            'delivered' => ['pending_pickup', 'picked_up', 'in_warehouse', 'bagged', 'in_transit', 'in_warehouse', 'out_for_delivery', 'delivered'],
            'delivery_failed' => ['pending_pickup', 'picked_up', 'in_warehouse', 'out_for_delivery', 'delivery_failed'],
            'pending_return' => ['pending_pickup', 'picked_up', 'in_warehouse', 'out_for_delivery', 'delivery_failed', 'pending_return'],
            'returning' => ['pending_pickup', 'picked_up', 'in_warehouse', 'out_for_delivery', 'delivery_failed', 'pending_return', 'returning'],
            default => ['pending_pickup', 'picked_up', 'in_warehouse', 'out_for_delivery', 'delivery_failed', 'pending_return', 'returning', 'returned'],
        };
        $previousStatus = null;
        foreach ($historyStatuses as $sequence => $historyStatus) {
            $eventAt = date('Y-m-d H:i:s', strtotime($createdAt . ' +' . (($sequence + 1) * 2) . ' hours'));
            $actorId = match ($historyStatus) {
                'pending_pickup' => $coordinatorId,
                'picked_up', 'out_for_delivery', 'delivered', 'delivery_failed' => $assignedDriver ?? $pdrId,
                'in_warehouse', 'bagged', 'in_transit', 'returning', 'returned' => $warehouseStaffId,
                default => $testAllId,
            };
            $eventBranch = in_array($historyStatus, ['out_for_delivery', 'delivered', 'delivery_failed'], true)
                ? $branches[$destinationCode]
                : $branches[$originCode];
            $eventWarehouseCode = in_array($historyStatus, ['out_for_delivery', 'delivered', 'delivery_failed'], true)
                ? $destinationWarehouseCode
                : $originWarehouseCode;
            persistFixture($pdo, 'shipment_status_history', [
                'client_event_uuid' => eventUuid($trackingCode, $sequence),
            ], [
                'shipment_id' => $shipmentId,
                'client_event_uuid' => eventUuid($trackingCode, $sequence),
                'from_status' => $previousStatus,
                'to_status' => $historyStatus,
                'branch_id' => $eventBranch,
                'warehouse_id' => $warehouses[$eventWarehouseCode],
                'actor_id' => $actorId,
                'description' => 'Cập nhật trạng thái ' . $historyStatus . ' cho vận đơn ' . $trackingCode,
                'evidence_image_url' => null,
                'latitude' => null,
                'longitude' => null,
                'is_public_visible' => 1,
                'occurred_at' => $eventAt,
            ]);
            $previousStatus = $historyStatus;
        }
    }

    $openCollectionId = persistFixture($pdo, 'cash_collections', ['collection_code' => 'DEMO26-CC-OPEN'], [
        'public_id' => UlidGenerator::generate(),
        'collection_code' => 'DEMO26-CC-OPEN',
        'branch_id' => $branches['CT-NK'],
        'driver_id' => $pdrId,
        'accountant_id' => $accountantId,
        'shipment_count' => 0,
        'total_amount' => 0,
        'status' => 'draft',
        'locked_at' => null,
    ]);
    $lockedCollectionOneId = persistFixture($pdo, 'cash_collections', ['collection_code' => 'DEMO26-CC-LOCK-01'], [
        'public_id' => UlidGenerator::generate(),
        'collection_code' => 'DEMO26-CC-LOCK-01',
        'branch_id' => $branches['CT-NK'],
        'driver_id' => $pdrId,
        'accountant_id' => $accountantId,
        'shipment_count' => 1,
        'total_amount' => $codAmounts[23],
        'status' => 'locked',
        'locked_at' => '2026-12-01 17:30:00',
    ]);
    $lockedCollectionTwoId = persistFixture($pdo, 'cash_collections', ['collection_code' => 'DEMO26-CC-LOCK-02'], [
        'public_id' => UlidGenerator::generate(),
        'collection_code' => 'DEMO26-CC-LOCK-02',
        'branch_id' => $branches['CT-NK'],
        'driver_id' => $pdrId,
        'accountant_id' => $accountantId,
        'shipment_count' => 2,
        'total_amount' => $codAmounts[24] + $codAmounts[25],
        'status' => 'locked',
        'locked_at' => '2026-12-02 08:45:00',
    ]);

    $remittanceSubmittedId = persistFixture($pdo, 'cash_remittances', ['remittance_code' => 'DEMO26-RM-OPEN'], [
        'public_id' => UlidGenerator::generate(),
        'remittance_code' => 'DEMO26-RM-OPEN',
        'from_branch_id' => $branches['CT-NK'],
        'to_branch_id' => $branches['CT-HUB'],
        'submitted_by' => $accountantId,
        'verified_by' => null,
        'total_amount' => $codAmounts[23],
        'transfer_method' => 'bank_transfer',
        'bank_name' => 'Ngân hàng TMCP Ngoại thương Việt Nam',
        'bank_account_no' => '0123456789',
        'bank_reference_no' => 'DEMO26-VCB-0001',
        'receipt_image_url' => '/uploads/demo/DEMO26-RM-OPEN-receipt.jpg',
        'status' => 'submitted',
        'submitted_at' => '2026-12-01 18:00:00',
        'verified_at' => null,
        'reject_reason' => null,
        'version' => 1,
        'updated_at' => '2026-12-01 18:00:00',
    ]);
    $remittanceVerifiedId = persistFixture($pdo, 'cash_remittances', ['remittance_code' => 'DEMO26-RM-VERIFIED'], [
        'public_id' => UlidGenerator::generate(),
        'remittance_code' => 'DEMO26-RM-VERIFIED',
        'from_branch_id' => $branches['CT-NK'],
        'to_branch_id' => $branches['CT-HUB'],
        'submitted_by' => $accountantId,
        'verified_by' => $hqAccountantId,
        'total_amount' => $codAmounts[24] + $codAmounts[25],
        'transfer_method' => 'bank_transfer',
        'bank_name' => 'Ngân hàng TMCP Ngoại thương Việt Nam',
        'bank_account_no' => '0123456789',
        'bank_reference_no' => 'DEMO26-VCB-0002',
        'receipt_image_url' => '/uploads/demo/DEMO26-RM-VERIFIED-receipt.jpg',
        'status' => 'verified',
        'submitted_at' => '2026-11-30 17:00:00',
        'verified_at' => '2026-12-01 09:30:00',
        'reject_reason' => null,
        'version' => 2,
        'updated_at' => '2026-12-01 09:30:00',
    ]);

    $codIds = [];
    foreach ($shipmentRows as $index => $shipment) {
        if ($shipment['cod_amount'] <= 0) {
            continue;
        }
        $collectionId = match ($index) {
            23 => $lockedCollectionOneId,
            24, 25 => $lockedCollectionTwoId,
            default => null,
        };
        $codStatus = match ($index) {
            21 => 'driver_holding',
            23 => 'collected_by_branch',
            24 => 'remitted_to_hq',
            25 => 'settled_to_customer',
            default => in_array($shipment['status'], ['delivered', 'returned'], true) ? 'driver_holding' : 'pending',
        };
        $collectedAmount = in_array($codStatus, ['driver_holding', 'collected_by_branch', 'remitted_to_hq', 'settled_to_customer'], true)
            ? $shipment['cod_amount']
            : 0;
        $codIds[$index] = persistFixture($pdo, 'cod_transactions', [
            'shipment_id' => $shipment['id'],
            'transaction_type' => 'cod_recipient',
        ], [
            'public_id' => UlidGenerator::generate(),
            'shipment_id' => $shipment['id'],
            'driver_id' => $shipment['assigned_driver_id'] ?? $pdrId,
            'branch_id' => $shipment['current_branch_id'],
            'collection_id' => $collectionId,
            'transaction_type' => 'cod_recipient',
            'expected_amount' => $shipment['cod_amount'],
            'collected_amount' => $collectedAmount,
            'status' => $codStatus,
            'collected_at' => $collectedAmount > 0 ? date('Y-m-d H:i:s', strtotime($shipment['created_at'] . ' +1 day')) : null,
            'settled_to_customer_at' => $codStatus === 'settled_to_customer' ? '2026-12-01 15:00:00' : null,
            'customer_invoice_id' => null,
            'version' => 1,
        ]);
    }
    persistFixture($pdo, 'cash_remittance_items', [
        'remittance_id' => $remittanceSubmittedId,
        'collection_id' => $lockedCollectionOneId,
    ], [
        'remittance_id' => $remittanceSubmittedId,
        'collection_id' => $lockedCollectionOneId,
        'amount' => $codAmounts[23],
    ]);
    persistFixture($pdo, 'cash_remittance_items', [
        'remittance_id' => $remittanceVerifiedId,
        'collection_id' => $lockedCollectionTwoId,
    ], [
        'remittance_id' => $remittanceVerifiedId,
        'collection_id' => $lockedCollectionTwoId,
        'amount' => $codAmounts[24] + $codAmounts[25],
    ]);

    $incidentDefinitions = [
        [5, 'damaged', 'high', 'reported', 'Móp vỏ thùng hàng điện tử, cần xác minh tình trạng linh kiện.', 'DEMO26-INC-001'],
        [10, 'lost', 'critical', 'investigating', 'Thất lạc một kiện trong lô nhiều kiện, đang rà soát camera kho.', 'DEMO26-INC-002'],
        [18, 'delayed', 'medium', 'resolved', 'Giao chậm hơn SLA do điều kiện thời tiết và ùn tắc giao thông.', 'DEMO26-INC-003'],
        [26, 'wrong_delivery', 'high', 'closed', 'Người nhận từ chối nhận, yêu cầu chuyển hoàn về người gửi.', 'DEMO26-INC-004'],
        [29, 'wet_contaminated', 'medium', 'resolved', 'Bao bì bị ẩm trong quá trình trung chuyển, đã lập biên bản.', 'DEMO26-INC-005'],
    ];
    $incidentIds = [];
    foreach ($incidentDefinitions as [$shipmentIndex, $incidentType, $severity, $status, $description, $incidentCode]) {
        $shipment = $shipmentRows[$shipmentIndex];
        $incidentIds[$shipmentIndex] = persistFixture($pdo, 'shipment_incidents', ['incident_code' => $incidentCode], [
            'public_id' => UlidGenerator::generate(),
            'incident_code' => $incidentCode,
            'shipment_id' => $shipment['id'],
            'branch_id' => $shipment['current_branch_id'],
            'incident_type' => $incidentType,
            'severity' => $severity,
            'description' => $description,
            'evidence_urls' => encodedJson(['/uploads/demo/' . $incidentCode . '-evidence.jpg']),
            'responsible_user_id' => $shipment['assigned_driver_id'] ?? $pdrId,
            'status' => $status,
            'resolution_note' => in_array($status, ['resolved', 'closed'], true) ? 'Đã liên hệ khách hàng và cập nhật hồ sơ xử lý.' : null,
            'reported_by' => $testAllId,
            'resolved_by' => in_array($status, ['resolved', 'closed'], true) ? $coordinatorId : null,
            'resolved_at' => in_array($status, ['resolved', 'closed'], true) ? '2026-12-01 16:00:00' : null,
            'updated_at' => '2026-12-01 16:00:00',
        ]);
    }

    $compensationDefinitions = [
        [5, 350000, 0, 'pending_approval'],
        [10, 1800000, 1200000, 'approved'],
        [18, 250000, 250000, 'paid'],
        [29, 600000, 400000, 'paid'],
    ];
    foreach ($compensationDefinitions as $index => [$shipmentIndex, $claimedAmount, $approvedAmount, $status]) {
        $shipment = $shipmentRows[$shipmentIndex];
        $compensationCode = sprintf('DEMO26-COMP-%03d', $index + 1);
        $paid = $status === 'paid';
        $approved = in_array($status, ['approved', 'paid'], true);
        persistFixture($pdo, 'compensations', ['compensation_code' => $compensationCode], [
            'public_id' => UlidGenerator::generate(),
            'compensation_code' => $compensationCode,
            'shipment_id' => $shipment['id'],
            'incident_id' => $incidentIds[$shipmentIndex],
            'branch_id' => $shipment['current_branch_id'],
            'compensation_method' => $index === 1 ? 'invoice_offset' : 'bank_transfer',
            'cost_allocation_type' => 'company_100',
            'claimed_amount' => $claimedAmount,
            'approved_amount' => $approvedAmount,
            'company_share_amount' => $approvedAmount,
            'staff_share_amount' => 0,
            'responsible_user_id' => $shipment['assigned_driver_id'] ?? $pdrId,
            'evidence_urls' => encodedJson(['/uploads/demo/' . $compensationCode . '-claim.pdf']),
            'status' => $status,
            'requested_by' => $testAllId,
            'approved_by' => $approved ? $hqAccountantId : null,
            'approved_at' => $approved ? '2026-12-01 14:00:00' : null,
            'reject_reason' => null,
            'paid_by' => $paid ? $hqAccountantId : null,
            'paid_at' => $paid ? '2026-12-02 09:00:00' : null,
            'payment_reference' => $paid ? 'DEMO26-PAY-' . ($index + 1) : null,
            'version' => $paid ? 3 : ($approved ? 2 : 1),
            'updated_at' => $paid ? '2026-12-02 09:00:00' : '2026-12-01 14:00:00',
        ]);
    }

    $invoiceDefinitions = [
        [
            'code' => 'DEMO26-INV-PENDING',
            'customer' => 'DEMO-CUST-06',
            'shipment_indices' => [24, 29],
            'offset' => 120000,
            'status' => 'issued',
            'direction' => 'company_pays_customer',
        ],
        [
            'code' => 'DEMO26-INV-SETTLED',
            'customer' => 'DEMO-CUST-07',
            'shipment_indices' => [25],
            'offset' => 0,
            'status' => 'settled',
            'direction' => 'company_pays_customer',
        ],
    ];
    $invoiceIds = [];
    foreach ($invoiceDefinitions as $definition) {
        $customerId = $customerIds[$definition['customer']];
        $totalFreight = 0.0;
        $totalCod = 0.0;
        $items = [];
        foreach ($definition['shipment_indices'] as $shipmentIndex) {
            $shipment = $shipmentRows[$shipmentIndex];
            $codAmount = $shipment['status'] === 'delivered' ? $shipment['cod_amount'] : 0.0;
            $totalFreight += $shipment['freight_amount'];
            $totalCod += $codAmount;
            $items[] = [
                'shipment_index' => $shipmentIndex,
                'freight' => $shipment['freight_amount'],
                'cod' => $codAmount,
                'net' => $codAmount - $shipment['freight_amount'],
            ];
        }
        $netPayable = ($totalCod - $totalFreight) + $definition['offset'];
        $invoiceId = persistFixture($pdo, 'customer_invoices', ['invoice_code' => $definition['code']], [
            'public_id' => UlidGenerator::generate(),
            'invoice_code' => $definition['code'],
            'customer_id' => $customerId,
            'billing_period_start' => '2026-11-01',
            'billing_period_end' => '2026-11-30',
            'total_shipments' => count($items),
            'total_freight_ngtts' => $totalFreight,
            'total_cod_collected' => $totalCod,
            'compensation_offset_amount' => $definition['offset'],
            'net_payable_amount' => $netPayable,
            'direction' => $definition['direction'],
            'status' => $definition['status'],
            'due_date' => '2026-12-15',
            'settled_by' => $definition['status'] === 'settled' ? $hqAccountantId : null,
            'settled_at' => $definition['status'] === 'settled' ? '2026-12-01 10:00:00' : null,
            'payment_reference' => $definition['status'] === 'settled' ? 'DEMO26-SETTLE-02' : null,
            'version' => $definition['status'] === 'settled' ? 2 : 1,
            'created_by' => $testAllId,
            'updated_at' => $definition['status'] === 'settled' ? '2026-12-01 10:00:00' : '2026-11-30 18:00:00',
        ]);
        $invoiceIds[$definition['code']] = $invoiceId;
        foreach ($items as $item) {
            persistFixture($pdo, 'customer_invoice_items', [
                'invoice_id' => $invoiceId,
                'shipment_id' => $shipmentRows[$item['shipment_index']]['id'],
            ], [
                'invoice_id' => $invoiceId,
                'shipment_id' => $shipmentRows[$item['shipment_index']]['id'],
                'freight_amount' => $item['freight'],
                'cod_amount' => $item['cod'],
                'net_amount' => $item['net'],
            ]);
            if (isset($codIds[$item['shipment_index']])) {
                $updateCod = $pdo->prepare(
                    'UPDATE cod_transactions SET customer_invoice_id = :invoice_id WHERE id = :cod_id',
                );
                $updateCod->execute([
                    ':invoice_id' => $invoiceId,
                    ':cod_id' => $codIds[$item['shipment_index']],
                ]);
            }
        }
    }

    $bagDefinitions = [
        ['DEMO26-BAG-OPEN', 'CT-NK-WH', 'HCM-HUB-WH', 'open', 'OPEN-DEMO26-001', [4, 5]],
        ['DEMO26-BAG-SEALED', 'CT-NK-WH', 'HN-HUB-WH', 'sealed', 'SEAL-DEMO26-001', [6, 7]],
        ['DEMO26-BAG-TRANSIT', 'CT-HUB-WH', 'HCM-HUB-WH', 'in_transit', 'SEAL-DEMO26-002', [8, 9]],
        ['DEMO26-BAG-ARRIVED', 'HCM-HUB-WH', 'HCM-TB-WH', 'opened', 'SEAL-DEMO26-003', [12, 13]],
        ['DEMO26-BAG-DN', 'HN-HUB-WH', 'DN-HC-WH', 'sealed', 'SEAL-DEMO26-004', [14, 15]],
    ];
    $bagIds = [];
    foreach ($bagDefinitions as [$bagCode, $originCode, $destinationCode, $status, $sealNumber, $shipmentIndices]) {
        $totalWeight = array_sum(array_map(
            static fn (int $shipmentIndex): int => (int) $shipmentRows[$shipmentIndex]['chargeable_weight_gram'],
            $shipmentIndices,
        ));
        $bagId = persistFixture($pdo, 'manifest_bags', ['bag_code' => $bagCode], [
            'public_id' => UlidGenerator::generate(),
            'bag_code' => $bagCode,
            'seal_number' => $sealNumber,
            'origin_warehouse_id' => $warehouses[$originCode],
            'destination_warehouse_id' => $warehouses[$destinationCode],
            'shipment_count' => $status === 'opened' ? 0 : count($shipmentIndices),
            'total_weight_gram' => $status === 'opened' ? 0 : $totalWeight,
            'status' => $status,
            'sealed_by' => in_array($status, ['sealed', 'in_transit', 'opened'], true) ? $warehouseStaffId : null,
            'sealed_at' => in_array($status, ['sealed', 'in_transit', 'opened'], true) ? '2026-12-01 08:00:00' : null,
            'opened_by' => $status === 'opened' ? $warehouseStaffId : null,
            'opened_at' => $status === 'opened' ? '2026-12-02 08:00:00' : null,
            'version' => $status === 'open' ? 1 : 2,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
        ]);
        $bagIds[$bagCode] = $bagId;
        foreach ($shipmentIndices as $shipmentIndex) {
            persistFixture($pdo, 'manifest_bag_items', [
                'bag_id' => $bagId,
                'shipment_id' => $shipmentRows[$shipmentIndex]['id'],
            ], [
                'bag_id' => $bagId,
                'shipment_id' => $shipmentRows[$shipmentIndex]['id'],
                'scanned_in_by' => $warehouseStaffId,
                'scanned_in_at' => '2026-12-01 07:45:00',
                'unpacked_by' => $status === 'opened' ? $warehouseStaffId : null,
                'unpacked_at' => $status === 'opened' ? '2026-12-02 08:00:00' : null,
            ]);
        }
    }

    $receiptDefinitions = [
        [
            'code' => 'DEMO26-WR-IN-OPEN', 'type' => 'inbound', 'warehouse' => 'CT-NK-WH',
            'target' => null, 'driver' => null, 'vehicle' => null, 'status' => 'draft',
            'items' => [['shipment', 0], ['shipment', 1]],
        ],
        [
            'code' => 'DEMO26-WR-IN-CONF', 'type' => 'inbound', 'warehouse' => 'CT-NK-WH',
            'target' => null, 'driver' => null, 'vehicle' => null, 'status' => 'confirmed',
            'items' => [['shipment', 4], ['shipment', 5], ['shipment', 6], ['shipment', 7]],
        ],
        [
            'code' => 'DEMO26-WR-LH-OPEN', 'type' => 'outbound_linehaul', 'warehouse' => 'CT-NK-WH',
            'target' => 'HCM-HUB-WH', 'driver' => $ldrId, 'vehicle' => $vehicleId, 'status' => 'draft',
            'items' => [['bag', 'DEMO26-BAG-SEALED']],
        ],
        [
            'code' => 'DEMO26-WR-LH-DONE', 'type' => 'outbound_linehaul', 'warehouse' => 'CT-HUB-WH',
            'target' => 'HCM-HUB-WH', 'driver' => $ldrId, 'vehicle' => $vehicleId, 'status' => 'handed_over',
            'items' => [['bag', 'DEMO26-BAG-TRANSIT']],
        ],
        [
            'code' => 'DEMO26-WR-HN-DONE', 'type' => 'outbound_linehaul', 'warehouse' => 'HN-HUB-WH',
            'target' => 'DN-HC-WH', 'driver' => $ldrId, 'vehicle' => $vehicleId, 'status' => 'confirmed',
            'items' => [['bag', 'DEMO26-BAG-DN']],
        ],
        [
            'code' => 'DEMO26-WR-DEL-OPEN', 'type' => 'outbound_delivery', 'warehouse' => 'HCM-TB-WH',
            'target' => null, 'driver' => $pdrId, 'vehicle' => null, 'status' => 'draft',
            'items' => [['shipment', 16], ['shipment', 17]],
        ],
        [
            'code' => 'DEMO26-WR-DEL-DONE', 'type' => 'outbound_delivery', 'warehouse' => 'CT-NK-WH',
            'target' => null, 'driver' => $testAllId, 'vehicle' => null, 'status' => 'confirmed',
            'items' => [['shipment', 18], ['shipment', 19], ['shipment', 20]],
        ],
        [
            'code' => 'DEMO26-WR-ARRIVED', 'type' => 'inbound', 'warehouse' => 'HCM-TB-WH',
            'target' => null, 'driver' => $ldrId, 'vehicle' => $vehicleId, 'status' => 'confirmed',
            'items' => [['bag', 'DEMO26-BAG-ARRIVED']],
        ],
    ];
    foreach ($receiptDefinitions as $definition) {
        $shipmentCount = 0;
        $bagCount = 0;
        $weight = 0;
        foreach ($definition['items'] as [$kind, $reference]) {
            if ($kind === 'shipment') {
                $shipmentCount++;
                $weight += $shipmentRows[$reference]['chargeable_weight_gram'];
            } else {
                $bagCount++;
                $bagRow = findFixture($pdo, 'manifest_bags', ['id' => $bagIds[$reference]]);
                $weight += (int) ($bagRow['total_weight_gram'] ?? 0);
            }
        }
        $receiptId = persistFixture($pdo, 'warehouse_receipts', ['receipt_code' => $definition['code']], [
            'public_id' => UlidGenerator::generate(),
            'receipt_code' => $definition['code'],
            'receipt_type' => $definition['type'],
            'warehouse_id' => $warehouses[$definition['warehouse']],
            'target_warehouse_id' => $definition['target'] === null ? null : $warehouses[$definition['target']],
            'driver_id' => $definition['driver'],
            'vehicle_id' => $definition['vehicle'],
            'partner_id' => $definition['type'] === 'outbound_linehaul' ? $partnerId : null,
            'mawb_number' => $definition['type'] === 'outbound_linehaul'
                ? 'DEMO26-MAWB-' . substr($definition['code'], -4)
                : null,
            'total_shipments' => $shipmentCount,
            'total_bags' => $bagCount,
            'total_weight_gram' => $weight,
            'status' => $definition['status'],
            'confirmed_by' => in_array($definition['status'], ['confirmed', 'handed_over'], true) ? $warehouseStaffId : null,
            'confirmed_at' => in_array($definition['status'], ['confirmed', 'handed_over'], true) ? '2026-12-01 12:00:00' : null,
            'unlocked_by' => null,
            'unlocked_at' => null,
            'unlock_reason' => null,
            'handed_over_at' => $definition['status'] === 'handed_over' ? '2026-12-01 14:00:00' : null,
            'note' => 'Phiếu kho mẫu ' . $definition['code'],
            'version' => in_array($definition['status'], ['confirmed', 'handed_over'], true) ? 2 : 1,
            'created_by' => $testAllId,
            'updated_by' => $testAllId,
        ]);
        foreach ($definition['items'] as [$kind, $reference]) {
            $shipmentId = $kind === 'shipment' ? $shipmentRows[$reference]['id'] : null;
            $bagId = $kind === 'bag' ? $bagIds[$reference] : null;
            persistFixture($pdo, 'warehouse_receipt_items', [
                'receipt_id' => $receiptId,
                'shipment_id' => $shipmentId,
                'bag_id' => $bagId,
            ], [
                'receipt_id' => $receiptId,
                'shipment_id' => $shipmentId,
                'bag_id' => $bagId,
                'inbound_source_type' => $definition['type'] === 'inbound' ? 'new_pickup' : 'linehaul_in',
                'is_wrong_route' => 0,
                'scanned_by' => $warehouseStaffId,
                'scanned_at' => '2026-12-01 11:45:00',
                'removed_by' => null,
                'removed_at' => null,
                'remove_reason' => null,
            ]);
        }
    }

    foreach ($shipmentRows as $shipment) {
        $logAction = match ($shipment['status']) {
            'delivered' => 'TEST_SEED_DELIVERY',
            'returned' => 'TEST_SEED_RETURN',
            default => 'TEST_SEED_SHIPMENT',
        };
        persistFixture($pdo, 'audit_logs', [
            'user_id' => $testAllId,
            'action' => $logAction,
            'table_name' => 'shipments',
            'record_id' => $shipment['id'],
        ], [
            'user_id' => $testAllId,
            'branch_id' => $shipment['current_branch_id'],
            'action' => $logAction,
            'table_name' => 'shipments',
            'record_id' => $shipment['id'],
            'old_values' => null,
            'new_values' => encodedJson([
                'tracking_code' => $shipment['tracking_code'],
                'status' => $shipment['status'],
            ]),
            'ip_address' => '127.0.0.1',
            'user_agent' => 'Integrated fixture seed',
        ]);
    }

    $gpsRoutes = [
        $pdrId => [
            $branches['CT-NK'],
            [10.0342, 105.7814],
            [10.0450, 105.7600],
            [10.1800, 105.6500],
            [10.4200, 105.6200],
            [10.7200, 105.9000],
        ],
        $ldrId => [
            $branches['HCM-HUB'],
            [10.7294, 106.7198],
            [10.6500, 106.5500],
            [10.4800, 106.3000],
            [10.2800, 106.0000],
            [10.0800, 105.8200],
        ],
        $testAllId => [
            $branches['CT-NK'],
            [10.0298, 105.7687],
            [10.0312, 105.7725],
            [10.0342, 105.7814],
            [10.0380, 105.7870],
            [10.0410, 105.7900],
        ],
    ];
    foreach ($gpsRoutes as $driverId => $route) {
        $branchId = (int) array_shift($route);
        $points = $route;
        foreach ($points as $index => [$latitude, $longitude]) {
            $recordedAt = date('Y-m-d') . ' ' . sprintf('%02d:%02d:00', 9 + intdiv($index * 20, 60), ($index * 20) % 60);
            persistFixture($pdo, 'driver_gps_logs', [
                'driver_id' => $driverId,
                'recorded_at' => $recordedAt,
            ], [
                'driver_id' => $driverId,
                'branch_id' => $branchId,
                'latitude' => $latitude,
                'longitude' => $longitude,
                'speed_kmh' => $index === 0 ? 0 : 28 + ($index * 7),
                'battery_percent' => 96 - ($index * 6),
                'active_task_count' => $driverId === $testAllId ? 2 : 3,
                'recorded_at' => $recordedAt,
            ]);
        }
    }

    $printLog = $pdo->prepare(
        'INSERT INTO print_logs (user_id, branch_id, document_type, reference_table, reference_id, print_count, ip_address, printed_at)
         SELECT :user_id, :branch_id, :document_type, :reference_table, :reference_id, 1, :ip_address, :printed_at
         WHERE NOT EXISTS (
             SELECT 1 FROM print_logs
             WHERE user_id = :user_id_check AND reference_table = :table_check
               AND reference_id = :record_check AND document_type = :type_check
         )',
    );
    foreach ([0, 1, 2] as $shipmentIndex) {
        $printLog->execute([
            ':user_id' => $testAllId,
            ':branch_id' => $shipmentRows[$shipmentIndex]['origin_branch_id'],
            ':document_type' => 'waybill_a4',
            ':reference_table' => 'shipments',
            ':reference_id' => $shipmentRows[$shipmentIndex]['id'],
            ':ip_address' => '127.0.0.1',
            ':printed_at' => '2026-12-02 09:00:00',
            ':user_id_check' => $testAllId,
            ':table_check' => 'shipments',
            ':record_check' => $shipmentRows[$shipmentIndex]['id'],
            ':type_check' => 'waybill_a4',
        ]);
    }

    $pdo->commit();

    $countQueries = [
        'branches' => ["SELECT COUNT(*) FROM branches WHERE code IN ('CT-HUB','CT-NK','HCM-HUB','HCM-TB','HN-HUB','DN-HC')", []],
        'warehouses' => ["SELECT COUNT(*) FROM warehouses WHERE code IN ('CT-HUB-WH','CT-NK-WH','HCM-HUB-WH','HCM-TB-WH','HN-HUB-WH','DN-HC-WH')", []],
        'customers' => ["SELECT COUNT(*) FROM customers WHERE customer_code LIKE 'DEMO-CUST-%'", []],
        'customer_addresses' => ["SELECT COUNT(*) FROM customer_addresses ca INNER JOIN customers c ON c.id = ca.customer_id WHERE c.customer_code LIKE 'DEMO-CUST-%'", []],
        'pickups' => ["SELECT COUNT(*) FROM pickup_requests WHERE request_code LIKE 'DEMO26-PU-%'", []],
        'shipments' => ["SELECT COUNT(*) FROM shipments WHERE tracking_code LIKE 'VCTNK%' OR tracking_code LIKE 'VHCTB%'", []],
        'parcels' => ["SELECT COUNT(*) FROM shipment_parcels p INNER JOIN shipments s ON s.id = p.shipment_id WHERE s.tracking_code LIKE 'VCTNK%' OR s.tracking_code LIKE 'VHCTB%'", []],
        'tracking_events' => ["SELECT COUNT(*) FROM shipment_status_history h INNER JOIN shipments s ON s.id = h.shipment_id WHERE s.tracking_code LIKE 'VCTNK%' OR s.tracking_code LIKE 'VHCTB%'", []],
        'cod_transactions' => ["SELECT COUNT(*) FROM cod_transactions ct INNER JOIN shipments s ON s.id = ct.shipment_id WHERE s.tracking_code LIKE 'VCTNK%' OR s.tracking_code LIKE 'VHCTB%'", []],
        'cash_collections' => ["SELECT COUNT(*) FROM cash_collections WHERE collection_code LIKE 'DEMO26-CC-%'", []],
        'cash_remittances' => ["SELECT COUNT(*) FROM cash_remittances WHERE remittance_code LIKE 'DEMO26-RM-%'", []],
        'customer_invoices' => ["SELECT COUNT(*) FROM customer_invoices WHERE invoice_code LIKE 'DEMO26-INV-%'", []],
        'manifest_bags' => ["SELECT COUNT(*) FROM manifest_bags WHERE bag_code LIKE 'DEMO26-BAG-%'", []],
        'warehouse_receipts' => ["SELECT COUNT(*) FROM warehouse_receipts WHERE receipt_code LIKE 'DEMO26-WR-%'", []],
        'incidents' => ["SELECT COUNT(*) FROM shipment_incidents WHERE incident_code LIKE 'DEMO26-INC-%'", []],
        'compensations' => ["SELECT COUNT(*) FROM compensations WHERE compensation_code LIKE 'DEMO26-COMP-%'", []],
        'gps_logs' => [
            'SELECT COUNT(*) FROM driver_gps_logs WHERE driver_id IN (:pdr, :ldr, :testall) AND DATE(recorded_at) = CURRENT_DATE()',
            [':pdr' => $pdrId, ':ldr' => $ldrId, ':testall' => $testAllId],
        ],
        'audit_logs' => ["SELECT COUNT(*) FROM audit_logs WHERE user_id = :user_id AND action LIKE 'TEST_SEED_%'", [':user_id' => $testAllId]],
    ];
    echo "TESTALL account: " . TESTALL_EMAIL . " / " . TESTALL_PASSWORD . PHP_EOL;
    echo "TESTALL employee_code: TESTALL; user_id: {$testAllId}; assigned roles: " . count($roleIds) . PHP_EOL;
    echo 'Branch scopes: ' . (int) $pdo->query(
        'SELECT COUNT(*) FROM user_branch_scopes WHERE user_id = ' . $testAllId,
    )->fetchColumn() . '; primary scope: region_center CT-HUB' . PHP_EOL;
    echo PHP_EOL . "Fixture counts:" . PHP_EOL;
    foreach ($countQueries as $name => [$sql, $parameters]) {
        $statement = $pdo->prepare($sql);
        $statement->execute($parameters);
        echo sprintf("  %-20s %d\n", $name, (int) $statement->fetchColumn());
    }
    echo PHP_EOL . "Idempotent fixture seed completed for database {$databaseName}." . PHP_EOL;
} catch (Throwable $exception) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Integrated fixture seed failed: ' . $exception->getMessage() . PHP_EOL);
    exit(1);
}
