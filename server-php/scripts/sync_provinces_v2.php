<?php
declare(strict_types=1);
$envPath = dirname(__DIR__) . '/.env';
$env = [];
if (is_file($envPath)) {
    foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#') || !str_contains($trimmed, '=')) {
            continue;
        }
        [$k, $v] = explode('=', $trimmed, 2);
        $env[trim($k)] = trim($v, " \t\n\r\0\x0B\"'");
    }
}
$host = $env['DB_HOST'] ?? '127.0.0.1';
$port = $env['DB_PORT'] ?? '3306';
$dbName = $env['DB_DATABASE'] ?? ($env['DB_NAME'] ?? 'my_logistics');
$user = $env['DB_USERNAME'] ?? ($env['DB_USER'] ?? 'root');
$pass = $env['DB_PASSWORD'] ?? ($env['DB_PASS'] ?? '');
try {
    $pdo = new PDO(
        "mysql:host={$host};port={$port};dbname={$dbName};charset=utf8mb4",
        $user,
        $pass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
} catch (Throwable $e) {
    fwrite(STDERR, "Loi ket noi MySQL ({$dbName}): " . $e->getMessage() . PHP_EOL);
    exit(1);
}
echo "Dang tai du lieu dia gioi 2 cap tu https://provinces.open-api.vn/api/v2/?depth=2 ..." . PHP_EOL;
$ch = curl_init('https://provinces.open-api.vn/api/v2/?depth=2');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_TIMEOUT => 30,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_HTTPHEADER => ['Accept: application/json'],
]);
$json = curl_exec($ch);
$httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
if ($json === false || $httpCode < 200 || $httpCode >= 300) {
    fwrite(STDERR, "Khong tai duoc du lieu tu provinces.open-api.vn/api/v2 (HTTP {$httpCode})." . PHP_EOL);
    exit(1);
}
$provinces = json_decode($json, true);
if (!is_array($provinces) || count($provinces) === 0) {
    fwrite(STDERR, "Du lieu JSON tra ve khong hop le." . PHP_EOL);
    exit(1);
}
$regionMap = [
    1 => 'north', 4 => 'north', 8 => 'north', 11 => 'north', 12 => 'north',
    14 => 'north', 15 => 'north', 19 => 'north', 20 => 'north', 22 => 'north',
    24 => 'north', 25 => 'north', 31 => 'north', 33 => 'north', 37 => 'north',
    38 => 'central', 40 => 'central', 42 => 'central', 44 => 'central', 46 => 'central',
    48 => 'central', 51 => 'central', 52 => 'central', 56 => 'central', 66 => 'central', 68 => 'central',
    75 => 'south', 79 => 'south', 80 => 'south', 82 => 'south', 86 => 'south',
    91 => 'south', 92 => 'south', 96 => 'south',
];
$provinceCols = array_column($pdo->query('DESCRIBE provinces')->fetchAll(), 'Field');
$wardCols = array_column($pdo->query('DESCRIBE wards')->fetchAll(), 'Field');
$hasProvCode = in_array('code', $provinceCols, true);
$hasProvRegion = in_array('region', $provinceCols, true);
$hasProvActive = in_array('is_active', $provinceCols, true);
$hasWardCode = in_array('code', $wardCols, true);
$hasWardDistrict = in_array('district_id', $wardCols, true);
$hasWardActive = in_array('is_active', $wardCols, true);
$pdo->beginTransaction();
try {
    if ($hasProvActive) {
        $pdo->exec('UPDATE provinces SET is_active = 0');
    }
    if ($hasWardActive) {
        $pdo->exec('UPDATE wards SET is_active = 0');
    }
    $pInsertCols = ['id', 'name'];
    $pUpdateParts = ['name = VALUES(name)'];
    if ($hasProvCode) {
        $pInsertCols[] = 'code';
        $pUpdateParts[] = 'code = VALUES(code)';
    }
    if ($hasProvRegion) {
        $pInsertCols[] = 'region';
        $pUpdateParts[] = 'region = VALUES(region)';
    }
    if ($hasProvActive) {
        $pInsertCols[] = 'is_active';
        $pUpdateParts[] = 'is_active = 1';
    }
    $pPlaceholders = implode(', ', array_map(fn($c) => ':' . $c, $pInsertCols));
    $pSql = sprintf(
        'INSERT INTO provinces (%s) VALUES (%s) ON DUPLICATE KEY UPDATE %s',
        implode(', ', $pInsertCols),
        $pPlaceholders,
        implode(', ', $pUpdateParts)
    );
    $pStmt = $pdo->prepare($pSql);
    $wInsertCols = ['id', 'province_id', 'name'];
    $wUpdateParts = ['province_id = VALUES(province_id)', 'name = VALUES(name)'];
    if ($hasWardCode) {
        $wInsertCols[] = 'code';
        $wUpdateParts[] = 'code = VALUES(code)';
    }
    if ($hasWardDistrict) {
        $wInsertCols[] = 'district_id';
        $wUpdateParts[] = 'district_id = NULL';
    }
    if ($hasWardActive) {
        $wInsertCols[] = 'is_active';
        $wUpdateParts[] = 'is_active = 1';
    }
    $wPlaceholders = implode(', ', array_map(fn($c) => ':' . $c, $wInsertCols));
    $wSql = sprintf(
        'INSERT INTO wards (%s) VALUES (%s) ON DUPLICATE KEY UPDATE %s',
        implode(', ', $wInsertCols),
        $wPlaceholders,
        implode(', ', $wUpdateParts)
    );
    $wStmt = $pdo->prepare($wSql);
    $pCount = 0;
    $wCount = 0;
    foreach ($provinces as $prov) {
        $pId = (int) ($prov['code'] ?? 0);
        if ($pId <= 0) {
            continue;
        }
        $pParams = [
            ':id' => $pId,
            ':name' => (string) ($prov['name'] ?? ''),
        ];
        if ($hasProvCode) {
            $pParams[':code'] = str_pad((string) $pId, 2, '0', STR_PAD_LEFT);
        }
        if ($hasProvRegion) {
            $pParams[':region'] = $regionMap[$pId] ?? ($pId <= 37 ? 'north' : ($pId <= 68 ? 'central' : 'south'));
        }
        if ($hasProvActive) {
            $pParams[':is_active'] = 1;
        }
        $pStmt->execute($pParams);
        $pCount++;
        foreach ($prov['wards'] ?? [] as $ward) {
            $wId = (int) ($ward['code'] ?? 0);
            if ($wId <= 0) {
                continue;
            }
            $wParams = [
                ':id' => $wId,
                ':province_id' => $pId,
                ':name' => (string) ($ward['name'] ?? ''),
            ];
            if ($hasWardCode) {
                $wParams[':code'] = (string) $wId;
            }
            if ($hasWardDistrict) {
                $wParams[':district_id'] = null;
            }
            if ($hasWardActive) {
                $wParams[':is_active'] = 1;
            }
            $wStmt->execute($wParams);
            $wCount++;
        }
    }
    // Cập nhật lại ward_id của các chi nhánh/bưu cục hiện hành cho khớp địa giới mới
    $branches = $pdo->query('SELECT id, province_id FROM branches')->fetchAll();
    $findFirstWard = $pdo->prepare('SELECT id FROM wards WHERE province_id = :pid AND is_active = 1 ORDER BY id ASC LIMIT 1');
    $updateBranch = $pdo->prepare('UPDATE branches SET district_id = NULL, ward_id = :wid WHERE id = :bid');
    foreach ($branches as $br) {
        $pid = (int) ($br['province_id'] ?? 92);
        $findFirstWard->execute([':pid' => $pid]);
        $wid = $findFirstWard->fetchColumn();
        if ($wid !== false) {
            $updateBranch->execute([':wid' => (int) $wid, ':bid' => (int) $br['id']]);
        }
    }
    $pdo->commit();
    echo "Dong bo thanh cong: {$pCount} Tinh/Thanh pho va {$wCount} Phuong/Xa/Dac khu vao MySQL!" . PHP_EOL;
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, "Loi khi dong bo CSDL: " . $e->getMessage() . PHP_EOL);
    exit(1);
}