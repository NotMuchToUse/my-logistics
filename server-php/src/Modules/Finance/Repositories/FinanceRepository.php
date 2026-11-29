<?php

declare(strict_types=1);

namespace App\Modules\Finance\Repositories;

use PDO;

final class FinanceRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findBranchById(int $branchId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, public_id, code, name, branch_type, is_active
             FROM branches
             WHERE id = :id AND deleted_at IS NULL
             LIMIT 1'
        );
        $stmt->execute([':id' => $branchId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findDriverById(int $driverId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT u.id, u.public_id, u.employee_code, u.full_name, u.phone_masked, u.is_active
             FROM users u
             INNER JOIN user_has_roles uhr ON uhr.user_id = u.id
             INNER JOIN roles r ON r.id = uhr.role_id AND r.code = 'driver'
             WHERE u.id = :id AND u.deleted_at IS NULL
             LIMIT 1"
        );
        $stmt->execute([':id' => $driverId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findCustomerById(int $customerId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, public_id, customer_code, name, phone_masked, customer_type, branch_id
             FROM customers
             WHERE id = :id AND deleted_at IS NULL
             LIMIT 1'
        );
        $stmt->execute([':id' => $customerId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @param array<string, mixed> $query
     * @param array<int, int>|null $allowedBranchIds
     * @return list<array<string, mixed>>
     */
    public function listDriverHoldings(array $query, ?array $allowedBranchIds): array
    {
        $where = ["ct.status = 'driver_holding'", 's.deleted_at IS NULL'];
        $params = [];

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return [];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":abh_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = 's.current_branch_id IN (' . implode(', ', $ph) . ')';
        }

        if ($query['branch_id'] !== null) {
            $where[] = 's.current_branch_id = :branch_id';
            $params[':branch_id'] = $query['branch_id'];
        }
        if ($query['driver_id'] !== null) {
            $where[] = 'ct.driver_id = :driver_id';
            $params[':driver_id'] = $query['driver_id'];
        }
        if ($query['tracking_code'] !== null) {
            $where[] = 's.tracking_code LIKE :tracking_code';
            $params[':tracking_code'] = '%' . $query['tracking_code'] . '%';
        }

        $sql = 'SELECT ct.id AS cod_id, ct.shipment_id, ct.driver_id, ct.cod_amount, ct.collected_amount,
                       ct.collected_at, ct.status, ct.collection_id,
                       s.public_id AS shipment_public_id, s.tracking_code, s.current_branch_id,
                       s.recipient_name, s.recipient_phone_masked, s.delivered_at,
                       b.code AS branch_code, b.name AS branch_name,
                       u.employee_code AS driver_code, u.full_name AS driver_name, u.phone_masked AS driver_phone_masked
                FROM cod_transactions ct
                INNER JOIN shipments s ON s.id = ct.shipment_id
                LEFT JOIN branches b ON b.id = s.current_branch_id
                LEFT JOIN users u ON u.id = ct.driver_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY ct.driver_id ASC, ct.id DESC
                LIMIT 500';

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginateCashCollections(array $filters, ?array $allowedBranchIds): array
    {
        $where = ['1 = 1'];
        $params = [];

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return ['items' => [], 'total' => 0];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":acc_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = 'cc.branch_id IN (' . implode(', ', $ph) . ')';
        }

        if ($filters['branch_id'] !== null) {
            $where[] = 'cc.branch_id = :branch_id';
            $params[':branch_id'] = $filters['branch_id'];
        }
        if ($filters['driver_id'] !== null) {
            $where[] = 'cc.driver_id = :driver_id';
            $params[':driver_id'] = $filters['driver_id'];
        }
        if ($filters['status'] !== null) {
            $where[] = 'cc.status = :status';
            $params[':status'] = $filters['status'];
        }
        if ($filters['collection_code'] !== null) {
            $where[] = 'cc.collection_code = :collection_code';
            $params[':collection_code'] = $filters['collection_code'];
        }
        if ($filters['from'] !== null) {
            $where[] = 'cc.created_at >= :from_dt';
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = 'cc.created_at <= :to_dt';
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM cash_collections cc WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $sql = "SELECT cc.*, b.code AS branch_code, b.name AS branch_name,
                       du.employee_code AS driver_code, du.full_name AS driver_name, du.phone_masked AS driver_phone_masked,
                       cu.full_name AS created_by_name, lu.full_name AS locked_by_name, cau.full_name AS cancelled_by_name
                FROM cash_collections cc
                INNER JOIN branches b ON b.id = cc.branch_id
                LEFT JOIN users du ON du.id = cc.driver_id
                LEFT JOIN users cu ON cu.id = cc.created_by
                LEFT JOIN users lu ON lu.id = cc.locked_by
                LEFT JOIN users cau ON cau.id = cc.cancelled_by
                WHERE {$whereSql}
                ORDER BY cc.id DESC
                LIMIT :limit OFFSET :offset";

        $stmt = $this->pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $filters['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return [
            'items' => $stmt->fetchAll(PDO::FETCH_ASSOC),
            'total' => $total,
        ];
    }

    /**
     * @param array<string, mixed> $data
     */
    public function insertCashCollection(array $data): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO cash_collections (
                public_id, collection_code, branch_id, driver_id, shipment_count, total_amount,
                status, note, version, created_by, updated_by, created_at, updated_at
            ) VALUES (
                :public_id, :collection_code, :branch_id, :driver_id, 0, 0,
                :status, :note, 1, :created_by, :updated_by, NOW(), NOW()
            )'
        );
        $stmt->execute([
            ':public_id' => $data['public_id'],
            ':collection_code' => $data['collection_code'],
            ':branch_id' => $data['branch_id'],
            ':driver_id' => $data['driver_id'],
            ':status' => $data['status'] ?? 'draft',
            ':note' => $data['note'],
            ':created_by' => $data['created_by'],
            ':updated_by' => $data['created_by'],
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findCashCollectionByPublicId(string $publicId, bool $forUpdate = false): ?array
    {
        $sql = 'SELECT cc.*, b.code AS branch_code, b.name AS branch_name,
                       du.employee_code AS driver_code, du.full_name AS driver_name, du.phone_masked AS driver_phone_masked,
                       cu.full_name AS created_by_name, lu.full_name AS locked_by_name, cau.full_name AS cancelled_by_name
                FROM cash_collections cc
                INNER JOIN branches b ON b.id = cc.branch_id
                LEFT JOIN users du ON du.id = cc.driver_id
                LEFT JOIN users cu ON cu.id = cc.created_by
                LEFT JOIN users lu ON lu.id = cc.locked_by
                LEFT JOIN users cau ON cau.id = cc.cancelled_by
                WHERE cc.public_id = :public_id
                LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : '');

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':public_id' => $publicId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findCodTransactionByIdOrTracking(int $codId, ?string $trackingCode, bool $forUpdate = false): ?array
    {
        $where = [];
        $params = [];

        if ($codId > 0) {
            $where[] = 'ct.id = :cod_id';
            $params[':cod_id'] = $codId;
        }
        if ($trackingCode !== null && $trackingCode !== '') {
            $where[] = 's.tracking_code = :tracking_code';
            $params[':tracking_code'] = $trackingCode;
        }
        if ($where === []) {
            return null;
        }

        $sql = 'SELECT ct.*, s.public_id AS shipment_public_id, s.tracking_code, s.current_branch_id,
                       s.recipient_name, s.recipient_phone_masked, s.delivered_at
                FROM cod_transactions ct
                INNER JOIN shipments s ON s.id = ct.shipment_id
                WHERE (' . implode(' OR ', $where) . ') AND s.deleted_at IS NULL
                LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : '');

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    public function attachCodToDraftCollection(int $codId, int $collectionId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE cod_transactions
             SET collection_id = :collection_id,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id'
        );
        $stmt->execute([
            ':collection_id' => $collectionId,
            ':updated_by' => $updatedBy,
            ':id' => $codId,
        ]);
    }

    public function detachCodFromCollection(int $codId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE cod_transactions
             SET collection_id = NULL,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id'
        );
        $stmt->execute([
            ':updated_by' => $updatedBy,
            ':id' => $codId,
        ]);
    }

    public function releaseDraftCollectionItems(int $collectionId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE cod_transactions
             SET collection_id = NULL,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE collection_id = :collection_id'
        );
        $stmt->execute([
            ':collection_id' => $collectionId,
            ':updated_by' => $updatedBy,
        ]);
    }

    public function recalculateCashCollectionTotals(int $collectionId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE cash_collections cc
             SET shipment_count = (
                     SELECT COUNT(*) FROM cod_transactions ct WHERE ct.collection_id = cc.id
                 ),
                 total_amount = (
                     SELECT COALESCE(SUM(COALESCE(ct.collected_amount, ct.cod_amount)), 0)
                     FROM cod_transactions ct WHERE ct.collection_id = cc.id
                 ),
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE cc.id = :id'
        );
        $stmt->execute([
            ':updated_by' => $updatedBy,
            ':id' => $collectionId,
        ]);
    }

    public function bumpCashCollectionVersion(int $collectionId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE cash_collections
             SET version = version + 1,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id'
        );
        $stmt->execute([
            ':updated_by' => $updatedBy,
            ':id' => $collectionId,
        ]);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listCodTransactionsByCollectionId(int $collectionId, bool $forUpdate = false): array
    {
        $sql = 'SELECT ct.*, s.public_id AS shipment_public_id, s.tracking_code,
                       s.current_branch_id, s.recipient_name, s.recipient_phone_masked, s.delivered_at
                FROM cod_transactions ct
                INNER JOIN shipments s ON s.id = ct.shipment_id
                WHERE ct.collection_id = :collection_id
                ORDER BY ct.id ASC' . ($forUpdate ? ' FOR UPDATE' : '');

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':collection_id' => $collectionId]);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function markCodCollectedByBranch(int $codId, int $collectionId, float $amount, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cod_transactions
             SET collection_id = :collection_id,
                 collected_amount = :collected_amount,
                 collected_at = NOW(),
                 status = 'collected_by_branch',
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id"
        );
        $stmt->execute([
            ':collection_id' => $collectionId,
            ':collected_amount' => $amount,
            ':updated_by' => $updatedBy,
            ':id' => $codId,
        ]);
    }

    public function lockCashCollection(int $collectionId, int $lockedBy, ?string $note): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cash_collections
             SET status = 'locked',
                 locked_by = :locked_by,
                 locked_at = NOW(),
                 note = COALESCE(:note, note),
                 version = version + 1,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id"
        );
        $stmt->execute([
            ':locked_by' => $lockedBy,
            ':note' => $note,
            ':updated_by' => $lockedBy,
            ':id' => $collectionId,
        ]);
    }

    public function cancelCashCollection(int $collectionId, int $cancelledBy, string $cancelReason): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cash_collections
             SET status = 'cancelled',
                 cancelled_by = :cancelled_by,
                 cancelled_at = NOW(),
                 cancel_reason = :cancel_reason,
                 version = version + 1,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id"
        );
        $stmt->execute([
            ':cancelled_by' => $cancelledBy,
            ':cancel_reason' => $cancelReason,
            ':updated_by' => $cancelledBy,
            ':id' => $collectionId,
        ]);
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginateRemittances(array $filters, ?array $allowedBranchIds): array
    {
        $where = ['1 = 1'];
        $params = [];

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return ['items' => [], 'total' => 0];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":arm_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = 'cr.source_branch_id IN (' . implode(', ', $ph) . ')';
        }

        if ($filters['source_branch_id'] !== null) {
            $where[] = 'cr.source_branch_id = :source_branch_id';
            $params[':source_branch_id'] = $filters['source_branch_id'];
        }
        if ($filters['status'] !== null) {
            $where[] = 'cr.status = :status';
            $params[':status'] = $filters['status'];
        }
        if ($filters['remittance_code'] !== null) {
            $where[] = 'cr.remittance_code = :remittance_code';
            $params[':remittance_code'] = $filters['remittance_code'];
        }
        if ($filters['from'] !== null) {
            $where[] = 'cr.created_at >= :from_dt';
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = 'cr.created_at <= :to_dt';
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM cash_remittances cr WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $sql = "SELECT cr.*, sb.code AS source_branch_code, sb.name AS source_branch_name,
                       tb.code AS target_branch_code, tb.name AS target_branch_name,
                       cu.full_name AS created_by_name, vu.full_name AS verified_by_name
                FROM cash_remittances cr
                INNER JOIN branches sb ON sb.id = cr.source_branch_id
                LEFT JOIN branches tb ON tb.id = cr.target_branch_id
                LEFT JOIN users cu ON cu.id = cr.created_by
                LEFT JOIN users vu ON vu.id = cr.verified_by
                WHERE {$whereSql}
                ORDER BY cr.id DESC
                LIMIT :limit OFFSET :offset";

        $stmt = $this->pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $filters['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return [
            'items' => $stmt->fetchAll(PDO::FETCH_ASSOC),
            'total' => $total,
        ];
    }

    /**
     * @param array<string, mixed> $data
     */
    public function insertRemittance(array $data): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO cash_remittances (
                public_id, remittance_code, source_branch_id, target_branch_id,
                collection_count, shipment_count, total_amount, transfer_method,
                bank_name, bank_account_no, bank_reference_no, receipt_image_url,
                status, note, version, created_by, updated_by, created_at, updated_at
            ) VALUES (
                :public_id, :remittance_code, :source_branch_id, :target_branch_id,
                :collection_count, :shipment_count, :total_amount, :transfer_method,
                :bank_name, :bank_account_no, :bank_reference_no, :receipt_image_url,
                :status, :note, 1, :created_by, :updated_by, NOW(), NOW()
            )'
        );
        $stmt->execute([
            ':public_id' => $data['public_id'],
            ':remittance_code' => $data['remittance_code'],
            ':source_branch_id' => $data['source_branch_id'],
            ':target_branch_id' => $data['target_branch_id'],
            ':collection_count' => $data['collection_count'],
            ':shipment_count' => $data['shipment_count'],
            ':total_amount' => $data['total_amount'],
            ':transfer_method' => $data['transfer_method'],
            ':bank_name' => $data['bank_name'],
            ':bank_account_no' => $data['bank_account_no'],
            ':bank_reference_no' => $data['bank_reference_no'],
            ':receipt_image_url' => $data['receipt_image_url'],
            ':status' => $data['status'] ?? 'draft',
            ':note' => $data['note'],
            ':created_by' => $data['created_by'],
            ':updated_by' => $data['created_by'],
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    public function insertRemittanceItem(int $remittanceId, int $collectionId, float $amount): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO cash_remittance_items (remittance_id, collection_id, amount, created_at)
             VALUES (:remittance_id, :collection_id, :amount, NOW())'
        );
        $stmt->execute([
            ':remittance_id' => $remittanceId,
            ':collection_id' => $collectionId,
            ':amount' => $amount,
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    public function hasActiveRemittanceForCollection(int $collectionId, ?int $excludeRemittanceId = null): bool
    {
        $sql = "SELECT 1
                FROM cash_remittance_items cri
                INNER JOIN cash_remittances cr ON cr.id = cri.remittance_id
                WHERE cri.collection_id = :collection_id
                  AND cr.status IN ('draft', 'submitted', 'verified')";
        $params = [':collection_id' => $collectionId];

        if ($excludeRemittanceId !== null) {
            $sql .= ' AND cr.id <> :exclude_id';
            $params[':exclude_id'] = $excludeRemittanceId;
        }

        $sql .= ' LIMIT 1';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchColumn() !== false;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findRemittanceByPublicId(string $publicId, bool $forUpdate = false): ?array
    {
        $sql = 'SELECT cr.*, sb.code AS source_branch_code, sb.name AS source_branch_name,
                       tb.code AS target_branch_code, tb.name AS target_branch_name,
                       cu.full_name AS created_by_name, vu.full_name AS verified_by_name
                FROM cash_remittances cr
                INNER JOIN branches sb ON sb.id = cr.source_branch_id
                LEFT JOIN branches tb ON tb.id = cr.target_branch_id
                LEFT JOIN users cu ON cu.id = cr.created_by
                LEFT JOIN users vu ON vu.id = cr.verified_by
                WHERE cr.public_id = :public_id
                LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : '');

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':public_id' => $publicId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listRemittanceItems(int $remittanceId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT cri.id, cri.remittance_id, cri.collection_id, cri.amount,
                    cc.public_id AS collection_public_id, cc.collection_code, cc.driver_id,
                    cc.shipment_count, cc.total_amount AS collection_total_amount, cc.status AS collection_status,
                    du.full_name AS driver_name
             FROM cash_remittance_items cri
             INNER JOIN cash_collections cc ON cc.id = cri.collection_id
             LEFT JOIN users du ON du.id = cc.driver_id
             WHERE cri.remittance_id = :remittance_id
             ORDER BY cri.id ASC'
        );
        $stmt->execute([':remittance_id' => $remittanceId]);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function updateRemittanceStatus(
        int $remittanceId,
        string $status,
        int $updatedBy,
        ?string $note = null,
        ?string $rejectReason = null,
        bool $markVerified = false,
        bool $markSubmitted = false,
    ): void {
        $extras = [];
        $params = [
            ':status' => $status,
            ':note' => $note,
            ':updated_by' => $updatedBy,
            ':id' => $remittanceId,
        ];

        if ($markSubmitted) {
            $extras[] = 'submitted_at = NOW()';
        }
        if ($markVerified) {
            $extras[] = 'verified_by = :verified_by';
            $extras[] = 'verified_at = NOW()';
            $params[':verified_by'] = $updatedBy;
        }
        if ($rejectReason !== null) {
            $extras[] = 'reject_reason = :reject_reason';
            $extras[] = 'rejected_at = NOW()';
            $params[':reject_reason'] = $rejectReason;
        }

        $extraSql = $extras !== [] ? ', ' . implode(', ', $extras) : '';
        $stmt = $this->pdo->prepare(
            "UPDATE cash_remittances
             SET status = :status,
                 note = COALESCE(:note, note),
                 version = version + 1,
                 updated_by = :updated_by,
                 updated_at = NOW(){$extraSql}
             WHERE id = :id"
        );
        $stmt->execute($params);
    }

    public function markCodRemittedToHqByCollection(int $collectionId, int $remittanceId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cod_transactions
             SET remittance_id = :remittance_id,
                 remitted_at = NOW(),
                 status = 'remitted_to_hq',
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE collection_id = :collection_id"
        );
        $stmt->execute([
            ':remittance_id' => $remittanceId,
            ':collection_id' => $collectionId,
            ':updated_by' => $updatedBy,
        ]);
    }

    public function unlockCollectionAfterRejectedRemittance(int $collectionId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cash_collections
             SET status = 'unlocked',
                 version = version + 1,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id"
        );
        $stmt->execute([
            ':updated_by' => $updatedBy,
            ':id' => $collectionId,
        ]);
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginateCustomerInvoices(array $filters, ?array $allowedBranchIds): array
    {
        $where = ['1 = 1'];
        $params = [];

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return ['items' => [], 'total' => 0];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":aci_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = 'c.branch_id IN (' . implode(', ', $ph) . ')';
        }

        if ($filters['customer_id'] !== null) {
            $where[] = 'ci.customer_id = :customer_id';
            $params[':customer_id'] = $filters['customer_id'];
        }
        if ($filters['status'] !== null) {
            $where[] = 'ci.status = :status';
            $params[':status'] = $filters['status'];
        }
        if ($filters['invoice_code'] !== null) {
            $where[] = 'ci.invoice_code = :invoice_code';
            $params[':invoice_code'] = $filters['invoice_code'];
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare(
            "SELECT COUNT(*)
             FROM customer_invoices ci
             INNER JOIN customers c ON c.id = ci.customer_id
             WHERE {$whereSql}"
        );
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $sql = "SELECT ci.*, c.customer_code, c.name AS customer_name, c.phone_masked AS customer_phone_masked,
                       su.full_name AS settled_by_name
                FROM customer_invoices ci
                INNER JOIN customers c ON c.id = ci.customer_id
                LEFT JOIN users su ON su.id = ci.settled_by
                WHERE {$whereSql}
                ORDER BY ci.id DESC
                LIMIT :limit OFFSET :offset";

        $stmt = $this->pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $filters['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return [
            'items' => $stmt->fetchAll(PDO::FETCH_ASSOC),
            'total' => $total,
        ];
    }

    /**
     * @param array<string, mixed> $data
     */
    public function insertCustomerInvoice(array $data): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO customer_invoices (
                public_id, invoice_code, customer_id, billing_period_start, billing_period_end,
                due_date, direction, total_freight_ngtts, total_cod_collected,
                compensation_offset_amount, net_payable_amount, status, note,
                version, created_by, updated_by, created_at, updated_at
            ) VALUES (
                :public_id, :invoice_code, :customer_id, :billing_period_start, :billing_period_end,
                :due_date, :direction, :total_freight_ngtts, :total_cod_collected,
                :compensation_offset_amount, :net_payable_amount, :status, :note,
                1, :created_by, :updated_by, NOW(), NOW()
            )'
        );
        $stmt->execute([
            ':public_id' => $data['public_id'],
            ':invoice_code' => $data['invoice_code'],
            ':customer_id' => $data['customer_id'],
            ':billing_period_start' => $data['billing_period_start'],
            ':billing_period_end' => $data['billing_period_end'],
            ':due_date' => $data['due_date'],
            ':direction' => $data['direction'],
            ':total_freight_ngtts' => $data['total_freight_ngtts'],
            ':total_cod_collected' => $data['total_cod_collected'],
            ':compensation_offset_amount' => $data['compensation_offset_amount'],
            ':net_payable_amount' => $data['net_payable_amount'],
            ':status' => $data['status'] ?? 'issued',
            ':note' => $data['note'],
            ':created_by' => $data['created_by'],
            ':updated_by' => $data['created_by'],
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    /**
     * @param array<string, mixed> $item
     */
    public function insertCustomerInvoiceItem(int $invoiceId, array $item): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO customer_invoice_items (
                invoice_id, shipment_id, cod_transaction_id, freight_amount, cod_amount, net_amount, created_at
            ) VALUES (
                :invoice_id, :shipment_id, :cod_transaction_id, :freight_amount, :cod_amount, :net_amount, NOW()
            )'
        );
        $stmt->execute([
            ':invoice_id' => $invoiceId,
            ':shipment_id' => $item['shipment_id'],
            ':cod_transaction_id' => $item['cod_transaction_id'] ?? null,
            ':freight_amount' => $item['freight_amount'],
            ':cod_amount' => $item['cod_amount'],
            ':net_amount' => $item['net_amount'],
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function findEligibleShipmentsForCustomerInvoice(int $customerId, string $fromDate, string $toDate): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT s.id AS shipment_id, s.tracking_code, s.status AS shipment_status,
                    COALESCE(s.freight_fee, s.total_fee, 0) AS freight_amount,
                    COALESCE(ct.id, NULL) AS cod_transaction_id,
                    COALESCE(ct.collected_amount, ct.cod_amount, s.cod_amount, 0) AS cod_amount,
                    ct.status AS cod_status
             FROM shipments s
             LEFT JOIN cod_transactions ct ON ct.shipment_id = s.id
             WHERE s.customer_id = :customer_id
               AND s.deleted_at IS NULL
               AND s.status IN ('delivered', 'returned')
               AND DATE(COALESCE(s.delivered_at, s.updated_at, s.created_at)) BETWEEN :from_date AND :to_date
               AND NOT EXISTS (
                   SELECT 1 FROM customer_invoice_items cii
                   INNER JOIN customer_invoices ci ON ci.id = cii.invoice_id
                   WHERE cii.shipment_id = s.id AND ci.status <> 'cancelled'
               )
             ORDER BY s.id ASC"
        );
        $stmt->execute([
            ':customer_id' => $customerId,
            ':from_date' => $fromDate,
            ':to_date' => $toDate,
        ]);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findCustomerInvoiceByPublicId(string $publicId, bool $forUpdate = false): ?array
    {
        $sql = 'SELECT ci.*, c.customer_code, c.name AS customer_name, c.phone_masked AS customer_phone_masked,
                       c.branch_id AS customer_branch_id, su.full_name AS settled_by_name
                FROM customer_invoices ci
                INNER JOIN customers c ON c.id = ci.customer_id
                LEFT JOIN users su ON su.id = ci.settled_by
                WHERE ci.public_id = :public_id
                LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : '');

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':public_id' => $publicId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listCustomerInvoiceItems(int $invoiceId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT cii.*, s.tracking_code, s.status AS shipment_status
             FROM customer_invoice_items cii
             INNER JOIN shipments s ON s.id = cii.shipment_id
             WHERE cii.invoice_id = :invoice_id
             ORDER BY cii.id ASC'
        );
        $stmt->execute([':invoice_id' => $invoiceId]);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function settleCustomerInvoice(int $invoiceId, int $settledBy, ?string $paymentReference): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE customer_invoices
             SET status = 'settled',
                 settled_by = :settled_by,
                 settled_at = NOW(),
                 payment_reference = COALESCE(:payment_reference, payment_reference),
                 version = version + 1,
                 updated_by = :updated_by,
                 updated_at = NOW()
             WHERE id = :id"
        );
        $stmt->execute([
            ':settled_by' => $settledBy,
            ':payment_reference' => $paymentReference,
            ':updated_by' => $settledBy,
            ':id' => $invoiceId,
        ]);
    }

    public function markInvoiceCodTransactionsSettled(int $invoiceId, int $updatedBy): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cod_transactions ct
             INNER JOIN customer_invoice_items cii ON cii.cod_transaction_id = ct.id
             SET ct.customer_invoice_id = :invoice_id,
                 ct.settled_to_customer_at = NOW(),
                 ct.status = 'settled_to_customer',
                 ct.updated_by = :updated_by,
                 ct.updated_at = NOW()
             WHERE cii.invoice_id = :invoice_id_where AND cii.cod_transaction_id IS NOT NULL"
        );
        $stmt->execute([
            ':invoice_id' => $invoiceId,
            ':updated_by' => $updatedBy,
            ':invoice_id_where' => $invoiceId,
        ]);
    }

    /**
     * @param array<string, mixed>|null $oldValues
     * @param array<string, mixed>|null $newValues
     */
    public function insertAuditLog(
        int $userId,
        ?int $branchId,
        string $action,
        string $tableName,
        int $recordId,
        ?array $oldValues,
        ?array $newValues,
        ?string $ipAddress,
        ?string $userAgent,
    ): void {
        $stmt = $this->pdo->prepare(
            'INSERT INTO audit_logs (
                user_id, branch_id, action, table_name, record_id,
                old_values, new_values, ip_address, user_agent, created_at
            ) VALUES (
                :user_id, :branch_id, :action, :table_name, :record_id,
                :old_values, :new_values, :ip_address, :user_agent, NOW()
            )'
        );
        $stmt->execute([
            ':user_id' => $userId,
            ':branch_id' => $branchId,
            ':action' => $action,
            ':table_name' => $tableName,
            ':record_id' => $recordId,
            ':old_values' => $oldValues !== null ? json_encode($oldValues, JSON_UNESCAPED_UNICODE) : null,
            ':new_values' => $newValues !== null ? json_encode($newValues, JSON_UNESCAPED_UNICODE) : null,
            ':ip_address' => $ipAddress ?: '127.0.0.1',
            ':user_agent' => $userAgent !== null ? mb_substr($userAgent, 0, 500) : null,
        ]);
    }
}