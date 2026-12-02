<?php

declare(strict_types=1);

namespace App\Modules\Shipment\Repositories;

use App\Core\ApiException;
use PDO;

final class TrackingRangeRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function allocateNext(int $branchId): string
    {
        if (!$this->pdo->inTransaction()) {
            throw new ApiException('500_INTERNAL_ERROR', 'Cấp mã vận đơn cần được thực hiện trong transaction.');
        }

        $statement = $this->pdo->prepare(
            "SELECT id, prefix, range_start, current_number, range_end
             FROM tracking_number_ranges
             WHERE branch_id = :branch_id
               AND status = 'active'
             ORDER BY id ASC
             LIMIT 1
             FOR UPDATE",
        );
        $statement->execute([':branch_id' => $branchId]);
        $range = $statement->fetch(PDO::FETCH_ASSOC);

        if ($range === false) {
            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Chi nhánh chưa được cấp dải mã vận đơn đang hoạt động.',
                ['tracking_code' => ['Không tìm thấy dải mã phù hợp.']],
            );
        }

        $currentNumber = (string) $range['current_number'];
        $rangeStart = (string) $range['range_start'];
        $rangeEnd = (string) $range['range_end'];
        if (self::compareUnsignedIntegers($currentNumber, $rangeEnd) >= 0) {
            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Dải mã vận đơn của chi nhánh đã được sử dụng hết.',
                ['tracking_code' => ['Không còn mã vận đơn khả dụng.']],
            );
        }

        $nextNumber = self::incrementUnsignedInteger($currentNumber);
        if (self::compareUnsignedIntegers($nextNumber, $rangeStart) < 0) {
            $nextNumber = $rangeStart;
        }
        $updateStatement = $this->pdo->prepare(
            'UPDATE tracking_number_ranges
             SET current_number = :current_number,
                 status = :status,
                 updated_at = NOW()
             WHERE id = :id AND current_number = :previous_number',
        );
        $updateStatement->execute([
            ':current_number' => $nextNumber,
            ':status' => self::compareUnsignedIntegers($nextNumber, $rangeEnd) >= 0 ? 'exhausted' : 'active',
            ':id' => (int) $range['id'],
            ':previous_number' => $currentNumber,
        ]);

        if ($updateStatement->rowCount() !== 1) {
            throw new ApiException('409_VERSION_CONFLICT', 'Dải mã vận đơn vừa được cập nhật, vui lòng thử lại.');
        }

        return (string) $range['prefix'] . str_pad((string) $nextNumber, 8, '0', STR_PAD_LEFT);
    }

    /**
     * @param array<int, int> $allowedBranchIds
     * @return list<array<string, mixed>>
     */
    public function listManagementRanges(bool $isHqAll, array $allowedBranchIds): array
    {
        if ($isHqAll) {
            $statement = $this->pdo->query(
                'SELECT id, branch_id, prefix, range_start, range_end, current_number, status, created_at, updated_at
                 FROM tracking_number_ranges
                 ORDER BY branch_id ASC, prefix ASC, range_start ASC',
            );
        } elseif ($allowedBranchIds === []) {
            return [];
        } else {
            $placeholders = [];
            $parameters = [];
            foreach (array_values(array_unique($allowedBranchIds)) as $index => $branchId) {
                $placeholder = ':branch_' . $index;
                $placeholders[] = $placeholder;
                $parameters[$placeholder] = $branchId;
            }
            $statement = $this->pdo->prepare(
                'SELECT id, branch_id, prefix, range_start, range_end, current_number, status, created_at, updated_at
                 FROM tracking_number_ranges
                 WHERE branch_id IN (' . implode(', ', $placeholders) . ')
                 ORDER BY branch_id ASC, prefix ASC, range_start ASC',
            );
            $statement->execute($parameters);
        }

        return array_map($this->formatManagementRange(...), $statement->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * @param array{prefix: string, start_number: string, end_number: string, branch_id: int} $input
     * @return array<string, mixed>
     */
    public function saveManagementRange(array $input, ?int $id): array
    {
        $this->assertNoRangeOverlap($input, $id);

        if ($id === null) {
            $statement = $this->pdo->prepare(
                "INSERT INTO tracking_number_ranges
                    (branch_id, prefix, range_start, range_end, current_number, status, created_at, updated_at)
                 VALUES
                    (:branch_id, :prefix, :range_start, :range_end, :current_number, :status, NOW(), NOW())",
            );
            $statement->execute([
                ':branch_id' => $input['branch_id'],
                ':prefix' => strtoupper(trim($input['prefix'])),
                ':range_start' => $input['start_number'],
                ':range_end' => $input['end_number'],
                ':current_number' => $input['start_number'],
                ':status' => self::compareUnsignedIntegers($input['start_number'], $input['end_number']) >= 0
                    ? 'exhausted'
                    : 'active',
            ]);
            $id = (int) $this->pdo->lastInsertId();
        } else {
            $existing = $this->findManagementRange($id, true);
            if ($existing === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy dải mã vận đơn.');
            }
            if (!in_array((string) $existing['status'], ['active'], true)) {
                throw new ApiException('422_VALIDATION_ERROR', 'Chỉ có thể cập nhật dải mã đang hoạt động.');
            }
            $hasIssuedNumbers = self::compareUnsignedIntegers(
                (string) $existing['current_number'],
                (string) $existing['range_start'],
            ) > 0;
            if ($hasIssuedNumbers && (
                strtoupper(trim($input['prefix'])) !== (string) $existing['prefix']
                || self::compareUnsignedIntegers($input['start_number'], (string) $existing['range_start']) !== 0
                || $input['branch_id'] !== (int) $existing['branch_id']
            )) {
                throw new ApiException('422_VALIDATION_ERROR', 'Không thể đổi chi nhánh, tiền tố hoặc số bắt đầu sau khi dải đã cấp mã.');
            }
            if (self::compareUnsignedIntegers($input['end_number'], (string) $existing['current_number']) < 0) {
                throw new ApiException('422_VALIDATION_ERROR', 'Số kết thúc không thể nhỏ hơn số đã cấp.');
            }
            $statement = $this->pdo->prepare(
                'UPDATE tracking_number_ranges
                 SET branch_id = :branch_id,
                     prefix = :prefix,
                     range_start = :range_start,
                     range_end = :range_end,
                     current_number = :current_number,
                     status = :status,
                     updated_at = NOW()
                 WHERE id = :id',
            );
            $statement->execute([
                ':branch_id' => $input['branch_id'],
                ':prefix' => strtoupper(trim($input['prefix'])),
                ':range_start' => $input['start_number'],
                ':range_end' => $input['end_number'],
                ':current_number' => $hasIssuedNumbers
                    ? (string) $existing['current_number']
                    : $input['start_number'],
                ':status' => self::compareUnsignedIntegers(
                    $hasIssuedNumbers ? (string) $existing['current_number'] : $input['start_number'],
                    $input['end_number'],
                ) >= 0 ? 'exhausted' : 'active',
                ':id' => $id,
            ]);
        }

        $saved = $this->findManagementRange($id, false);
        if ($saved === null) {
            throw new ApiException('500_INTERNAL_ERROR', 'Không thể tải lại dải mã vừa lưu.');
        }

        return $this->formatManagementRange($saved);
    }

    /**
     * @return array<string, mixed>
     */
    public function deactivateManagementRange(int $id): array
    {
        $range = $this->findManagementRange($id, true);
        if ($range === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy dải mã vận đơn.');
        }
        if ((string) $range['status'] === 'suspended') {
            throw new ApiException('422_VALIDATION_ERROR', 'Dải mã đã được tạm ngưng.');
        }

        $statement = $this->pdo->prepare(
            "UPDATE tracking_number_ranges SET status = 'suspended', updated_at = NOW() WHERE id = :id",
        );
        $statement->execute([':id' => $id]);
        $updated = $this->findManagementRange($id, false);
        if ($updated === null) {
            throw new ApiException('500_INTERNAL_ERROR', 'Không thể tải lại dải mã vừa cập nhật.');
        }

        return $this->formatManagementRange($updated);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getManagementRange(int $id, bool $forUpdate = false): ?array
    {
        $range = $this->findManagementRange($id, $forUpdate);

        return $range === null ? null : $this->formatManagementRange($range);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function findManagementRange(int $id, bool $forUpdate): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, branch_id, prefix, range_start, range_end, current_number, status, created_at, updated_at
             FROM tracking_number_ranges WHERE id = :id LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : ''),
        );
        $statement->execute([':id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @param array{prefix: string, start_number: string, end_number: string, branch_id: int} $input
     */
    private function assertNoRangeOverlap(array $input, ?int $exceptId): void
    {
        $statement = $this->pdo->prepare(
            "SELECT id
             FROM tracking_number_ranges
             WHERE prefix = :prefix
               AND status = 'active'
               AND (:except_id IS NULL OR id <> :excluded_id)
               AND range_start <= :range_end
               AND range_end >= :range_start
             LIMIT 1",
        );
        $statement->execute([
            ':prefix' => strtoupper(trim($input['prefix'])),
            ':except_id' => $exceptId,
            ':excluded_id' => $exceptId,
            ':range_end' => $input['end_number'],
            ':range_start' => $input['start_number'],
        ]);
        if ($statement->fetchColumn() !== false) {
            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Khoảng số giao với một dải đang hoạt động có cùng tiền tố.',
                ['start_number' => ['Khoảng số bị trùng.']],
            );
        }
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatManagementRange(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'branch_id' => (int) $row['branch_id'],
            'prefix' => (string) $row['prefix'],
            'start_number' => (string) $row['range_start'],
            'end_number' => (string) $row['range_end'],
            'current_number' => (string) $row['current_number'],
            'status' => (string) $row['status'],
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ];
    }

    private static function compareUnsignedIntegers(string $left, string $right): int
    {
        $left = ltrim($left, '0');
        $right = ltrim($right, '0');
        $left = $left === '' ? '0' : $left;
        $right = $right === '' ? '0' : $right;
        if (strlen($left) !== strlen($right)) {
            return strlen($left) <=> strlen($right);
        }

        return strcmp($left, $right) <=> 0;
    }

    private static function incrementUnsignedInteger(string $value): string
    {
        $digits = str_split($value);
        for ($index = count($digits) - 1; $index >= 0; $index--) {
            if ($digits[$index] !== '9') {
                $digits[$index] = (string) ((int) $digits[$index] + 1);
                return implode('', $digits);
            }
            $digits[$index] = '0';
        }

        return '1' . implode('', $digits);
    }

}
