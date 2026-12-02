<?php
declare(strict_types=1);
namespace App\Modules\IncidentCompensation\Repositories;
use PDO;
final class CompensationRepository
{
    /** @var array<string, list<string>> */
    private array $columnCache = [];
    /** @var array<string, list<string>> */
    private array $enumCache = [];
    public function __construct(private readonly PDO $pdo)
    {
    }
    /**
     * @return list<string>
     */
    public function columnsOf(string $table): array
    {
        if (!isset($this->columnCache[$table])) {
            $stmt = $this->pdo->prepare(
                'SELECT COLUMN_NAME
                 FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table'
            );
            $stmt->execute([':table' => $table]);
            $this->columnCache[$table] = array_map(
                static fn (mixed $v): string => (string) $v,
                $stmt->fetchAll(PDO::FETCH_COLUMN),
            );
        }
        return $this->columnCache[$table];
    }
    /**
     * @param list<string> $candidates
     */
    public function resolveEnumValue(string $table, string $column, array $candidates, string $fallback): string
    {
        $cacheKey = "{$table}.{$column}";
        if (!isset($this->enumCache[$cacheKey])) {
            $stmt = $this->pdo->prepare(
                'SELECT COLUMN_TYPE
                 FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table AND COLUMN_NAME = :col
                 LIMIT 1'
            );
            $stmt->execute([':table' => $table, ':col' => $column]);
            $colType = (string) ($stmt->fetchColumn() ?: '');
            if (preg_match("/^enum\((.*)\)$/i", $colType, $m) === 1) {
                preg_match_all("/'([^']+)'/", $m[1], $vals);
                $this->enumCache[$cacheKey] = $vals[1] ?? [];
            } else {
                $this->enumCache[$cacheKey] = [];
            }
        }
        $allowed = $this->enumCache[$cacheKey];
        if ($allowed === []) {
            return $fallback;
        }
        foreach ($candidates as $candidate) {
            if (in_array($candidate, $allowed, true)) {
                return $candidate;
            }
        }
        return $allowed[0];
    }
    private function shipmentBranchExpr(): string
    {
        $sCols = $this->columnsOf('shipments');
        $parts = [];
        foreach (['current_branch_id', 'origin_branch_id', 'branch_id'] as $c) {
            if (in_array($c, $sCols, true)) {
                $parts[] = "s.{$c}";
            }
        }
        return $parts === [] ? 'NULL' : (count($parts) === 1 ? $parts[0] : 'COALESCE(' . implode(', ', $parts) . ')');
    }
    private function shipmentFeeExpr(): string
    {
        $sCols = $this->columnsOf('shipments');
        $parts = [];
        foreach (['total_fee', 'freight_fee', 'shipping_fee', 'total_amount'] as $c) {
            if (in_array($c, $sCols, true)) {
                $parts[] = "s.{$c}";
            }
        }
        return $parts === [] ? '0' : 'COALESCE(' . implode(', ', $parts) . ', 0)';
    }
    private function shipmentCodExpr(): string
    {
        $sCols = $this->columnsOf('shipments');
        $parts = [];
        foreach (['cod_amount', 'cod_value'] as $c) {
            if (in_array($c, $sCols, true)) {
                $parts[] = "s.{$c}";
            }
        }
        return $parts === [] ? '0' : 'COALESCE(' . implode(', ', $parts) . ', 0)';
    }

    private function customerNameExpr(): string
    {
        $columns = $this->columnsOf('customers');
        $parts = [];
        foreach (['company_name', 'full_name', 'name'] as $column) {
            if (in_array($column, $columns, true)) {
                $parts[] = "NULLIF(c.{$column}, '')";
            }
        }

        return $parts === [] ? "''" : 'COALESCE(' . implode(', ', $parts) . ", '')";
    }
    /**
     * @return array<string, mixed>|null
     */
    public function findShipmentByIdOrTracking(int $shipmentId, ?string $trackingCode): ?array
    {
        $where = [];
        $params = [];
        if ($shipmentId > 0) {
            $where[] = 's.id = :id';
            $params[':id'] = $shipmentId;
        }
        if ($trackingCode !== null && $trackingCode !== '') {
            $where[] = 's.tracking_code = :tracking_code';
            $params[':tracking_code'] = $trackingCode;
        }
        if ($where === []) {
            return null;
        }
        $sCols = $this->columnsOf('shipments');
        $deletedFilter = in_array('deleted_at', $sCols, true) ? 'AND s.deleted_at IS NULL' : '';
        $branchExpr = $this->shipmentBranchExpr();
        $codExpr = $this->shipmentCodExpr();
        $feeExpr = $this->shipmentFeeExpr();
        $customerNameExpr = $this->customerNameExpr();
        $sql = "SELECT s.id, s.public_id, s.tracking_code, s.customer_id,
                       {$branchExpr} AS resolved_branch_id,
                       s.status,
                       {$codExpr} AS cod_amount,
                       {$feeExpr} AS freight_amount,
                       c.customer_code, {$customerNameExpr} AS customer_name
                FROM shipments s
                LEFT JOIN customers c ON c.id = s.customer_id
                WHERE (" . implode(' OR ', $where) . ") {$deletedFilter}
                LIMIT 1";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }
    /**
     * @return array<string, mixed>|null
     */
    public function findUserById(int $userId): ?array
    {
        $uCols = $this->columnsOf('users');
        $deletedFilter = in_array('deleted_at', $uCols, true) ? 'AND deleted_at IS NULL' : '';
        $stmt = $this->pdo->prepare(
            "SELECT id, public_id, employee_code, full_name
             FROM users
             WHERE id = :id {$deletedFilter}
             LIMIT 1"
        );
        $stmt->execute([':id' => $userId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }
    public function hasOpenCompensationForShipment(int $shipmentId): bool
    {
        $stmt = $this->pdo->prepare(
            "SELECT 1
             FROM compensations
             WHERE shipment_id = :shipment_id
               AND status NOT IN ('rejected', 'cancelled')
             LIMIT 1"
        );
        $stmt->execute([':shipment_id' => $shipmentId]);
        return $stmt->fetchColumn() !== false;
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginate(array $filters, ?array $allowedBranchIds): array
    {
        $cols = $this->columnsOf('compensations');
        $branchCol = in_array('branch_id', $cols, true) ? 'cp.branch_id' : $this->shipmentBranchExpr();
        $codeCol = in_array('compensation_code', $cols, true) ? 'cp.compensation_code' : 'cp.public_id';
        $where = ['1 = 1'];
        $params = [];
        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return ['items' => [], 'total' => 0];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":acp_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = "{$branchCol} IN (" . implode(', ', $ph) . ')';
        }
        if ($filters['branch_id'] !== null) {
            $where[] = "{$branchCol} = :branch_id";
            $params[':branch_id'] = $filters['branch_id'];
        }
        if ($filters['status'] !== null) {
            $where[] = 'cp.status = :status';
            $params[':status'] = $filters['status'];
        }
        if ($filters['tracking_code'] !== null) {
            $where[] = 's.tracking_code = :tracking_code';
            $params[':tracking_code'] = $filters['tracking_code'];
        }
        if ($filters['compensation_code'] !== null) {
            $where[] = "{$codeCol} = :compensation_code";
            $params[':compensation_code'] = $filters['compensation_code'];
        }
        if ($filters['from'] !== null) {
            $where[] = 'cp.created_at >= :from_dt';
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = 'cp.created_at <= :to_dt';
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }
        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare(
            "SELECT COUNT(*)
             FROM compensations cp
             INNER JOIN shipments s ON s.id = cp.shipment_id
             WHERE {$whereSql}"
        );
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();
        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $customerJoin = in_array('customer_id', $cols, true)
            ? 'LEFT JOIN customers c ON c.id = COALESCE(cp.customer_id, s.customer_id)'
            : 'LEFT JOIN customers c ON c.id = s.customer_id';
        $respJoin = in_array('responsible_user_id', $cols, true)
            ? 'LEFT JOIN users ru ON ru.id = cp.responsible_user_id'
            : 'LEFT JOIN users ru ON 1 = 0';
        $createdJoin = in_array('created_by', $cols, true)
            ? 'LEFT JOIN users cu ON cu.id = cp.created_by'
            : 'LEFT JOIN users cu ON 1 = 0';
        $approvedJoin = in_array('approved_by', $cols, true)
            ? 'LEFT JOIN users au ON au.id = cp.approved_by'
            : 'LEFT JOIN users au ON 1 = 0';
        $paidJoin = in_array('paid_by', $cols, true)
            ? 'LEFT JOIN users pu ON pu.id = cp.paid_by'
            : 'LEFT JOIN users pu ON 1 = 0';
        $customerNameExpr = $this->customerNameExpr();
        $sql = "SELECT cp.*,
                       {$branchCol} AS resolved_branch_id,
                       s.public_id AS shipment_public_id, s.tracking_code, s.status AS shipment_status,
                       b.code AS branch_code, b.name AS branch_name,
                       c.customer_code, {$customerNameExpr} AS customer_name,
                       ru.employee_code AS responsible_user_code, ru.full_name AS responsible_user_name,
                       cu.full_name AS created_by_name,
                       au.full_name AS approved_by_name,
                       pu.full_name AS paid_by_name
                FROM compensations cp
                INNER JOIN shipments s ON s.id = cp.shipment_id
                LEFT JOIN branches b ON b.id = {$branchCol}
                {$customerJoin}
                {$respJoin}
                {$createdJoin}
                {$approvedJoin}
                {$paidJoin}
                WHERE {$whereSql}
                ORDER BY cp.id DESC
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
    public function insert(array $data): int
    {
        $cols = $this->columnsOf('compensations');
        $pendingStatus = $this->resolveEnumValue('compensations', 'status', ['pending', 'submitted', 'draft'], 'pending');
        $incidentVal = $this->resolveEnumValue(
            'compensations',
            'incident_type',
            [$data['incident_type'], 'damaged', 'lost', 'other'],
            $data['incident_type'],
        );
        $candidate = [
            'public_id' => $data['public_id'],
            'compensation_code' => $data['compensation_code'],
            'shipment_id' => $data['shipment_id'],
            'customer_id' => $data['customer_id'],
            'branch_id' => $data['branch_id'],
            'incident_type' => $incidentVal,
            'reason' => $data['reason'],
            'description' => $data['reason'],
            'evidence_urls' => $data['evidence_urls'],
            'proposed_amount' => $data['proposed_amount'],
            'claim_amount' => $data['proposed_amount'],
            'approved_amount' => 0,
            'company_share_amount' => 0,
            'employee_share_amount' => 0,
            'responsible_user_id' => $data['responsible_user_id'],
            'status' => $pendingStatus,
            'note' => $data['note'],
            'version' => 1,
            'created_by' => $data['created_by'],
            'updated_by' => $data['created_by'],
        ];
        $insertCols = [];
        $placeholders = [];
        $params = [];
        foreach ($candidate as $col => $val) {
            if (in_array($col, $cols, true)) {
                $insertCols[] = $col;
                $placeholders[] = ":{$col}";
                $params[":{$col}"] = $val;
            }
        }
        if (in_array('created_at', $cols, true)) {
            $insertCols[] = 'created_at';
            $placeholders[] = 'NOW()';
        }
        if (in_array('updated_at', $cols, true)) {
            $insertCols[] = 'updated_at';
            $placeholders[] = 'NOW()';
        }
        $sql = 'INSERT INTO compensations (' . implode(', ', $insertCols) . ') VALUES (' . implode(', ', $placeholders) . ')';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        return (int) $this->pdo->lastInsertId();
    }
    /**
     * @return array<string, mixed>|null
     */
    public function findByPublicId(string $publicId, bool $forUpdate = false): ?array
    {
        $cols = $this->columnsOf('compensations');
        $branchCol = in_array('branch_id', $cols, true) ? 'cp.branch_id' : $this->shipmentBranchExpr();
        $codExpr = $this->shipmentCodExpr();
        $feeExpr = $this->shipmentFeeExpr();
        $customerJoin = in_array('customer_id', $cols, true)
            ? 'LEFT JOIN customers c ON c.id = COALESCE(cp.customer_id, s.customer_id)'
            : 'LEFT JOIN customers c ON c.id = s.customer_id';
        $respJoin = in_array('responsible_user_id', $cols, true)
            ? 'LEFT JOIN users ru ON ru.id = cp.responsible_user_id'
            : 'LEFT JOIN users ru ON 1 = 0';
        $createdJoin = in_array('created_by', $cols, true)
            ? 'LEFT JOIN users cu ON cu.id = cp.created_by'
            : 'LEFT JOIN users cu ON 1 = 0';
        $approvedJoin = in_array('approved_by', $cols, true)
            ? 'LEFT JOIN users au ON au.id = cp.approved_by'
            : 'LEFT JOIN users au ON 1 = 0';
        $paidJoin = in_array('paid_by', $cols, true)
            ? 'LEFT JOIN users pu ON pu.id = cp.paid_by'
            : 'LEFT JOIN users pu ON 1 = 0';
        $customerNameExpr = $this->customerNameExpr();
        $sql = "SELECT cp.*,
                       {$branchCol} AS resolved_branch_id,
                       s.public_id AS shipment_public_id, s.tracking_code, s.status AS shipment_status,
                       {$codExpr} AS shipment_cod_amount,
                       {$feeExpr} AS shipment_freight_amount,
                       b.code AS branch_code, b.name AS branch_name,
                       c.customer_code, {$customerNameExpr} AS customer_name,
                       ru.employee_code AS responsible_user_code, ru.full_name AS responsible_user_name,
                       cu.full_name AS created_by_name,
                       au.full_name AS approved_by_name,
                       pu.full_name AS paid_by_name
                FROM compensations cp
                INNER JOIN shipments s ON s.id = cp.shipment_id
                LEFT JOIN branches b ON b.id = {$branchCol}
                {$customerJoin}
                {$respJoin}
                {$createdJoin}
                {$approvedJoin}
                {$paidJoin}
                WHERE cp.public_id = :public_id
                LIMIT 1" . ($forUpdate ? ' FOR UPDATE' : '');
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':public_id' => $publicId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }
    /**
     * @param array<string, mixed> $fields
     */
    public function updateFields(int $id, array $fields, int $updatedBy): void
    {
        $cols = $this->columnsOf('compensations');
        $sets = [];
        $params = [':id' => $id];
        foreach ($fields as $col => $val) {
            if (in_array($col, $cols, true)) {
                if ($val === '__NOW__') {
                    $sets[] = "{$col} = NOW()";
                } else {
                    $sets[] = "{$col} = :{$col}";
                    $params[":{$col}"] = $val;
                }
            }
        }
        if (in_array('version', $cols, true)) {
            $sets[] = 'version = version + 1';
        }
        if (in_array('updated_by', $cols, true)) {
            $sets[] = 'updated_by = :updated_by';
            $params[':updated_by'] = $updatedBy;
        }
        if (in_array('updated_at', $cols, true)) {
            $sets[] = 'updated_at = NOW()';
        }
        if ($sets === []) {
            return;
        }
        $stmt = $this->pdo->prepare('UPDATE compensations SET ' . implode(', ', $sets) . ' WHERE id = :id');
        $stmt->execute($params);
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