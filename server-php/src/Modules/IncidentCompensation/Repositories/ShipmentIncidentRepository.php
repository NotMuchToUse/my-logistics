<?php

declare(strict_types=1);

namespace App\Modules\IncidentCompensation\Repositories;

use App\Core\ApiException;
use App\Core\BaseRepository;
use App\Core\ScopeGuard;
use PDO;

final class ShipmentIncidentRepository extends BaseRepository
{
    /**
     * @return list<string>
     */
    private function getTableColumns(string $table): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT COLUMN_NAME
             FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = :tbl'
        );
        $stmt->execute([':tbl' => $table]);
        $cols = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $col = $row['COLUMN_NAME'] ?? $row['column_name'] ?? null;
            if ($col !== null) {
                $cols[] = (string) $col;
            }
        }
        return $cols;
    }

    private function tableExists(string $table): bool
    {
        $stmt = $this->pdo->prepare(
            'SELECT 1
             FROM information_schema.tables
             WHERE table_schema = DATABASE() AND table_name = :tbl
             LIMIT 1'
        );
        $stmt->execute([':tbl' => $table]);
        return $stmt->fetchColumn() !== false;
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array{
     *   branches: array<int, array<string, mixed>>,
     *   shipments: array<int, array<string, mixed>>,
     *   staff: array<int, array<string, mixed>>
     * }
     */
    public function getIncidentOptions(array $scopeContext): array
    {
        $isSystemWide = (bool) ($scopeContext['is_system_wide'] ?? $scopeContext['is_system_scope'] ?? false)
            || (($scopeContext['scope_type'] ?? '') === 'system');
        $activeBranchId = (int) ($scopeContext['active_branch_id'] ?? $scopeContext['branch_id'] ?? 0);
        $rawAllowed = $scopeContext['allowed_branch_ids'] ?? $scopeContext['branch_ids'] ?? [];
        $allowedBranchIds = is_array($rawAllowed)
            ? array_values(array_unique(array_filter(array_map('intval', $rawAllowed), static fn(int $id): bool => $id > 0)))
            : [];

        $branchCols = $this->getTableColumns('branches');
        $branchNameCol = null;
        foreach (['name', 'branch_name', 'title', 'code'] as $candidate) {
            if (in_array($candidate, $branchCols, true)) {
                $branchNameCol = $candidate;
                break;
            }
        }
        $branchSelect = $branchNameCol !== null ? "id, `{$branchNameCol}` AS b_name" : 'id';

        if ($isSystemWide && $activeBranchId <= 0) {
            $branchStmt = $this->pdo->query("SELECT {$branchSelect} FROM branches ORDER BY id ASC");
            $branchRows = $branchStmt !== false ? $branchStmt->fetchAll(PDO::FETCH_ASSOC) : [];
        } elseif ($activeBranchId > 0) {
            $branchStmt = $this->pdo->prepare("SELECT {$branchSelect} FROM branches WHERE id = :id ORDER BY id ASC");
            $branchStmt->execute([':id' => $activeBranchId]);
            $branchRows = $branchStmt->fetchAll(PDO::FETCH_ASSOC);
        } elseif ($allowedBranchIds !== []) {
            $placeholders = implode(',', array_fill(0, count($allowedBranchIds), '?'));
            $branchStmt = $this->pdo->prepare("SELECT {$branchSelect} FROM branches WHERE id IN ({$placeholders}) ORDER BY id ASC");
            $branchStmt->execute($allowedBranchIds);
            $branchRows = $branchStmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            $branchStmt = $this->pdo->query("SELECT {$branchSelect} FROM branches ORDER BY id ASC");
            $branchRows = $branchStmt !== false ? $branchStmt->fetchAll(PDO::FETCH_ASSOC) : [];
        }

        $branches = [];
        foreach ($branchRows as $row) {
            $bId = (int) $row['id'];
            $bName = trim((string) ($row['b_name'] ?? ''));
            $branches[] = [
                'id' => $bId,
                'name' => $bName !== '' ? $bName : "Chi nhánh #{$bId}",
            ];
        }

        $shipmentCols = $this->getTableColumns('shipments');
        $hasCurrentBranch = in_array('current_branch_id', $shipmentCols, true);
        $hasOriginBranch = in_array('origin_branch_id', $shipmentCols, true);
        $trackingCol = in_array('tracking_code', $shipmentCols, true) ? 'tracking_code' : (in_array('code', $shipmentCols, true) ? 'code' : null);

        $shipments = [];
        if ($trackingCol !== null) {
            $selectCols = ['s.id', "s.`{$trackingCol}` AS tracking_code"];
            if ($hasCurrentBranch) {
                $selectCols[] = 's.current_branch_id';
            }
            if ($hasOriginBranch) {
                $selectCols[] = 's.origin_branch_id';
            }
            if (in_array('recipient_name', $shipmentCols, true)) {
                $selectCols[] = 's.recipient_name';
            }
            foreach (['parcel_count', 'package_count', 'total_packages', 'quantity'] as $candidate) {
                if (in_array($candidate, $shipmentCols, true)) {
                    $selectCols[] = "s.`{$candidate}` AS pkg_count";
                    break;
                }
            }

            $whereParts = ['1 = 1'];
            if (!$isSystemWide || $activeBranchId > 0) {
                $targetIds = $activeBranchId > 0 ? [$activeBranchId] : $allowedBranchIds;
                if ($targetIds !== [] && ($hasCurrentBranch || $hasOriginBranch)) {
                    $inList = implode(',', array_map('intval', $targetIds));
                    $branchChecks = [];
                    if ($hasCurrentBranch) {
                        $branchChecks[] = "s.current_branch_id IN ({$inList})";
                    }
                    if ($hasOriginBranch) {
                        $branchChecks[] = "s.origin_branch_id IN ({$inList})";
                    }
                    $whereParts[] = '(' . implode(' OR ', $branchChecks) . ')';
                }
            }
            if (in_array('status', $shipmentCols, true)) {
                $whereParts[] = "s.status NOT IN ('cancelled', 'returned')";
            }

            $shipmentSql = 'SELECT ' . implode(', ', $selectCols) .
                ' FROM shipments s WHERE ' . implode(' AND ', $whereParts) .
                ' ORDER BY s.id DESC LIMIT 500';
            $shipmentStmt = $this->pdo->query($shipmentSql);
            $shipmentRows = $shipmentStmt !== false ? $shipmentStmt->fetchAll(PDO::FETCH_ASSOC) : [];

            $fallbackBranchId = (int) ($branches[0]['id'] ?? 1);
            foreach ($shipmentRows as $row) {
                $branchId = (int) ($row['current_branch_id'] ?? $row['origin_branch_id'] ?? $fallbackBranchId);
                $pkgCount = max(1, (int) ($row['pkg_count'] ?? 1));
                $recipient = trim((string) ($row['recipient_name'] ?? ''));
                if ($recipient === '') {
                    $recipient = 'Khách nhận';
                }
                $shipments[] = [
                    'id' => (int) $row['id'],
                    'branch_id' => $branchId > 0 ? $branchId : $fallbackBranchId,
                    'tracking_code' => (string) ($row['tracking_code'] ?? ''),
                    'parcel_summary' => "{$pkgCount} kiện — {$recipient}",
                ];
            }
        }

        $userCols = $this->getTableColumns('users');
        $hasScopesTable = $this->tableExists('user_branch_scopes');
        $fallbackBranchId = (int) ($branches[0]['id'] ?? 1);
        $defaultBranchId = $activeBranchId > 0 ? $activeBranchId : $fallbackBranchId;

        $userNameCol = null;
        foreach (['full_name', 'name', 'username', 'email'] as $candidate) {
            if (in_array($candidate, $userCols, true)) {
                $userNameCol = $candidate;
                break;
            }
        }

        $userSelect = ['u.id'];
        if ($userNameCol !== null) {
            $userSelect[] = "u.`{$userNameCol}` AS display_name";
        }
        if (in_array('employee_code', $userCols, true)) {
            $userSelect[] = 'u.employee_code';
        }
        $activeFilter = in_array('is_active', $userCols, true) ? 'AND u.is_active = 1' : '';
        $typeFilter = in_array('user_type', $userCols, true) ? "AND u.user_type IN ('staff', 'system_admin')" : '';
        $orderCol = $userNameCol !== null ? "u.`{$userNameCol}` ASC" : 'u.id ASC';

        if ($hasScopesTable) {
            $staffSql = 'SELECT DISTINCT ' . implode(', ', $userSelect) . ', ubs.branch_id AS scope_branch_id' .
                " FROM users u
                  LEFT JOIN user_branch_scopes ubs ON ubs.user_id = u.id
                  WHERE 1 = 1 {$activeFilter} {$typeFilter}
                    AND (:filter_branch_id = 0 OR ubs.branch_id = :match_branch_id OR ubs.branch_id IS NULL)
                  ORDER BY {$orderCol}
                  LIMIT 200";
            $staffStmt = $this->pdo->prepare($staffSql);
            $staffStmt->execute([
                ':filter_branch_id' => $activeBranchId,
                ':match_branch_id' => $activeBranchId,
            ]);
            $staffRows = $staffStmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            if (in_array('branch_id', $userCols, true)) {
                $userSelect[] = 'u.branch_id AS scope_branch_id';
            }
            $staffSql = 'SELECT ' . implode(', ', $userSelect) .
                " FROM users u
                  WHERE 1 = 1 {$activeFilter} {$typeFilter}
                  ORDER BY {$orderCol}
                  LIMIT 200";
            $staffStmt = $this->pdo->query($staffSql);
            $staffRows = $staffStmt !== false ? $staffStmt->fetchAll(PDO::FETCH_ASSOC) : [];
        }

        $staff = [];
        $seenStaffIds = [];
        foreach ($staffRows as $row) {
            $uId = (int) $row['id'];
            if (isset($seenStaffIds[$uId])) {
                continue;
            }
            $seenStaffIds[$uId] = true;
            $empCode = trim((string) ($row['employee_code'] ?? ''));
            if ($empCode === '') {
                $empCode = 'NV' . $uId;
            }
            $uName = trim((string) ($row['display_name'] ?? ''));
            $uBranch = (int) ($row['scope_branch_id'] ?? $defaultBranchId);
            $staff[] = [
                'id' => $uId,
                'branch_id' => $uBranch > 0 ? $uBranch : $defaultBranchId,
                'full_name' => $uName !== '' ? $uName : "Nhân viên #{$uId}",
                'employee_code' => $empCode,
                'eligible' => true,
                'user_type' => 'staff',
            ];
        }

        return [
            'branches' => $branches,
            'shipments' => $shipments,
            'staff' => $staff,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findShipmentForUpdate(string $identifier): ?array
    {
        $identifier = trim($identifier);
        if (ctype_digit($identifier)) {
            $sql = 'SELECT * FROM shipments WHERE id = :id LIMIT 1 FOR UPDATE';
            $params = [':id' => (int) $identifier];
        } elseif (preg_match('/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i', $identifier) === 1) {
            $sql = 'SELECT * FROM shipments WHERE public_id = :public_id LIMIT 1 FOR UPDATE';
            $params = [':public_id' => $identifier];
        } else {
            $sql = 'SELECT * FROM shipments WHERE tracking_code = :tracking_code LIMIT 1 FOR UPDATE';
            $params = [':tracking_code' => $identifier];
        }

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function paginate(array $filters, array $scopeContext): array
    {
        $parameters = [];
        $conditions = ['1 = 1'];
        $conditions[] = ScopeGuard::buildBranchWhereClause($scopeContext, 'si.branch_id', $parameters);

        if (!empty($filters['status'])) {
            $conditions[] = 'si.status = :status';
            $parameters[':status'] = $filters['status'];
        }
        if (!empty($filters['incident_type'])) {
            $conditions[] = 'si.incident_type = :incident_type';
            $parameters[':incident_type'] = $filters['incident_type'];
        }
        if (!empty($filters['severity'])) {
            $conditions[] = 'si.severity = :severity';
            $parameters[':severity'] = $filters['severity'];
        }
        if (!empty($filters['responsible_user_id'])) {
            $conditions[] = 'si.responsible_user_id = :responsible_user_id';
            $parameters[':responsible_user_id'] = (int) $filters['responsible_user_id'];
        }
        if (!empty($filters['tracking_code'])) {
            $conditions[] = '(s.tracking_code LIKE :keyword_tracking OR si.incident_code LIKE :keyword_incident)';
            $keyword = '%' . $filters['tracking_code'] . '%';
            $parameters[':keyword_tracking'] = $keyword;
            $parameters[':keyword_incident'] = $keyword;
        }

        $where = implode(' AND ', $conditions);
        $countStmt = $this->pdo->prepare(
            'SELECT COUNT(*)
             FROM shipment_incidents si
             INNER JOIN shipments s ON s.id = si.shipment_id
             WHERE ' . $where,
        );
        $countStmt->execute($parameters);
        $total = (int) $countStmt->fetchColumn();

        if ($total === 0) {
            return ['items' => [], 'total' => 0];
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = min(100, max(1, (int) ($filters['per_page'] ?? 20)));
        $offset = ($page - 1) * $perPage;

        $stmt = $this->pdo->prepare(
            'SELECT si.id, si.public_id, si.incident_code, si.shipment_id, si.branch_id,
                    si.incident_type, si.severity, si.description, si.evidence_urls,
                    si.responsible_user_id, si.status, si.resolution_note,
                    si.reported_by, si.resolved_by, si.resolved_at,
                    si.created_at, si.updated_at,
                    s.public_id AS shipment_public_id, s.tracking_code, s.status AS shipment_status,
                    s.recipient_name, s.recipient_phone_masked,
                    b.name AS branch_name,
                    rep.full_name AS reported_by_name,
                    resp.full_name AS responsible_user_name,
                    resv.full_name AS resolved_by_name
             FROM shipment_incidents si
             INNER JOIN shipments s ON s.id = si.shipment_id
             INNER JOIN branches b ON b.id = si.branch_id
             LEFT JOIN users rep ON rep.id = si.reported_by
             LEFT JOIN users resp ON resp.id = si.responsible_user_id
             LEFT JOIN users resv ON resv.id = si.resolved_by
             WHERE ' . $where . '
             ORDER BY si.created_at DESC, si.id DESC
             LIMIT :limit OFFSET :offset',
        );
        foreach ($parameters as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$item) {
            $item['id'] = (int) $item['id'];
            $item['shipment_id'] = (int) $item['shipment_id'];
            $item['branch_id'] = (int) $item['branch_id'];
            $item['reported_by'] = (int) $item['reported_by'];
            $item['responsible_user_id'] = $item['responsible_user_id'] === null ? null : (int) $item['responsible_user_id'];
            $item['resolved_by'] = $item['resolved_by'] === null ? null : (int) $item['resolved_by'];
            $item['evidence_urls'] = $this->decodeJsonArray($item['evidence_urls']);
        }
        unset($item);

        return ['items' => $items, 'total' => $total];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findByIdentifier(string $identifier, bool $forUpdate = false): ?array
    {
        if ($forUpdate and !$this->pdo->inTransaction()) {
            throw new ApiException('500_INTERNAL_ERROR', 'Khóa sự cố vận đơn cần thực hiện trong transaction.');
        }

        $isPublicId = preg_match('/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i', $identifier) === 1;
        $column = $isPublicId ? 'si.public_id' : 'si.incident_code';

        $stmt = $this->pdo->prepare(
            'SELECT si.*,
                    s.public_id AS shipment_public_id, s.tracking_code, s.status AS shipment_status,
                    s.origin_branch_id, s.destination_branch_id, s.current_branch_id,
                    s.recipient_name, s.recipient_phone_masked,
                    b.name AS branch_name,
                    rep.full_name AS reported_by_name,
                    resp.full_name AS responsible_user_name,
                    resv.full_name AS resolved_by_name
             FROM shipment_incidents si
             INNER JOIN shipments s ON s.id = si.shipment_id
             INNER JOIN branches b ON b.id = si.branch_id
             LEFT JOIN users rep ON rep.id = si.reported_by
             LEFT JOIN users resp ON resp.id = si.responsible_user_id
             LEFT JOIN users resv ON resv.id = si.resolved_by
             WHERE ' . $column . ' = :identifier
             LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : ''),
        );
        $stmt->execute([':identifier' => $identifier]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false) {
            return null;
        }

        $row['evidence_urls'] = $this->decodeJsonArray($row['evidence_urls']);
        return $row;
    }

    /**
     * @param array<string, mixed> $data
     */
    public function create(array $data): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO shipment_incidents
                (public_id, incident_code, shipment_id, branch_id, incident_type, severity,
                 description, evidence_urls, responsible_user_id, status, reported_by, created_at, updated_at)
             VALUES
                (:public_id, :incident_code, :shipment_id, :branch_id, :incident_type, :severity,
                 :description, :evidence_urls, :responsible_user_id, :status, :reported_by, NOW(), NOW())',
        );
        $stmt->execute([
            ':public_id' => $data['public_id'],
            ':incident_code' => $data['incident_code'],
            ':shipment_id' => $data['shipment_id'],
            ':branch_id' => $data['branch_id'],
            ':incident_type' => $data['incident_type'],
            ':severity' => $data['severity'],
            ':description' => $data['description'],
            ':evidence_urls' => $data['evidence_urls'] === [] ? null : json_encode($data['evidence_urls'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':responsible_user_id' => $data['responsible_user_id'],
            ':status' => 'reported',
            ':reported_by' => $data['reported_by'],
        ]);

        return (int) $this->pdo->lastInsertId();
    }

    /**
     * @param array<string, mixed> $updates
     */
    public function update(int $id, array $updates, ?int $resolvedBy = null, bool $markResolved = false): void
    {
        $sets = ['updated_at = NOW()'];
        $params = [':id' => $id];

        foreach ($updates as $column => $value) {
            if ($column === 'evidence_urls') {
                $sets[] = 'evidence_urls = :evidence_urls';
                $params[':evidence_urls'] = $value === [] ? null : json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            } else {
                $sets[] = "{$column} = :{$column}";
                $params[':' . $column] = $value;
            }
        }

        if ($markResolved) {
            $sets[] = 'resolved_by = :resolved_by';
            $sets[] = 'resolved_at = NOW()';
            $params[':resolved_by'] = $resolvedBy;
        }

        $stmt = $this->pdo->prepare('UPDATE shipment_incidents SET ' . implode(', ', $sets) . ' WHERE id = :id');
        $stmt->execute($params);
    }

    public function delete(int $id): void
    {
        $stmt = $this->pdo->prepare('DELETE FROM shipment_incidents WHERE id = :id');
        $stmt->execute([':id' => $id]);
    }

    public function countOpenIncidentsForShipment(int $shipmentId, ?int $excludeIncidentId = null): int
    {
        $sql = "SELECT COUNT(*) FROM shipment_incidents WHERE shipment_id = :shipment_id AND status IN ('reported', 'investigating')";
        $params = [':shipment_id' => $shipmentId];
        if ($excludeIncidentId !== null) {
            $sql .= ' AND id <> :exclude_id';
            $params[':exclude_id'] = $excludeIncidentId;
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        return (int) $stmt->fetchColumn();
    }

    public function assertUserExists(int $userId): void
    {
        $stmt = $this->pdo->prepare('SELECT 1 FROM users WHERE id = :id AND is_active = 1 LIMIT 1');
        $stmt->execute([':id' => $userId]);
        if ($stmt->fetchColumn() === false) {
            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Nhân sự chịu trách nhiệm không tồn tại hoặc đã ngừng hoạt động.',
                ['responsible_user_id' => ['Nhân sự không hợp lệ.']],
            );
        }
    }

    /**
     * @param array<string, mixed> $oldValues
     * @param array<string, mixed> $newValues
     */
    public function createAuditLog(
        ?int $userId,
        ?int $branchId,
        string $action,
        string $tableName,
        int $recordId,
        array $oldValues,
        array $newValues,
        string $ipAddress,
        ?string $userAgent,
    ): void {
        $stmt = $this->pdo->prepare(
            'INSERT INTO audit_logs
                (user_id, branch_id, action, table_name, record_id, old_values, new_values, ip_address, user_agent, created_at)
             VALUES
                (:user_id, :branch_id, :action, :table_name, :record_id, :old_values, :new_values, :ip_address, :user_agent, NOW())',
        );
        $stmt->execute([
            ':user_id' => $userId,
            ':branch_id' => $branchId,
            ':action' => $action,
            ':table_name' => $tableName,
            ':record_id' => $recordId,
            ':old_values' => $oldValues === [] ? null : json_encode($oldValues, JSON_UNESCAPED_UNICODE),
            ':new_values' => $newValues === [] ? null : json_encode($newValues, JSON_UNESCAPED_UNICODE),
            ':ip_address' => $ipAddress,
            ':user_agent' => $userAgent,
        ]);
    }

    /**
     * @return list<string>
     */
    private function decodeJsonArray(mixed $raw): array
    {
        if (!is_string($raw) or (trim($raw) === '')) {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? array_values(array_filter($decoded, 'is_string')) : [];
    }
}