<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Repositories;
use App\Core\ApiException;
use PDO;
final class ReportRepository
{
    /** @var array<string, list<string>> */
    private array $columnCache = [];
    public function __construct(private readonly PDO $pdo)
    {
    }
    /**
     * @return list<string>
     */
    private function columnsOf(string $table): array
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
        foreach (['total_freight_amount', 'total_fee', 'freight_fee', 'shipping_fee', 'total_amount'] as $c) {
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
    private function codTxAmountExpr(): string
    {
        $cCols = $this->columnsOf('cod_transactions');
        $parts = [];
        foreach (['expected_amount', 'collected_amount', 'cod_amount', 'amount'] as $c) {
            if (in_array($c, $cCols, true)) {
                $parts[] = "ct.{$c}";
            }
        }
        return $parts === [] ? '0' : 'COALESCE(' . implode(', ', $parts) . ', 0)';
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getShipmentsSummary(array $filters, ?array $allowedBranchIds): array
    {
        $sCols = $this->columnsOf('shipments');
        $where = ['s.created_at >= :from_dt', 's.created_at <= :to_dt'];
        if (in_array('deleted_at', $sCols, true)) {
            $where[] = 's.deleted_at IS NULL';
        }
        $params = [
            ':from_dt' => $filters['from'] . ' 00:00:00',
            ':to_dt' => $filters['to'] . ' 23:59:59',
        ];
        $branchExpr = $this->shipmentBranchExpr();
        $feeExpr = $this->shipmentFeeExpr();
        $codExpr = $this->shipmentCodExpr();
        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return [
                    'overview' => [
                        'total_shipments' => 0,
                        'delivered_count' => 0,
                        'in_transit_count' => 0,
                        'pending_count' => 0,
                        'returned_count' => 0,
                        'cancelled_count' => 0,
                        'delivery_success_rate' => 0.0,
                        'total_freight_amount' => 0.0,
                        'total_cod_amount' => 0.0,
                        'delivered_cod_amount' => 0.0,
                    ],
                    'by_status' => [],
                    'by_branch' => [],
                    'by_date' => [],
                ];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":abs_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = "{$branchExpr} IN (" . implode(', ', $ph) . ')';
        }
        if ($filters['branch_id'] !== null) {
            $where[] = "{$branchExpr} = :branch_id";
            $params[':branch_id'] = $filters['branch_id'];
        }
        if ($filters['customer_id'] !== null) {
            $where[] = 's.customer_id = :customer_id';
            $params[':customer_id'] = $filters['customer_id'];
        }
        if ($filters['service_type_id'] !== null) {
            if (!in_array('service_type_id', $sCols, true)) {
                throw new ApiException('422_VALIDATION_ERROR', 'Bảng vận đơn không hỗ trợ lọc theo loại dịch vụ.');
            }
            $where[] = 's.service_type_id = :service_type_id';
            $params[':service_type_id'] = $filters['service_type_id'];
        }
        $whereSql = implode(' AND ', $where);
        $overviewStmt = $this->pdo->prepare(
            "SELECT COUNT(*) AS total_shipments,
                    SUM(CASE WHEN s.status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
                    SUM(CASE WHEN s.status IN ('picked_up', 'in_transit', 'at_hub', 'out_for_delivery', 'delivering') THEN 1 ELSE 0 END) AS in_transit_count,
                    SUM(CASE WHEN s.status IN ('draft', 'created', 'pending_pickup', 'assigned') THEN 1 ELSE 0 END) AS pending_count,
                    SUM(CASE WHEN s.status IN ('returned', 'returning', 'pending_return', 'failed_delivery') THEN 1 ELSE 0 END) AS returned_count,
                    SUM(CASE WHEN s.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
                    COALESCE(SUM({$feeExpr}), 0) AS total_freight_amount,
                    COALESCE(SUM({$codExpr}), 0) AS total_cod_amount,
                    COALESCE(SUM(CASE WHEN s.status = 'delivered' THEN {$codExpr} ELSE 0 END), 0) AS delivered_cod_amount
             FROM shipments s
             WHERE {$whereSql}"
        );
        $overviewStmt->execute($params);
        $ov = $overviewStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        $totalShipments = (int) ($ov['total_shipments'] ?? 0);
        $deliveredCount = (int) ($ov['delivered_count'] ?? 0);
        $returnedCount = (int) ($ov['returned_count'] ?? 0);
        $completedBase = $deliveredCount + $returnedCount;
        $successRate = $completedBase > 0 ? round(($deliveredCount / $completedBase) * 100, 2) : 0.0;
        $statusStmt = $this->pdo->prepare(
            "SELECT s.status,
                    COUNT(*) AS shipment_count,
                    COALESCE(SUM({$feeExpr}), 0) AS freight_amount,
                    COALESCE(SUM({$codExpr}), 0) AS cod_amount
             FROM shipments s
             WHERE {$whereSql}
             GROUP BY s.status
             ORDER BY shipment_count DESC"
        );
        $statusStmt->execute($params);
        $byStatus = array_map(static fn (array $r): array => [
            'status' => (string) $r['status'],
            'shipment_count' => (int) $r['shipment_count'],
            'freight_amount' => (float) $r['freight_amount'],
            'cod_amount' => (float) $r['cod_amount'],
        ], $statusStmt->fetchAll(PDO::FETCH_ASSOC));
        $branchStmt = $this->pdo->prepare(
            "SELECT {$branchExpr} AS branch_id,
                    COALESCE(b.code, '') AS branch_code,
                    COALESCE(b.name, 'Chưa phân tuyến') AS branch_name,
                    COUNT(*) AS total_shipments,
                    SUM(CASE WHEN s.status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
                    SUM(CASE WHEN s.status IN ('returned', 'returning', 'pending_return') THEN 1 ELSE 0 END) AS returned_count,
                    COALESCE(SUM({$feeExpr}), 0) AS freight_amount,
                    COALESCE(SUM({$codExpr}), 0) AS cod_amount
             FROM shipments s
             LEFT JOIN branches b ON b.id = {$branchExpr}
             WHERE {$whereSql}
             GROUP BY {$branchExpr}, b.code, b.name
             ORDER BY total_shipments DESC"
        );
        $branchStmt->execute($params);
        $byBranch = array_map(static fn (array $r): array => [
            'branch_id' => $r['branch_id'] !== null ? (int) $r['branch_id'] : null,
            'branch_code' => (string) $r['branch_code'],
            'branch_name' => (string) $r['branch_name'],
            'total_shipments' => (int) $r['total_shipments'],
            'delivered_count' => (int) $r['delivered_count'],
            'returned_count' => (int) $r['returned_count'],
            'freight_amount' => (float) $r['freight_amount'],
            'cod_amount' => (float) $r['cod_amount'],
        ], $branchStmt->fetchAll(PDO::FETCH_ASSOC));
        $dateStmt = $this->pdo->prepare(
            "SELECT DATE(s.created_at) AS report_date,
                    COUNT(*) AS total_shipments,
                    SUM(CASE WHEN s.status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
                    SUM(CASE WHEN s.status IN ('returned', 'returning', 'pending_return') THEN 1 ELSE 0 END) AS returned_count,
                    COALESCE(SUM({$feeExpr}), 0) AS freight_amount,
                    COALESCE(SUM({$codExpr}), 0) AS cod_amount
             FROM shipments s
             WHERE {$whereSql}
             GROUP BY DATE(s.created_at)
             ORDER BY report_date ASC"
        );
        $dateStmt->execute($params);
        $byDate = array_map(static fn (array $r): array => [
            'date' => (string) $r['report_date'],
            'total_shipments' => (int) $r['total_shipments'],
            'delivered_count' => (int) $r['delivered_count'],
            'returned_count' => (int) $r['returned_count'],
            'freight_amount' => (float) $r['freight_amount'],
            'cod_amount' => (float) $r['cod_amount'],
        ], $dateStmt->fetchAll(PDO::FETCH_ASSOC));
        return [
            'overview' => [
                'total_shipments' => $totalShipments,
                'delivered_count' => $deliveredCount,
                'in_transit_count' => (int) ($ov['in_transit_count'] ?? 0),
                'pending_count' => (int) ($ov['pending_count'] ?? 0),
                'returned_count' => $returnedCount,
                'cancelled_count' => (int) ($ov['cancelled_count'] ?? 0),
                'delivery_success_rate' => $successRate,
                'total_freight_amount' => (float) ($ov['total_freight_amount'] ?? 0),
                'total_cod_amount' => (float) ($ov['total_cod_amount'] ?? 0),
                'delivered_cod_amount' => (float) ($ov['delivered_cod_amount'] ?? 0),
            ],
            'by_status' => $byStatus,
            'by_branch' => $byBranch,
            'by_date' => $byDate,
        ];
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<int, int>|null $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getCodDebtReport(array $filters, ?array $allowedBranchIds): array
    {
        $sCols = $this->columnsOf('shipments');
        $where = ['1 = 1'];
        if (in_array('deleted_at', $sCols, true)) {
            $where[] = 's.deleted_at IS NULL';
        }
        $params = [];
        $branchExpr = $this->shipmentBranchExpr();
        $feeExpr = $this->shipmentFeeExpr();
        $amountExpr = $this->codTxAmountExpr();
        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                return [
                    'summary' => [
                        'pending_count' => 0,
                        'pending_amount' => 0.0,
                        'total_cod_amount' => 0.0,
                        'collected_cod_amount' => 0.0,
                        'driver_holding_count' => 0,
                        'driver_holding_amount' => 0.0,
                        'branch_holding_count' => 0,
                        'branch_holding_amount' => 0.0,
                        'customer_payable_count' => 0,
                        'customer_payable_amount' => 0.0,
                        'settled_count' => 0,
                        'settled_amount' => 0.0,
                    ],
                    'by_driver' => [],
                    'by_branch' => [],
                    'by_customer' => [],
                ];
            }
            $ph = [];
            foreach (array_values($allowedBranchIds) as $i => $bid) {
                $k = ":acd_{$i}";
                $ph[] = $k;
                $params[$k] = $bid;
            }
            $where[] = "{$branchExpr} IN (" . implode(', ', $ph) . ')';
        }
        if ($filters['branch_id'] !== null) {
            $where[] = "{$branchExpr} = :branch_id";
            $params[':branch_id'] = $filters['branch_id'];
        }
        if ($filters['driver_id'] !== null) {
            $where[] = 'ct.driver_id = :driver_id';
            $params[':driver_id'] = $filters['driver_id'];
        }
        if ($filters['customer_id'] !== null) {
            $where[] = 's.customer_id = :customer_id';
            $params[':customer_id'] = $filters['customer_id'];
        }
        if ($filters['service_type_id'] !== null) {
            if (!in_array('service_type_id', $sCols, true)) {
                throw new ApiException('422_VALIDATION_ERROR', 'Bảng vận đơn không hỗ trợ lọc theo loại dịch vụ.');
            }
            $where[] = 's.service_type_id = :service_type_id';
            $params[':service_type_id'] = $filters['service_type_id'];
        }
        if ($filters['from'] !== null) {
            $where[] = 'ct.created_at >= :from_dt';
            $params[':from_dt'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = 'ct.created_at <= :to_dt';
            $params[':to_dt'] = $filters['to'] . ' 23:59:59';
        }
        $whereSql = implode(' AND ', $where);
        $sumStmt = $this->pdo->prepare(
            "SELECT SUM(CASE WHEN ct.status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
                    COALESCE(SUM(CASE WHEN ct.status = 'pending' THEN {$amountExpr} ELSE 0 END), 0) AS pending_amount,
                    COALESCE(SUM(CASE WHEN ct.status IN ('pending', 'driver_holding', 'collected_by_branch', 'remitted_to_hq', 'settled_to_customer', 'settled') THEN {$amountExpr} ELSE 0 END), 0) AS total_cod_amount,
                    COALESCE(SUM(CASE WHEN ct.status IN ('driver_holding', 'collected_by_branch', 'remitted_to_hq', 'settled_to_customer', 'settled') THEN {$amountExpr} ELSE 0 END), 0) AS collected_cod_amount,
                    SUM(CASE WHEN ct.status = 'driver_holding' THEN 1 ELSE 0 END) AS driver_holding_count,
                    COALESCE(SUM(CASE WHEN ct.status = 'driver_holding' THEN {$amountExpr} ELSE 0 END), 0) AS driver_holding_amount,
                    SUM(CASE WHEN ct.status = 'collected_by_branch' THEN 1 ELSE 0 END) AS branch_holding_count,
                    COALESCE(SUM(CASE WHEN ct.status = 'collected_by_branch' THEN {$amountExpr} ELSE 0 END), 0) AS branch_holding_amount,
                    SUM(CASE WHEN ct.status IN ('pending', 'driver_holding', 'collected_by_branch', 'remitted_to_hq') THEN 1 ELSE 0 END) AS customer_payable_count,
                    COALESCE(SUM(CASE WHEN ct.status IN ('pending', 'driver_holding', 'collected_by_branch', 'remitted_to_hq') THEN {$amountExpr} ELSE 0 END), 0) AS customer_payable_amount,
                    SUM(CASE WHEN ct.status IN ('settled_to_customer', 'settled') THEN 1 ELSE 0 END) AS settled_count,
                    COALESCE(SUM(CASE WHEN ct.status IN ('settled_to_customer', 'settled') THEN {$amountExpr} ELSE 0 END), 0) AS settled_amount
             FROM cod_transactions ct
             INNER JOIN shipments s ON s.id = ct.shipment_id
             WHERE {$whereSql}"
        );
        $sumStmt->execute($params);
        $sum = $sumStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        $driverStmt = $this->pdo->prepare(
            "SELECT ct.driver_id,
                    COALESCE(u.employee_code, '') AS driver_code,
                    COALESCE(u.full_name, 'Chưa gán tài xế') AS driver_name,
                    COALESCE(b.name, '') AS branch_name,
                    COUNT(*) AS shipment_count,
                    COALESCE(SUM({$amountExpr}), 0) AS holding_amount
             FROM cod_transactions ct
             INNER JOIN shipments s ON s.id = ct.shipment_id
             LEFT JOIN users u ON u.id = ct.driver_id
             LEFT JOIN branches b ON b.id = {$branchExpr}
             WHERE {$whereSql} AND ct.status = 'driver_holding'
             GROUP BY ct.driver_id, u.employee_code, u.full_name, b.name
             ORDER BY holding_amount DESC"
        );
        $driverStmt->execute($params);
        $byDriver = array_map(static fn (array $r): array => [
            'driver_id' => $r['driver_id'] !== null ? (int) $r['driver_id'] : null,
            'driver_code' => (string) $r['driver_code'],
            'driver_name' => (string) $r['driver_name'],
            'branch_name' => (string) $r['branch_name'],
            'shipment_count' => (int) $r['shipment_count'],
            'holding_amount' => (float) $r['holding_amount'],
        ], $driverStmt->fetchAll(PDO::FETCH_ASSOC));
        $branchStmt = $this->pdo->prepare(
            "SELECT {$branchExpr} AS branch_id,
                    COALESCE(b.code, '') AS branch_code,
                    COALESCE(b.name, 'Chưa phân chi nhánh') AS branch_name,
                   COALESCE(SUM(CASE WHEN ct.status = 'pending' THEN {$amountExpr} ELSE 0 END), 0) AS pending_amount,
                    COALESCE(SUM(CASE WHEN ct.status = 'driver_holding' THEN {$amountExpr} ELSE 0 END), 0) AS driver_holding_amount,
                    COALESCE(SUM(CASE WHEN ct.status = 'collected_by_branch' THEN {$amountExpr} ELSE 0 END), 0) AS branch_holding_amount,
                   COALESCE(SUM(CASE WHEN ct.status = 'remitted_to_hq' THEN {$amountExpr} ELSE 0 END), 0) AS remitted_amount,
                   COALESCE(SUM(CASE WHEN ct.status IN ('settled_to_customer', 'settled') THEN {$amountExpr} ELSE 0 END), 0) AS settled_amount
             FROM cod_transactions ct
             INNER JOIN shipments s ON s.id = ct.shipment_id
             LEFT JOIN branches b ON b.id = {$branchExpr}
             WHERE {$whereSql}
             GROUP BY {$branchExpr}, b.code, b.name
             ORDER BY driver_holding_amount DESC, branch_holding_amount DESC"
        );
        $branchStmt->execute($params);
        $byBranch = array_map(static fn (array $r): array => [
            'branch_id' => $r['branch_id'] !== null ? (int) $r['branch_id'] : null,
            'branch_code' => (string) $r['branch_code'],
            'branch_name' => (string) $r['branch_name'],
            'pending_amount' => (float) $r['pending_amount'],
            'driver_holding_amount' => (float) $r['driver_holding_amount'],
            'branch_holding_amount' => (float) $r['branch_holding_amount'],
            'remitted_amount' => (float) $r['remitted_amount'],
            'settled_amount' => (float) $r['settled_amount'],
        ], $branchStmt->fetchAll(PDO::FETCH_ASSOC));
        $customerStmt = $this->pdo->prepare(
            "SELECT s.customer_id,
                    COALESCE(c.customer_code, '') AS customer_code,
                    COALESCE(c.full_name, 'Khách lẻ') AS customer_name,
                    COUNT(*) AS shipment_count,
                    COALESCE(SUM({$amountExpr}), 0) AS unsettled_cod_amount,
                    COALESCE(SUM({$feeExpr}), 0) AS freight_amount
             FROM cod_transactions ct
             INNER JOIN shipments s ON s.id = ct.shipment_id
             LEFT JOIN customers c ON c.id = s.customer_id
             WHERE {$whereSql} AND ct.status IN ('pending', 'driver_holding', 'collected_by_branch', 'remitted_to_hq')
             GROUP BY s.customer_id, c.customer_code, c.full_name
             ORDER BY unsettled_cod_amount DESC"
        );
        $customerStmt->execute($params);
        $byCustomer = array_map(static function (array $r): array {
            $cod = (float) $r['unsettled_cod_amount'];
            $freight = (float) $r['freight_amount'];
            return [
                'customer_id' => $r['customer_id'] !== null ? (int) $r['customer_id'] : null,
                'customer_code' => (string) $r['customer_code'],
                'customer_name' => (string) $r['customer_name'],
                'shipment_count' => (int) $r['shipment_count'],
                'unsettled_cod_amount' => $cod,
                'freight_amount' => $freight,
                'net_customer_payable' => round($cod - $freight, 2),
            ];
        }, $customerStmt->fetchAll(PDO::FETCH_ASSOC));
        return [
            'summary' => [
                'pending_count' => (int) ($sum['pending_count'] ?? 0),
                'pending_amount' => (float) ($sum['pending_amount'] ?? 0),
                'total_cod_amount' => (float) ($sum['total_cod_amount'] ?? 0),
                'collected_cod_amount' => (float) ($sum['collected_cod_amount'] ?? 0),
                'driver_holding_count' => (int) ($sum['driver_holding_count'] ?? 0),
                'driver_holding_amount' => (float) ($sum['driver_holding_amount'] ?? 0),
                'branch_holding_count' => (int) ($sum['branch_holding_count'] ?? 0),
                'branch_holding_amount' => (float) ($sum['branch_holding_amount'] ?? 0),
                'customer_payable_count' => (int) ($sum['customer_payable_count'] ?? 0),
                'customer_payable_amount' => (float) ($sum['customer_payable_amount'] ?? 0),
                'settled_count' => (int) ($sum['settled_count'] ?? 0),
                'settled_amount' => (float) ($sum['settled_amount'] ?? 0),
            ],
            'by_driver' => $byDriver,
            'by_branch' => $byBranch,
            'by_customer' => $byCustomer,
        ];
    }
}