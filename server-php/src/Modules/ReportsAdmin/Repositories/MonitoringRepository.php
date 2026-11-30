<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Repositories;
use PDO;
final class MonitoringRepository
{
    /** @var array<string, list<string>> */
    private array $columnCache = [];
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
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginateDriverGpsLogs(array $filters, ?array $allowedBranchIds): array
    {
        $cols = $this->columnsOf('driver_gps_logs');
        $timeCol = in_array('recorded_at', $cols, true)
            ? 'g.recorded_at'
            : (in_array('logged_at', $cols, true) ? 'g.logged_at' : 'g.created_at');
        $hasShipmentId = in_array('shipment_id', $cols, true);
        $hasBranchId = in_array('branch_id', $cols, true);
        $where = ['1 = 1'];
        $params = [];
        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return ['items' => [], 'total' => 0];
            }
            if ($hasBranchId) {
                $ph = [];
                foreach (array_values($allowedBranchIds) as $i => $bid) {
                    $k = ":agp_{$i}";
                    $ph[] = $k;
                    $params[$k] = $bid;
                }
                $where[] = 'g.branch_id IN (' . implode(', ', $ph) . ')';
            }
        }
        if ($filters['driver_id'] !== null) {
            $where[] = 'g.driver_id = :driver_id';
            $params[':driver_id'] = $filters['driver_id'];
        }
        if ($filters['shipment_id'] !== null && $hasShipmentId) {
            $where[] = 'g.shipment_id = :shipment_id';
            $params[':shipment_id'] = $filters['shipment_id'];
        }
        if ($filters['from'] !== null) {
            $where[] = "{$timeCol} >= :from_dt";
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = "{$timeCol} <= :to_dt";
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }
        if ($filters['latest_only']) {
            $where[] = 'g.id IN (SELECT MAX(id) FROM driver_gps_logs GROUP BY driver_id)';
        }
        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM driver_gps_logs g WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();
        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $shipmentJoin = $hasShipmentId
            ? 'LEFT JOIN shipments s ON s.id = g.shipment_id'
            : 'LEFT JOIN shipments s ON 1 = 0';
        $shipmentSelect = $hasShipmentId
            ? 's.tracking_code'
            : 'NULL AS tracking_code';
        $uCols = $this->columnsOf('users');
        $phoneSelect = in_array('phone_masked', $uCols, true)
            ? 'u.phone_masked AS driver_phone_masked'
            : (in_array('phone', $uCols, true) ? 'u.phone AS driver_phone_masked' : 'NULL AS driver_phone_masked');
        $sql = "SELECT g.*, u.employee_code AS driver_code, u.full_name AS driver_name,
                       {$phoneSelect}, {$shipmentSelect}
                FROM driver_gps_logs g
                LEFT JOIN users u ON u.id = g.driver_id
                {$shipmentJoin}
                WHERE {$whereSql}
                ORDER BY g.id DESC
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
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginateAuditLogs(array $filters, ?array $allowedBranchIds): array
    {
        $cols = $this->columnsOf('audit_logs');
        $hasBranchId = in_array('branch_id', $cols, true);
        $tableCol = in_array('table_name', $cols, true) ? 'al.table_name' : 'al.entity_type';
        $recordCol = in_array('record_id', $cols, true) ? 'al.record_id' : 'al.entity_id';
        $where = ['1 = 1'];
        $params = [];
        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return ['items' => [], 'total' => 0];
            }
            if ($hasBranchId) {
                $ph = [];
                foreach (array_values($allowedBranchIds) as $i => $bid) {
                    $k = ":aal_{$i}";
                    $ph[] = $k;
                    $params[$k] = $bid;
                }
                $where[] = 'al.branch_id IN (' . implode(', ', $ph) . ')';
            }
        }
        if ($filters['user_id'] !== null) {
            $where[] = 'al.user_id = :user_id';
            $params[':user_id'] = $filters['user_id'];
        }
        if ($filters['branch_id'] !== null && $hasBranchId) {
            $where[] = 'al.branch_id = :branch_id';
            $params[':branch_id'] = $filters['branch_id'];
        }
        if ($filters['action'] !== null) {
            $where[] = 'al.action LIKE :action';
            $params[':action'] = '%' . $filters['action'] . '%';
        }
        if ($filters['table_name'] !== null) {
            $where[] = "{$tableCol} = :table_name";
            $params[':table_name'] = $filters['table_name'];
        }
        if ($filters['record_id'] !== null) {
            $where[] = "{$recordCol} = :record_id";
            $params[':record_id'] = $filters['record_id'];
        }
        if ($filters['from'] !== null) {
            $where[] = 'al.created_at >= :from_dt';
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = 'al.created_at <= :to_dt';
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }
        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM audit_logs al WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();
        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $branchJoin = $hasBranchId ? 'LEFT JOIN branches b ON b.id = al.branch_id' : 'LEFT JOIN branches b ON 1 = 0';
        $sql = "SELECT al.*, u.employee_code AS user_code, u.full_name AS user_name,
                       b.code AS branch_code, b.name AS branch_name
                FROM audit_logs al
                LEFT JOIN users u ON u.id = al.user_id
                {$branchJoin}
                WHERE {$whereSql}
                ORDER BY al.id DESC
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
     * @param array<string, mixed> $filters
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function paginateSystemErrorLogs(array $filters): array
    {
        $cols = $this->columnsOf('system_error_logs');
        $levelCol = in_array('level', $cols, true) ? 'e.level' : (in_array('severity', $cols, true) ? 'e.severity' : null);
        $codeCol = in_array('error_code', $cols, true) ? 'e.error_code' : (in_array('code', $cols, true) ? 'e.code' : null);
        $msgCol = in_array('message', $cols, true) ? 'e.message' : (in_array('error_message', $cols, true) ? 'e.error_message' : null);
        $where = ['1 = 1'];
        $params = [];
        if ($filters['level'] !== null && $levelCol !== null) {
            $where[] = "{$levelCol} = :level";
            $params[':level'] = $filters['level'];
        }
        if ($filters['error_code'] !== null && $codeCol !== null) {
            $where[] = "{$codeCol} = :error_code";
            $params[':error_code'] = $filters['error_code'];
        }
        if ($filters['keyword'] !== null && $msgCol !== null) {
            $where[] = "{$msgCol} LIKE :keyword";
            $params[':keyword'] = '%' . $filters['keyword'] . '%';
        }
        if ($filters['from'] !== null && in_array('created_at', $cols, true)) {
            $where[] = 'e.created_at >= :from_dt';
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null && in_array('created_at', $cols, true)) {
            $where[] = 'e.created_at <= :to_dt';
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }
        $whereSql = implode(' AND ', $where);
        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM system_error_logs e WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();
        $offset = ($filters['page'] - 1) * $filters['per_page'];
        $hasUserId = in_array('user_id', $cols, true);
        $userJoin = $hasUserId ? 'LEFT JOIN users u ON u.id = e.user_id' : 'LEFT JOIN users u ON 1 = 0';
        $userSelect = $hasUserId ? 'u.full_name AS user_name' : 'NULL AS user_name';
        $sql = "SELECT e.*, {$userSelect}
                FROM system_error_logs e
                {$userJoin}
                WHERE {$whereSql}
                ORDER BY e.id DESC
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
     * @param array<string, mixed> $filters
     * @return list<array<string, mixed>>
     */
    public function listSystemSettings(array $filters): array
    {
        $cols = $this->columnsOf('system_settings');
        $keyCol = in_array('setting_key', $cols, true) ? 'setting_key' : 'key';
        $groupCol = in_array('category', $cols, true) ? 'category' : (in_array('setting_group', $cols, true) ? 'setting_group' : null);
        $where = ['1 = 1'];
        $params = [];
        if ($filters['group'] !== null && $groupCol !== null) {
            $where[] = "`{$groupCol}` = :grp";
            $params[':grp'] = $filters['group'];
        }
        if ($filters['key'] !== null) {
            $where[] = "`{$keyCol}` LIKE :key_like";
            $params[':key_like'] = '%' . $filters['key'] . '%';
        }
        $orderCol = $groupCol !== null ? "`{$groupCol}` ASC, `{$keyCol}` ASC" : "`{$keyCol}` ASC";
        $stmt = $this->pdo->prepare('SELECT * FROM system_settings WHERE ' . implode(' AND ', $where) . " ORDER BY {$orderCol}");
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
    /**
     * @return array<string, mixed>|null
     */
    public function findSystemSettingByKey(string $key): ?array
    {
        $cols = $this->columnsOf('system_settings');
        $keyCol = in_array('setting_key', $cols, true) ? 'setting_key' : 'key';
        $stmt = $this->pdo->prepare("SELECT * FROM system_settings WHERE `{$keyCol}` = :k LIMIT 1");
        $stmt->execute([':k' => $key]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }
    public function upsertSystemSetting(string $key, string $serializedValue, ?string $group, ?string $description, int $userId): int
    {
        $cols = $this->columnsOf('system_settings');
        $keyCol = in_array('setting_key', $cols, true) ? 'setting_key' : 'key';
        $valCol = in_array('setting_value', $cols, true) ? 'setting_value' : 'value';
        $groupCol = in_array('category', $cols, true) ? 'category' : (in_array('setting_group', $cols, true) ? 'setting_group' : null);
        $existing = $this->findSystemSettingByKey($key);
        if ($existing !== null) {
            $sets = ["`{$valCol}` = :val"];
            $params = [':val' => $serializedValue, ':id' => (int) $existing['id']];
            if ($group !== null && $groupCol !== null) {
                $sets[] = "`{$groupCol}` = :grp";
                $params[':grp'] = $group;
            }
            if ($description !== null && in_array('description', $cols, true)) {
                $sets[] = 'description = :description';
                $params[':description'] = $description;
            }
            if (in_array('updated_by', $cols, true)) {
                $sets[] = 'updated_by = :updated_by';
                $params[':updated_by'] = $userId;
            }
            if (in_array('updated_at', $cols, true)) {
                $sets[] = 'updated_at = NOW()';
            }
            $stmt = $this->pdo->prepare('UPDATE system_settings SET ' . implode(', ', $sets) . ' WHERE id = :id');
            $stmt->execute($params);
            return (int) $existing['id'];
        }
        $insertCols = ["`{$keyCol}`", "`{$valCol}`"];
        $placeholders = [':k', ':val'];
        $params = [':k' => $key, ':val' => $serializedValue];
        if ($groupCol !== null) {
            $insertCols[] = "`{$groupCol}`";
            $placeholders[] = ':grp';
            $params[':grp'] = $group ?? 'general';
        }
        if (in_array('description', $cols, true)) {
            $insertCols[] = 'description';
            $placeholders[] = ':description';
            $params[':description'] = $description;
        }
        if (in_array('updated_by', $cols, true)) {
            $insertCols[] = 'updated_by';
            $placeholders[] = ':updated_by';
            $params[':updated_by'] = $userId;
        }
        if (in_array('created_at', $cols, true)) {
            $insertCols[] = 'created_at';
            $placeholders[] = 'NOW()';
        }
        if (in_array('updated_at', $cols, true)) {
            $insertCols[] = 'updated_at';
            $placeholders[] = 'NOW()';
        }
        $stmt = $this->pdo->prepare(
            'INSERT INTO system_settings (' . implode(', ', $insertCols) . ') VALUES (' . implode(', ', $placeholders) . ')'
        );
        $stmt->execute($params);
        return (int) $this->pdo->lastInsertId();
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