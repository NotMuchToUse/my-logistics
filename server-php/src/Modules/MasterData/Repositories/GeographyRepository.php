<?php

declare(strict_types=1);

namespace App\Modules\MasterData\Repositories;

use App\Core\BaseRepository;
use PDO;
use Throwable;

final class GeographyRepository extends BaseRepository
{
private const RESOURCES = [
    'provinces' => [
        'table' => 'provinces',
        'columns' => 'id, code, name, region, is_active',
        'parent_column' => null,
        'integer_columns' => ['id', 'is_active'],
    ],
    'districts' => [
        'table' => 'districts',
        'columns' => 'id, province_id, code, name, is_remote_area, is_active',
        'parent_column' => 'province_id',
        'integer_columns' => ['id', 'province_id', 'is_remote_area', 'is_active'],
    ],
    'wards' => [
        'table' => 'wards',
        'columns' => 'id, province_id, code, name, is_active',
        'parent_column' => 'province_id',
        'integer_columns' => ['id', 'province_id', 'is_active'],
    ],
];

private static bool $checkedSync = false;

public function paginate(string $resource, ?int $parentId, int $page, int $perPage): array
{
    if (in_array($resource, ['provinces', 'wards'], true)) {
        $this->ensureGeographySynced();
    }

    $definition = self::RESOURCES[$resource];
    $conditions = ['is_active = 1'];
    $parameters = [];
    if ($parentId !== null && $definition['parent_column'] !== null) {
        $conditions[] = $definition['parent_column'] . ' = :parent_id';
        $parameters[':parent_id'] = $parentId;
    }
    $where = implode(' AND ', $conditions);

    $countStatement = $this->pdo->prepare(
        'SELECT COUNT(*) FROM ' . $definition['table'] . ' WHERE ' . $where,
    );
    $countStatement->execute($parameters);
    $total = (int) $countStatement->fetchColumn();

    $offset = ($page - 1) * $perPage;
    $statement = $this->pdo->prepare(
        'SELECT ' . $definition['columns']
        . ' FROM ' . $definition['table']
        . ' WHERE ' . $where
        . ' ORDER BY id ASC LIMIT :limit OFFSET :offset',
    );
    foreach ($parameters as $name => $value) {
        $statement->bindValue($name, $value, PDO::PARAM_INT);
    }
    $statement->bindValue(':limit', $perPage, PDO::PARAM_INT);
    $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
    $statement->execute();

    return [
        'items' => array_map(
            fn (array $row): array => $this->normalizeRow($row, $definition['integer_columns']),
            $statement->fetchAll(PDO::FETCH_ASSOC),
        ),
        'total' => $total,
    ];
}

public function findActive(string $resource, int $id): ?array
{
    if (in_array($resource, ['provinces', 'wards'], true)) {
        $this->ensureGeographySynced();
    }

    $definition = self::RESOURCES[$resource];
    $statement = $this->pdo->prepare(
        'SELECT ' . $definition['columns']
        . ' FROM ' . $definition['table']
        . ' WHERE id = :id AND is_active = 1 LIMIT 1',
    );
    $statement->execute([':id' => $id]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);

    return $row === false
        ? null
        : $this->normalizeRow($row, $definition['integer_columns']);
}

private function ensureGeographySynced(): void
{
    if (self::$checkedSync) {
        return;
    }
    self::$checkedSync = true;

    try {
        $activeProvCount = (int) $this->pdo->query('SELECT COUNT(*) FROM provinces WHERE is_active = 1')->fetchColumn();
        $mappedWardCount = (int) $this->pdo->query(
            'SELECT COUNT(*) FROM wards w INNER JOIN provinces p ON p.id = w.province_id WHERE p.is_active = 1 AND w.is_active = 1'
        )->fetchColumn();

        if ($activeProvCount >= 34 && $mappedWardCount >= 3000) {
            return;
        }

        $localFile = __DIR__ . '/geo_v2_data.json';
        if (!is_file($localFile)) {
            return;
        }

        $apiProvinces = json_decode((string) file_get_contents($localFile), true);
        if (!is_array($apiProvinces) || count($apiProvinces) < 30) {
            return;
        }

        $validCodes = [];
        foreach ($apiProvinces as $item) {
            $c = (int) ($item['c'] ?? 0);
            if ($c > 0) {
                $validCodes[$c] = true;
            }
        }

        $existingRows = $this->pdo->query('SELECT id, code FROM provinces ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
        $vnToLiveId = [];
        $usedIds = [];
        foreach ($existingRows as $r) {
            $id = (int) $r['id'];
            $code = (string) ($r['code'] ?? '');
            if ($id >= 1 && $id <= 34 && preg_match('/^VN-(\d{2})$/', $code, $m) === 1) {
                $cNum = (int) $m[1];
                if (isset($validCodes[$cNum]) && !isset($vnToLiveId[$cNum])) {
                    $vnToLiveId[$cNum] = $id;
                    $usedIds[$id] = true;
                }
            }
        }

        $freeSlots = [];
        for ($slot = 1; $slot <= 34; $slot++) {
            if (!isset($usedIds[$slot])) {
                $freeSlots[] = $slot;
            }
        }

        $north = [1, 4, 8, 11, 12, 14, 15, 19, 20, 22, 24, 25, 31, 33, 37];
        $central = [38, 40, 42, 44, 46, 48, 51, 52, 56, 66, 68];

        $wardCols = array_column($this->pdo->query('DESCRIBE wards')->fetchAll(PDO::FETCH_ASSOC), 'Field');
        $hasWardDistrict = in_array('district_id', $wardCols, true);

        $this->pdo->beginTransaction();

        $upsertProv = $this->pdo->prepare(
            'INSERT INTO provinces (id, code, name, region, is_active)
             VALUES (:id, :code, :name, :region, 1)
             ON DUPLICATE KEY UPDATE code = VALUES(code), name = VALUES(name), region = VALUES(region), is_active = 1'
        );

        $upsertDist = $hasWardDistrict
            ? $this->pdo->prepare(
                'INSERT INTO districts (id, province_id, code, name, is_remote_area, is_active)
                 VALUES (:id, :province_id, :code, :name, 0, 1)
                 ON DUPLICATE KEY UPDATE province_id = VALUES(province_id), name = VALUES(name), is_active = 1'
            )
            : null;

        $upsertWard = $hasWardDistrict
            ? $this->pdo->prepare(
                'INSERT INTO wards (id, province_id, district_id, code, name, is_active)
                 VALUES (:id, :province_id, :district_id, :code, :name, 1)
                 ON DUPLICATE KEY UPDATE province_id = VALUES(province_id), district_id = VALUES(district_id), code = VALUES(code), name = VALUES(name), is_active = 1'
            )
            : $this->pdo->prepare(
                'INSERT INTO wards (id, province_id, code, name, is_active)
                 VALUES (:id, :province_id, :code, :name, 1)
                 ON DUPLICATE KEY UPDATE province_id = VALUES(province_id), code = VALUES(code), name = VALUES(name), is_active = 1'
            );

        foreach ($apiProvinces as $prov) {
            $codeNum = (int) ($prov['c'] ?? 0);
            if ($codeNum <= 0) {
                continue;
            }

            if (isset($vnToLiveId[$codeNum])) {
                $targetId = $vnToLiveId[$codeNum];
            } elseif (!isset($usedIds[$codeNum]) && $codeNum >= 1 && $codeNum <= 34) {
                $targetId = $codeNum;
                $usedIds[$targetId] = true;
                $freeSlots = array_values(array_filter($freeSlots, static fn (int $s): bool => $s !== $targetId));
            } else {
                $targetId = array_shift($freeSlots);
                if ($targetId === null) {
                    continue;
                }
                $usedIds[$targetId] = true;
            }

            $vnCode = 'VN-' . str_pad((string) $codeNum, 2, '0', STR_PAD_LEFT);
            $region = in_array($codeNum, $north, true)
                ? 'north'
                : (in_array($codeNum, $central, true) ? 'central' : 'south');

            $clearDupCode = $this->pdo->prepare('UPDATE provinces SET code = CONCAT(:old_prefix, id), is_active = 0 WHERE code = :code AND id <> :id');
            $clearDupCode->execute([
                ':old_prefix' => 'OLD-' . $codeNum . '-',
                ':code' => $vnCode,
                ':id' => $targetId,
            ]);

            $upsertProv->execute([
                ':id' => $targetId,
                ':code' => $vnCode,
                ':name' => (string) ($prov['n'] ?? ''),
                ':region' => $region,
            ]);

            $districtId = 9000 + $targetId;
            if ($upsertDist !== null) {
                $upsertDist->execute([
                    ':id' => $districtId,
                    ':province_id' => $targetId,
                    ':code' => 'D' . str_pad((string) $targetId, 2, '0', STR_PAD_LEFT),
                    ':name' => 'Khu vực hành chính',
                ]);
            }

            foreach ($prov['w'] ?? [] as $ward) {
                $wCode = (int) ($ward['c'] ?? 0);
                if ($wCode <= 0) {
                    continue;
                }
                $wParams = [
                    ':id' => $wCode,
                    ':province_id' => $targetId,
                    ':code' => (string) $wCode,
                    ':name' => (string) ($ward['n'] ?? ''),
                ];
                if ($hasWardDistrict) {
                    $wParams[':district_id'] = $districtId;
                }
                $upsertWard->execute($wParams);
            }
        }

        $this->pdo->exec('UPDATE provinces SET is_active = CASE WHEN id BETWEEN 1 AND 34 THEN 1 ELSE 0 END');
        $this->pdo->commit();
    } catch (Throwable) {
        if ($this->pdo->inTransaction()) {
            $this->pdo->rollBack();
        }
    }
}

private function normalizeRow(array $row, array $integerColumns): array
{
    foreach ($integerColumns as $column) {
        $row[$column] = (int) $row[$column];
    }

    return $row;
}
}