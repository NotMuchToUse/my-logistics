<?php

declare(strict_types=1);

namespace App\Modules\Driver\Repositories;

use App\Core\ApiException;
use App\Core\Crypto;
use App\Core\Database;
use App\Core\ScopeGuard;
use App\Core\UlidGenerator;
use PDO;
use Throwable;

final class DriverOpsRepository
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

    private function hasColumn(string $table, string $column): bool
    {
        return in_array($column, $this->columnsOf($table), true);
    }

    // =========================================================================
    // KHA-61: TÀI XẾ GIAO HÀNG (LAST-MILE DELIVERY)
    // =========================================================================

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function listDeliveryTasks(
        int $driverId,
        array $scopeContext,
        ?string $status = null,
        ?string $search = null,
    ): array {
        $params = [':driver_id' => $driverId];
        $branchSql = ScopeGuard::applyBranchFilter($scopeContext, 's.current_branch_id', $params);

        $where = [
            's.assigned_driver_id = :driver_id',
            $branchSql,
        ];
        if ($this->hasColumn('shipments', 'deleted_at')) {
            $where[] = 's.deleted_at IS NULL';
        }

        if ($status !== null && $status !== '' && $status !== 'all') {
            $where[] = 's.status = :status';
            $params[':status'] = $status;
        } else {
            $where[] = "(s.status = 'out_for_delivery' OR (s.status IN ('delivered', 'delivery_failed') AND s.updated_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)))";
        }

        if ($search !== null && trim($search) !== '') {
            $kw = '%' . trim($search) . '%';
            $where[] = '(s.tracking_code LIKE :s1 OR s.recipient_name LIKE :s2 OR s.recipient_phone_masked LIKE :s3 OR s.recipient_address LIKE :s4)';
            $params[':s1'] = $kw;
            $params[':s2'] = $kw;
            $params[':s3'] = $kw;
            $params[':s4'] = $kw;
        }

        $whereSql = implode(' AND ', $where);
        $sql = "SELECT s.*,
                       ob.code AS origin_branch_code, ob.name AS origin_branch_name,
                       db.code AS destination_branch_code, db.name AS destination_branch_name,
                       p.name AS province_name, d.name AS district_name, w.name AS ward_name
                FROM shipments s
                LEFT JOIN branches ob ON ob.id = s.origin_branch_id
                LEFT JOIN branches db ON db.id = s.destination_branch_id
                LEFT JOIN provinces p ON p.id = s.recipient_province_id
                LEFT JOIN districts d ON d.id = s.recipient_district_id
                LEFT JOIN wards w ON w.id = s.recipient_ward_id
                WHERE {$whereSql}
                ORDER BY
                    FIELD(s.status, 'out_for_delivery', 'delivery_failed', 'delivered'),
                    s.is_priority DESC,
                    s.id DESC
                LIMIT 150";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $shipmentIds = array_map(static fn (array $r): int => (int) $r['id'], $rows);
        $codByShipment = $this->fetchCodTransactionsForShipments($shipmentIds);

        $shipments = [];
        $pendingCount = 0;
        $deliveredCount = 0;
        $failedCount = 0;
        $expectedCollectAmount = 0.0;

        foreach ($rows as $row) {
            $sid = (int) $row['id'];
            $formatted = $this->formatDeliveryShipment($row, $codByShipment[$sid] ?? []);
            $shipments[] = $formatted;

            if ($formatted['status'] === 'out_for_delivery') {
                $pendingCount++;
                $expectedCollectAmount += (float) $formatted['amount_to_collect'];
            } elseif ($formatted['status'] === 'delivered') {
                $deliveredCount++;
            } elseif ($formatted['status'] === 'delivery_failed') {
                $failedCount++;
            }
        }

        $holdingCodAmount = 0.0;
        if ($this->hasColumn('cod_transactions', 'driver_id')) {
            $holdStmt = $this->pdo->prepare(
                "SELECT COALESCE(SUM(COALESCE(collected_amount, expected_amount)), 0)
                 FROM cod_transactions
                 WHERE driver_id = :driver_id AND status = 'driver_holding'"
            );
            $holdStmt->execute([':driver_id' => $driverId]);
            $holdingCodAmount = round((float) $holdStmt->fetchColumn(), 2);
        }

        $handoffReceipts = $this->fetchDriverHandoffReceipts($driverId, $scopeContext);

        return [
            'summary' => [
                'pending_count' => $pendingCount,
                'delivered_count' => $deliveredCount,
                'failed_count' => $failedCount,
                'expected_collect_amount' => round($expectedCollectAmount, 2),
                'holding_cod_amount' => $holdingCodAmount,
            ],
            'handoff_receipts' => $handoffReceipts,
            'shipments' => $shipments,
        ];
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function acknowledgeHandoffReceipt(
        string $receiptPublicId,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        $stmt = $this->pdo->prepare(
            "SELECT wr.*, w.branch_id, w.name AS warehouse_name
             FROM warehouse_receipts wr
             INNER JOIN warehouses w ON w.id = wr.warehouse_id
             WHERE wr.public_id = :public_id
               AND wr.receipt_type = 'outbound_delivery'
             LIMIT 1"
        );
        $stmt->execute([':public_id' => strtoupper(trim($receiptPublicId))]);
        $receipt = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($receipt === false) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy phiếu bàn giao xuất kho giao hàng.', [], 404);
        }
        if ($this->hasColumn('warehouse_receipts', 'driver_id') && (int) ($receipt['driver_id'] ?? 0) !== $driverId) {
            throw new ApiException('403_FORBIDDEN', 'Phiếu bàn giao này không thuộc tài xế hiện tại.', [], 403);
        }

        ScopeGuard::assertBranchAccess($scopeContext, (int) $receipt['branch_id']);

        $receiptId = (int) $receipt['id'];
        $this->writeAuditLog(
            $driverId,
            (int) $receipt['branch_id'],
            'DRIVER_ACK_OUTBOUND_DELIVERY',
            'warehouse_receipts',
            $receiptId,
            null,
            ['receipt_code' => $receipt['receipt_code'], 'acknowledged' => true],
            $ip,
            $userAgent,
        );

        return [
            'public_id' => $receipt['public_id'],
            'receipt_code' => $receipt['receipt_code'],
            'acknowledged' => true,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function completeDelivery(
        string $shipmentPublicId,
        array $payload,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($shipmentPublicId, $payload, $driverId, $scopeContext, $ip, $userAgent): array {
            $shipment = $this->fetchDeliveryShipmentRaw($shipmentPublicId, $driverId, $scopeContext, true);
            $shipmentId = (int) $shipment['id'];
            $branchId = (int) ($shipment['current_branch_id'] ?? $shipment['destination_branch_id']);
            $currentVersion = (int) $shipment['version'];

            if (isset($payload['version']) && (int) $payload['version'] > 0 && (int) $payload['version'] !== $currentVersion) {
                throw new ApiException(
                    '409_VERSION_CONFLICT',
                    'Vận đơn đã được cập nhật phiên bản mới, vui lòng tải lại danh sách.',
                    ['current_version' => $currentVersion],
                    409,
                );
            }

            if ((string) $shipment['status'] !== 'out_for_delivery') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Chỉ có thể xác nhận giao thành công khi vận đơn đang ở trạng thái 'out_for_delivery' (hiện tại: {$shipment['status']}).",
                    ['status' => [$shipment['status']]],
                    422,
                );
            }

            $setClauses = [
                "status = 'delivered'",
                'updated_by = :driver_id',
                'version = version + 1',
            ];
            if ($this->hasColumn('shipments', 'delivered_at')) {
                $setClauses[] = 'delivered_at = NOW()';
            }

            $updStmt = $this->pdo->prepare(
                'UPDATE shipments SET ' . implode(', ', $setClauses) . ' WHERE id = :id AND version = :version'
            );
            $updStmt->execute([
                ':driver_id' => $driverId,
                ':id' => $shipmentId,
                ':version' => $currentVersion,
            ]);

            if ($updStmt->rowCount() === 0) {
                throw new ApiException('409_VERSION_CONFLICT', 'Xung đột phiên bản khi cập nhật giao hàng thành công.', [], 409);
            }

            $codStmt = $this->pdo->prepare(
                "SELECT id, transaction_type, expected_amount, status
                 FROM cod_transactions
                 WHERE shipment_id = :sid
                 FOR UPDATE"
            );
            $codStmt->execute([':sid' => $shipmentId]);
            $codRows = $codStmt->fetchAll(PDO::FETCH_ASSOC);

            $collectedTotal = 0.0;
            $codCols = $this->columnsOf('cod_transactions');
            $codSet = ["status = 'driver_holding'"];
            if (in_array('driver_id', $codCols, true)) {
                $codSet[] = 'driver_id = :driver_id';
            }
            if (in_array('branch_id', $codCols, true)) {
                $codSet[] = 'branch_id = :branch_id';
            }
            if (in_array('collected_amount', $codCols, true)) {
                $codSet[] = 'collected_amount = expected_amount';
            }
            if (in_array('collected_at', $codCols, true)) {
                $codSet[] = 'collected_at = NOW()';
            }
            if (in_array('version', $codCols, true)) {
                $codSet[] = 'version = version + 1';
            }

            $updCod = $this->pdo->prepare(
                'UPDATE cod_transactions SET ' . implode(', ', $codSet) . ' WHERE id = :cid'
            );

            foreach ($codRows as $cod) {
                if ((string) $cod['status'] === 'pending') {
                    $codParams = [':cid' => (int) $cod['id']];
                    if (in_array('driver_id', $codCols, true)) {
                        $codParams[':driver_id'] = $driverId;
                    }
                    if (in_array('branch_id', $codCols, true)) {
                        $codParams[':branch_id'] = $branchId;
                    }
                    $updCod->execute($codParams);
                    $collectedTotal += (float) $cod['expected_amount'];
                } elseif ((string) $cod['status'] === 'driver_holding') {
                    $collectedTotal += (float) $cod['expected_amount'];
                }
            }

            $pinkReceiptUrl = isset($payload['pink_receipt_url']) && trim((string) $payload['pink_receipt_url']) !== ''
                ? trim((string) $payload['pink_receipt_url'])
                : null;
            $receiverName = isset($payload['actual_recipient_name']) && trim((string) $payload['actual_recipient_name']) !== ''
                ? trim((string) $payload['actual_recipient_name'])
                : (string) $shipment['recipient_name'];
            $note = isset($payload['note']) && trim((string) $payload['note']) !== ''
                ? trim((string) $payload['note'])
                : null;

            $descParts = ["Giao hàng thành công cho người nhận: {$receiverName}."];
            if ($collectedTotal > 0) {
                $descParts[] = 'Đã thu hộ: ' . number_format($collectedTotal, 0, ',', '.') . 'đ.';
            }
            if ($note !== null) {
                $descParts[] = 'Ghi chú: ' . $note;
            }
            if ($pinkReceiptUrl !== null) {
                $descParts[] = 'Biên lai hồng: ' . $pinkReceiptUrl;
            }

            $this->insertShipmentStatusHistory(
                $shipmentId,
                'out_for_delivery',
                'delivered',
                $branchId,
                $driverId,
                implode(' ', $descParts),
            );

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_DELIVERED_SHIPMENT',
                'shipments',
                $shipmentId,
                ['status' => 'out_for_delivery', 'version' => $currentVersion],
                [
                    'status' => 'delivered',
                    'collected_amount' => round($collectedTotal, 2),
                    'pink_receipt_url' => $pinkReceiptUrl,
                    'actual_recipient_name' => $receiverName,
                    'version' => $currentVersion + 1,
                ],
                $ip,
                $userAgent,
            );

            $fresh = $this->fetchDeliveryShipmentRaw((string) $shipmentId, $driverId, $scopeContext, false);
            $codMap = $this->fetchCodTransactionsForShipments([$shipmentId]);
            return $this->formatDeliveryShipment($fresh, $codMap[$shipmentId] ?? []);
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function failDelivery(
        string $shipmentPublicId,
        array $payload,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($shipmentPublicId, $payload, $driverId, $scopeContext, $ip, $userAgent): array {
            $shipment = $this->fetchDeliveryShipmentRaw($shipmentPublicId, $driverId, $scopeContext, true);
            $shipmentId = (int) $shipment['id'];
            $branchId = (int) ($shipment['current_branch_id'] ?? $shipment['destination_branch_id']);
            $currentVersion = (int) $shipment['version'];

            if (isset($payload['version']) && (int) $payload['version'] > 0 && (int) $payload['version'] !== $currentVersion) {
                throw new ApiException(
                    '409_VERSION_CONFLICT',
                    'Vận đơn đã thay đổi phiên bản, vui lòng tải lại danh sách.',
                    ['current_version' => $currentVersion],
                    409,
                );
            }

            if ((string) $shipment['status'] !== 'out_for_delivery') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Chỉ có thể báo giao thất bại khi vận đơn đang ở trạng thái 'out_for_delivery'.",
                    ['status' => [$shipment['status']]],
                    422,
                );
            }

            $reason = trim((string) ($payload['reason'] ?? ''));
            $note = isset($payload['note']) && trim((string) $payload['note']) !== ''
                ? trim((string) $payload['note'])
                : null;

            $updStmt = $this->pdo->prepare(
                "UPDATE shipments
                 SET status = 'delivery_failed',
                     updated_by = :driver_id,
                     version = version + 1
                 WHERE id = :id AND version = :version"
            );
            $updStmt->execute([
                ':driver_id' => $driverId,
                ':id' => $shipmentId,
                ':version' => $currentVersion,
            ]);

            if ($updStmt->rowCount() === 0) {
                throw new ApiException('409_VERSION_CONFLICT', 'Xung đột phiên bản khi cập nhật giao thất bại.', [], 409);
            }

            $desc = "Giao hàng không thành công. Lý do: {$reason}." . ($note !== null ? " Ghi chú: {$note}" : '');
            $this->insertShipmentStatusHistory(
                $shipmentId,
                'out_for_delivery',
                'delivery_failed',
                $branchId,
                $driverId,
                $desc,
            );

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_DELIVERY_FAILED',
                'shipments',
                $shipmentId,
                ['status' => 'out_for_delivery', 'version' => $currentVersion],
                [
                    'status' => 'delivery_failed',
                    'reason' => $reason,
                    'note' => $note,
                    'version' => $currentVersion + 1,
                ],
                $ip,
                $userAgent,
            );

            $fresh = $this->fetchDeliveryShipmentRaw((string) $shipmentId, $driverId, $scopeContext, false);
            $codMap = $this->fetchCodTransactionsForShipments([$shipmentId]);
            return $this->formatDeliveryShipment($fresh, $codMap[$shipmentId] ?? []);
        });
    }

    // =========================================================================
    // KHA-62: TÀI XẾ TRUNG CHUYỂN (LINE-HAUL TRANSIT)
    // =========================================================================

    /**
     * @param array<string, mixed> $scopeContext
     * @return list<array<string, mixed>>
     */
    public function listLinehaulTrips(
        int $driverId,
        array $scopeContext,
        ?string $vehiclePlate = null,
    ): array {
        $wrCols = $this->columnsOf('warehouse_receipts');
        $params = [];
        $branchSql = ScopeGuard::applyBranchFilter($scopeContext, 'ow.branch_id', $params);

        $selectParts = [
            'wr.*',
            'ow.code AS origin_warehouse_code',
            'ow.name AS origin_warehouse_name',
            'ow.branch_id AS origin_branch_id',
        ];
        $joins = [
            'INNER JOIN warehouses ow ON ow.id = wr.warehouse_id',
        ];

        if (in_array('target_warehouse_id', $wrCols, true)) {
            $selectParts[] = 'tw.code AS target_warehouse_code, tw.name AS target_warehouse_name, tw.branch_id AS target_branch_id';
            $joins[] = 'LEFT JOIN warehouses tw ON tw.id = wr.target_warehouse_id';
        } else {
            $selectParts[] = 'NULL AS target_warehouse_code, NULL AS target_warehouse_name, NULL AS target_branch_id';
        }

        $hasVehicle = in_array('vehicle_id', $wrCols, true);
        if ($hasVehicle) {
            $selectParts[] = 'v.plate_number AS vehicle_plate, v.vehicle_type, v.max_payload_kg';
            $joins[] = 'LEFT JOIN vehicles v ON v.id = wr.vehicle_id';
        } else {
            $selectParts[] = 'NULL AS vehicle_plate, NULL AS vehicle_type, NULL AS max_payload_kg';
        }

        $partnerCol = in_array('third_party_partner_id', $wrCols, true)
            ? 'third_party_partner_id'
            : (in_array('partner_id', $wrCols, true) ? 'partner_id' : null);
        if ($partnerCol !== null) {
            $selectParts[] = 'p.name AS partner_name';
            $joins[] = "LEFT JOIN third_party_partners p ON p.id = wr.{$partnerCol}";
        } else {
            $selectParts[] = 'NULL AS partner_name';
        }

        $where = [
            "wr.receipt_type = 'outbound_linehaul'",
            "wr.status = 'confirmed'",
            'wr.created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)',
            "({$branchSql})",
        ];
        if (in_array('deleted_at', $wrCols, true)) {
            $where[] = 'wr.deleted_at IS NULL';
        }

        if (in_array('driver_id', $wrCols, true)) {
            $params[':driver_id'] = $driverId;
            $plateFilter = '';
            if ($hasVehicle && $vehiclePlate !== null && trim($vehiclePlate) !== '') {
                $normalizedPlate = strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', $vehiclePlate));
                if ($normalizedPlate !== '') {
                    $plateFilter = " OR REPLACE(REPLACE(UPPER(COALESCE(v.plate_number, '')), '-', ''), ' ', '') = :plate";
                    $params[':plate'] = $normalizedPlate;
                }
            }
            $where[] = "(wr.driver_id = :driver_id OR wr.driver_id IS NULL{$plateFilter})";
        }

        $sql = 'SELECT ' . implode(', ', $selectParts) .
            ' FROM warehouse_receipts wr ' . implode(' ', $joins) .
            ' WHERE ' . implode(' AND ', $where) .
            ' ORDER BY wr.id DESC LIMIT 50';

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $receipts = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if ($receipts === []) {
            return [];
        }

        $receiptIds = array_map(static fn (array $r): int => (int) $r['id'], $receipts);
        $transitStates = $this->fetchLinehaulAuditStates($receiptIds);

        $trips = [];
        foreach ($receipts as $r) {
            $rid = (int) $r['id'];
            $items = $this->fetchLinehaulReceiptItems($rid);
            $auditState = $transitStates[$rid] ?? ['departed_at' => null, 'arrived_at' => null];

            $transitStatus = 'ready_to_depart';
            if ($auditState['arrived_at'] !== null) {
                $transitStatus = 'arrived';
            } elseif ($auditState['departed_at'] !== null) {
                $transitStatus = 'in_transit';
            }

            $trips[] = [
                'public_id' => $r['public_id'],
                'receipt_code' => $r['receipt_code'],
                'origin_warehouse_id' => (int) $r['warehouse_id'],
                'origin_warehouse_code' => $r['origin_warehouse_code'],
                'origin_warehouse_name' => $r['origin_warehouse_name'],
                'target_warehouse_id' => !empty($r['target_warehouse_id']) ? (int) $r['target_warehouse_id'] : null,
                'target_warehouse_code' => $r['target_warehouse_code'],
                'target_warehouse_name' => $r['target_warehouse_name'] ?? 'Kho trung chuyển đích',
                'vehicle_plate' => $r['vehicle_plate'],
                'vehicle_type' => $r['vehicle_type'],
                'partner_name' => $r['partner_name'],
                'total_shipments' => (int) ($r['total_shipments'] ?? 0),
                'total_bags' => (int) ($r['total_bags'] ?? 0),
                'total_weight_gram' => (int) ($r['total_weight_gram'] ?? 0),
                'note' => $r['note'] ?? null,
                'confirmed_at' => $r['confirmed_at'] ?? $r['created_at'],
                'transit_status' => $transitStatus,
                'departed_at' => $auditState['departed_at'],
                'arrived_at' => $auditState['arrived_at'],
                'version' => (int) ($r['version'] ?? 1),
                'items' => $items,
            ];
        }

        return $trips;
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function departLinehaul(
        string $receiptPublicId,
        array $payload,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($receiptPublicId, $payload, $driverId, $scopeContext, $ip, $userAgent): array {
            $receipt = $this->fetchLinehaulReceiptRaw($receiptPublicId, $scopeContext, true);
            $receiptId = (int) $receipt['id'];
            $branchId = (int) $receipt['origin_branch_id'];

            if ($this->hasColumn('warehouse_receipts', 'driver_id') && empty($receipt['driver_id'])) {
                $upd = $this->pdo->prepare('UPDATE warehouse_receipts SET driver_id = :driver_id WHERE id = :id');
                $upd->execute([':driver_id' => $driverId, ':id' => $receiptId]);
            }

            $note = isset($payload['note']) && trim((string) $payload['note']) !== ''
                ? trim((string) $payload['note'])
                : null;

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_LINEHAUL_DEPARTED',
                'warehouse_receipts',
                $receiptId,
                null,
                [
                    'receipt_code' => $receipt['receipt_code'],
                    'departed_at' => date('Y-m-d H:i:s'),
                    'note' => $note,
                ],
                $ip,
                $userAgent,
            );

            return [
                'public_id' => $receipt['public_id'],
                'receipt_code' => $receipt['receipt_code'],
                'transit_status' => 'in_transit',
                'departed_at' => date('Y-m-d H:i:s'),
            ];
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function arriveLinehaul(
        string $receiptPublicId,
        array $payload,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($receiptPublicId, $payload, $driverId, $scopeContext, $ip, $userAgent): array {
            $receipt = $this->fetchLinehaulReceiptRaw($receiptPublicId, $scopeContext, true);
            $receiptId = (int) $receipt['id'];
            $branchId = (int) ($receipt['target_branch_id'] ?? $receipt['origin_branch_id']);
            $targetWarehouseName = (string) ($receipt['target_warehouse_name'] ?? 'kho đích');

            $note = isset($payload['note']) && trim((string) $payload['note']) !== ''
                ? trim((string) $payload['note'])
                : null;

            $items = $this->fetchLinehaulReceiptItems($receiptId);
            foreach ($items as $item) {
                if (!empty($item['shipment_id'])) {
                    $this->insertShipmentStatusHistory(
                        (int) $item['shipment_id'],
                        'in_transit',
                        'in_transit',
                        $branchId,
                        $driverId,
                        "Xe trung chuyển ({$receipt['receipt_code']}) đã cập bến {$targetWarehouseName}, chờ thủ kho quét nhập." . ($note !== null ? " Ghi chú: {$note}" : ''),
                    );
                }
            }

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_LINEHAUL_ARRIVED',
                'warehouse_receipts',
                $receiptId,
                null,
                [
                    'receipt_code' => $receipt['receipt_code'],
                    'arrived_at' => date('Y-m-d H:i:s'),
                    'note' => $note,
                ],
                $ip,
                $userAgent,
            );

            return [
                'public_id' => $receipt['public_id'],
                'receipt_code' => $receipt['receipt_code'],
                'transit_status' => 'arrived',
                'arrived_at' => date('Y-m-d H:i:s'),
            ];
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function reportLinehaulIncident(
        array $payload,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($payload, $driverId, $scopeContext, $ip, $userAgent): array {
            $trackingCode = isset($payload['tracking_code']) ? strtoupper(trim((string) $payload['tracking_code'])) : '';
            $receiptPublicId = isset($payload['receipt_public_id']) ? strtoupper(trim((string) $payload['receipt_public_id'])) : '';
            $shipDeletedSql = $this->hasColumn('shipments', 'deleted_at') ? ' AND s.deleted_at IS NULL' : '';

            $shipment = null;
            if ($trackingCode !== '') {
                $sStmt = $this->pdo->prepare(
                    "SELECT s.id, s.public_id, s.tracking_code, s.current_branch_id, s.origin_branch_id, s.status, s.version
                     FROM shipments s
                     WHERE s.tracking_code = :code{$shipDeletedSql}
                     LIMIT 1 FOR UPDATE"
                );
                $sStmt->execute([':code' => $trackingCode]);
                $shipment = $sStmt->fetch(PDO::FETCH_ASSOC) ?: null;
            } elseif ($receiptPublicId !== '') {
                $rStmt = $this->pdo->prepare(
                    "SELECT s.id, s.public_id, s.tracking_code, s.current_branch_id, s.origin_branch_id, s.status, s.version
                     FROM warehouse_receipts wr
                     INNER JOIN warehouse_receipt_items wri ON wri.receipt_id = wr.id
                     LEFT JOIN manifest_bag_items bi ON bi.bag_id = wri.bag_id
                     INNER JOIN shipments s ON s.id = COALESCE(wri.shipment_id, bi.shipment_id)
                     WHERE wr.public_id = :pid{$shipDeletedSql}
                     LIMIT 1 FOR UPDATE"
                );
                $rStmt->execute([':pid' => $receiptPublicId]);
                $shipment = $rStmt->fetch(PDO::FETCH_ASSOC) ?: null;
            }

            if ($shipment === null) {
                throw new ApiException(
                    '404_NOT_FOUND',
                    'Không tìm thấy vận đơn tương ứng trong chuyến trung chuyển để gắn sự cố.',
                    ['tracking_code' => ['Vui lòng nhập đúng mã vận đơn hoặc chọn chuyến trung chuyển có kiện hàng.']],
                    404,
                );
            }

            $shipmentId = (int) $shipment['id'];
            $branchId = (int) ($shipment['current_branch_id'] ?? $shipment['origin_branch_id']);
            $incidentPublicId = UlidGenerator::generate();
            $incidentCode = 'INC-' . date('ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
            $incidentType = (string) ($payload['incident_type'] ?? 'other');
            $severity = (string) ($payload['severity'] ?? 'medium');
            $description = trim((string) ($payload['description'] ?? ''));
            $evidenceUrls = is_array($payload['evidence_urls'] ?? null) ? array_values($payload['evidence_urls']) : [];

            $incCols = $this->columnsOf('shipment_incidents');
            $data = [
                'public_id' => $incidentPublicId,
                'incident_code' => $incidentCode,
                'shipment_id' => $shipmentId,
                'branch_id' => $branchId,
                'reported_by' => $driverId,
                'incident_type' => $incidentType,
                'severity' => $severity,
                'status' => 'reported',
                'description' => $description,
                'evidence_urls' => json_encode($evidenceUrls, JSON_UNESCAPED_UNICODE),
                'created_at' => date('Y-m-d H:i:s'),
                'updated_at' => date('Y-m-d H:i:s'),
            ];

            $insertCols = [];
            $insertPlaceholders = [];
            $insertParams = [];
            foreach ($data as $col => $val) {
                if (in_array($col, $incCols, true)) {
                    $insertCols[] = $col;
                    $insertPlaceholders[] = ':' . $col;
                    $insertParams[':' . $col] = $val;
                }
            }

            $insSql = 'INSERT INTO shipment_incidents (' . implode(', ', $insertCols) . ') VALUES (' . implode(', ', $insertPlaceholders) . ')';
            $insStmt = $this->pdo->prepare($insSql);
            $insStmt->execute($insertParams);
            $incidentId = (int) $this->pdo->lastInsertId();

            $markIncident = !array_key_exists('mark_shipment_incident', $payload) || (bool) $payload['mark_shipment_incident'];
            if ($markIncident && (string) $shipment['status'] !== 'incident') {
                $fromStatus = (string) $shipment['status'];
                $updShip = $this->pdo->prepare(
                    "UPDATE shipments
                     SET status = 'incident',
                         updated_by = :driver_id,
                         version = version + 1
                     WHERE id = :id"
                );
                $updShip->execute([':driver_id' => $driverId, ':id' => $shipmentId]);

                $this->insertShipmentStatusHistory(
                    $shipmentId,
                    $fromStatus,
                    'incident',
                    $branchId,
                    $driverId,
                    "Tài xế trung chuyển báo cáo sự cố ({$incidentCode} - {$incidentType}): {$description}",
                );
            }

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_REPORT_LINEHAUL_INCIDENT',
                'shipment_incidents',
                $incidentId,
                null,
                [
                    'incident_code' => $incidentCode,
                    'tracking_code' => $shipment['tracking_code'],
                    'incident_type' => $incidentType,
                    'severity' => $severity,
                ],
                $ip,
                $userAgent,
            );

            return [
                'public_id' => $incidentPublicId,
                'incident_code' => $incidentCode,
                'tracking_code' => $shipment['tracking_code'],
                'incident_type' => $incidentType,
                'severity' => $severity,
                'status' => 'reported',
            ];
        });
    }

    // =========================================================================
    // KHA-63: GHI NHẬN TỌA ĐỘ GPS THEO LÔ (BATCH)
    // =========================================================================

    /**
     * @param array<string, mixed> $scopeContext
     * @param list<array<string, mixed>> $points
     */
    public function recordGpsBatch(
        int $driverId,
        array $scopeContext,
        array $points,
        ?string $deviceId = null,
    ): int {
        if ($points === []) {
            return 0;
        }

        $cols = $this->columnsOf('driver_gps_logs');
        if ($cols === []) {
            return 0;
        }

        $branchId = isset($scopeContext['active_branch_id']) && is_int($scopeContext['active_branch_id'])
            ? $scopeContext['active_branch_id']
            : null;

        $timeCol = in_array('recorded_at', $cols, true)
            ? 'recorded_at'
            : (in_array('logged_at', $cols, true) ? 'logged_at' : (in_array('created_at', $cols, true) ? 'created_at' : null));
        $accCol = in_array('accuracy_m', $cols, true) ? 'accuracy_m' : (in_array('accuracy', $cols, true) ? 'accuracy' : null);
        $speedCol = in_array('speed_kmh', $cols, true) ? 'speed_kmh' : (in_array('speed', $cols, true) ? 'speed' : null);

        $slice = array_slice($points, 0, 100);
        $inserted = 0;

        foreach ($slice as $pt) {
            if (!isset($pt['latitude'], $pt['longitude']) || !is_numeric($pt['latitude']) || !is_numeric($pt['longitude'])) {
                continue;
            }

            $recordedAt = date('Y-m-d H:i:s');
            if (!empty($pt['recorded_at'])) {
                $ts = strtotime((string) $pt['recorded_at']);
                if ($ts !== false) {
                    $recordedAt = date('Y-m-d H:i:s', $ts);
                }
            }

            $rowMap = [
                'driver_id' => $driverId,
                'branch_id' => $branchId,
                'shipment_id' => isset($pt['shipment_id']) && is_numeric($pt['shipment_id']) ? (int) $pt['shipment_id'] : null,
                'latitude' => round((float) $pt['latitude'], 7),
                'longitude' => round((float) $pt['longitude'], 7),
                'heading' => isset($pt['heading']) && is_numeric($pt['heading']) ? round((float) $pt['heading'], 2) : null,
                'device_id' => $deviceId,
            ];
            if ($accCol !== null) {
                $rowMap[$accCol] = isset($pt['accuracy']) && is_numeric($pt['accuracy']) ? round((float) $pt['accuracy'], 2) : null;
            }
            if ($speedCol !== null) {
                $rowMap[$speedCol] = isset($pt['speed']) && is_numeric($pt['speed']) ? round((float) $pt['speed'], 2) : null;
            }
            if ($timeCol !== null) {
                $rowMap[$timeCol] = $recordedAt;
            }
            if (in_array('created_at', $cols, true) && $timeCol !== 'created_at') {
                $rowMap['created_at'] = date('Y-m-d H:i:s');
            }

            $cNames = [];
            $cPlaceholders = [];
            $cParams = [];
            foreach ($rowMap as $col => $val) {
                if (in_array($col, $cols, true)) {
                    $cNames[] = $col;
                    $cPlaceholders[] = ':' . $col;
                    $cParams[':' . $col] = $val;
                }
            }

            if ($cNames !== []) {
                $stmt = $this->pdo->prepare(
                    'INSERT INTO driver_gps_logs (' . implode(', ', $cNames) . ') VALUES (' . implode(', ', $cPlaceholders) . ')'
                );
                $stmt->execute($cParams);
                $inserted++;
            }
        }

        return $inserted;
    }

    // =========================================================================
    // PRIVATE HELPERS
    // =========================================================================

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    private function fetchDeliveryShipmentRaw(string $identifier, int $driverId, array $scopeContext, bool $forUpdate): array
    {
        if (ctype_digit($identifier)) {
            $where = 's.id = :id';
            $params = [':id' => (int) $identifier];
        } elseif (preg_match('/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i', $identifier) === 1) {
            $where = 's.public_id = :id';
            $params = [':id' => strtoupper($identifier)];
        } else {
            $where = 's.tracking_code = :id';
            $params = [':id' => strtoupper($identifier)];
        }

        $deletedSql = $this->hasColumn('shipments', 'deleted_at') ? ' AND s.deleted_at IS NULL' : '';
        $lock = $forUpdate ? ' FOR UPDATE' : '';
        $sql = "SELECT s.*,
                       ob.code AS origin_branch_code, ob.name AS origin_branch_name,
                       db.code AS destination_branch_code, db.name AS destination_branch_name,
                       p.name AS province_name, d.name AS district_name, w.name AS ward_name
                FROM shipments s
                LEFT JOIN branches ob ON ob.id = s.origin_branch_id
                LEFT JOIN branches db ON db.id = s.destination_branch_id
                LEFT JOIN provinces p ON p.id = s.recipient_province_id
                LEFT JOIN districts d ON d.id = s.recipient_district_id
                LEFT JOIN wards w ON w.id = s.recipient_ward_id
                WHERE {$where}{$deletedSql}
                LIMIT 1{$lock}";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy vận đơn giao hàng.', [], 404);
        }
        if ((int) ($row['assigned_driver_id'] ?? 0) !== $driverId) {
            throw new ApiException('403_FORBIDDEN', 'Vận đơn này không được phân công cho bạn.', [], 403);
        }

        $branchToCheck = (int) ($row['current_branch_id'] ?? $row['destination_branch_id']);
        ScopeGuard::assertBranchAccess($scopeContext, $branchToCheck);

        return $row;
    }

    /**
     * @param list<int> $shipmentIds
     * @return array<int, list<array<string, mixed>>>
     */
    private function fetchCodTransactionsForShipments(array $shipmentIds): array
    {
        if ($shipmentIds === []) {
            return [];
        }

        $ph = [];
        $params = [];
        foreach (array_values($shipmentIds) as $idx => $sid) {
            $k = ':sid_' . $idx;
            $ph[] = $k;
            $params[$k] = $sid;
        }

        $stmt = $this->pdo->prepare(
            'SELECT id, shipment_id, transaction_type, expected_amount, collected_amount, status
             FROM cod_transactions
             WHERE shipment_id IN (' . implode(', ', $ph) . ')'
        );
        $stmt->execute($params);

        $map = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $sid = (int) $row['shipment_id'];
            $map[$sid][] = $row;
        }

        return $map;
    }

    /**
     * @param array<string, mixed> $row
     * @param list<array<string, mixed>> $codRows
     * @return array<string, mixed>
     */
    private function formatDeliveryShipment(array $row, array $codRows): array
    {
        $fullAddr = implode(', ', array_filter([
            $row['recipient_address'] ?? null,
            $row['ward_name'] ?? null,
            $row['district_name'] ?? null,
            $row['province_name'] ?? null,
        ]));

        $amountToCollect = 0.0;
        $collectedAmount = 0.0;
        if ($codRows !== []) {
            foreach ($codRows as $c) {
                if ((string) $c['status'] === 'pending') {
                    $amountToCollect += (float) $c['expected_amount'];
                } elseif (in_array((string) $c['status'], ['driver_holding', 'collected_by_branch', 'settled'], true)) {
                    $collectedAmount += (float) ($c['collected_amount'] ?? $c['expected_amount']);
                }
            }
        } else {
            $amountToCollect = (float) ($row['cod_amount'] ?? 0);
            if (($row['payment_method'] ?? '') === 'ngttn') {
                $amountToCollect += (float) ($row['total_freight_amount'] ?? 0);
            }
        }

        $recipientPhone = null;
        if (!empty($row['recipient_phone_encrypted'])) {
            try {
                $recipientPhone = Crypto::decrypt((string) $row['recipient_phone_encrypted']);
            } catch (Throwable) {
                $recipientPhone = null;
            }
        }

        return [
            'id' => (int) $row['id'],
            'public_id' => $row['public_id'],
            'tracking_code' => $row['tracking_code'],
            'recipient_name' => $row['recipient_name'],
            'recipient_phone' => $recipientPhone,
            'recipient_phone_masked' => $row['recipient_phone_masked'],
            'recipient_address' => $row['recipient_address'],
            'full_recipient_address' => $fullAddr,
            'parcel_count' => (int) ($row['parcel_count'] ?? 1),
            'chargeable_weight_gram' => (int) ($row['chargeable_weight_gram'] ?? 0),
            'payment_method' => $row['payment_method'] ?? 'ngtts',
            'total_freight_amount' => (float) ($row['total_freight_amount'] ?? 0),
            'cod_amount' => (float) ($row['cod_amount'] ?? 0),
            'amount_to_collect' => round($amountToCollect, 2),
            'collected_amount' => round($collectedAmount, 2),
            'is_priority' => ((int) ($row['is_priority'] ?? 0)) === 1,
            'status' => $row['status'],
            'version' => (int) ($row['version'] ?? 1),
            'updated_at' => $row['updated_at'] ?? null,
        ];
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return list<array<string, mixed>>
     */
    private function fetchDriverHandoffReceipts(int $driverId, array $scopeContext): array
    {
        $wrCols = $this->columnsOf('warehouse_receipts');
        if (!in_array('driver_id', $wrCols, true)) {
            return [];
        }

        $params = [':driver_id' => $driverId];
        $branchSql = ScopeGuard::applyBranchFilter($scopeContext, 'w.branch_id', $params);
        $deletedSql = in_array('deleted_at', $wrCols, true) ? ' AND wr.deleted_at IS NULL' : '';

        $stmt = $this->pdo->prepare(
            "SELECT wr.*, w.code AS warehouse_code, w.name AS warehouse_name
             FROM warehouse_receipts wr
             INNER JOIN warehouses w ON w.id = wr.warehouse_id
             WHERE wr.receipt_type = 'outbound_delivery'
               AND wr.driver_id = :driver_id
               AND wr.status = 'confirmed'
               AND wr.created_at >= DATE_SUB(NOW(), INTERVAL 3 DAY)
               AND ({$branchSql}){$deletedSql}
             ORDER BY wr.id DESC
             LIMIT 10"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn (array $r): int => (int) $r['id'], $rows);
        $ph = implode(', ', $ids);
        $ackStmt = $this->pdo->query(
            "SELECT DISTINCT record_id
             FROM audit_logs
             WHERE action = 'DRIVER_ACK_OUTBOUND_DELIVERY'
               AND table_name = 'warehouse_receipts'
               AND record_id IN ({$ph})"
        );
        $ackedIds = array_map('intval', $ackStmt->fetchAll(PDO::FETCH_COLUMN));

        $list = [];
        foreach ($rows as $r) {
            $rid = (int) $r['id'];
            $list[] = [
                'public_id' => $r['public_id'],
                'receipt_code' => $r['receipt_code'],
                'warehouse_code' => $r['warehouse_code'],
                'warehouse_name' => $r['warehouse_name'],
                'total_shipments' => (int) ($r['total_shipments'] ?? 0),
                'confirmed_at' => $r['confirmed_at'] ?? $r['created_at'],
                'acknowledged' => in_array($rid, $ackedIds, true),
            ];
        }

        return $list;
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    private function fetchLinehaulReceiptRaw(string $publicId, array $scopeContext, bool $forUpdate): array
    {
        $wrCols = $this->columnsOf('warehouse_receipts');
        $hasTarget = in_array('target_warehouse_id', $wrCols, true);
        $deletedSql = in_array('deleted_at', $wrCols, true) ? ' AND wr.deleted_at IS NULL' : '';
        $lock = $forUpdate ? ' FOR UPDATE' : '';

        $targetSelect = $hasTarget
            ? 'tw.branch_id AS target_branch_id, tw.name AS target_warehouse_name'
            : 'NULL AS target_branch_id, NULL AS target_warehouse_name';
        $targetJoin = $hasTarget
            ? 'LEFT JOIN warehouses tw ON tw.id = wr.target_warehouse_id'
            : '';

        $stmt = $this->pdo->prepare(
            "SELECT wr.*,
                    ow.branch_id AS origin_branch_id, ow.name AS origin_warehouse_name,
                    {$targetSelect}
             FROM warehouse_receipts wr
             INNER JOIN warehouses ow ON ow.id = wr.warehouse_id
             {$targetJoin}
             WHERE wr.public_id = :pid
               AND wr.receipt_type = 'outbound_linehaul'
               AND wr.status = 'confirmed'{$deletedSql}
             LIMIT 1{$lock}"
        );
        $stmt->execute([':pid' => strtoupper(trim($publicId))]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy chuyến trung chuyển.', [], 404);
        }

        ScopeGuard::assertBranchAccess($scopeContext, (int) $row['origin_branch_id']);
        return $row;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function fetchLinehaulReceiptItems(int $receiptId): array
    {
        $wriCols = $this->columnsOf('warehouse_receipt_items');
        $hasBag = in_array('bag_id', $wriCols, true);

        $where = ['wri.receipt_id = :rid'];
        if (in_array('removed_at', $wriCols, true)) {
            $where[] = 'wri.removed_at IS NULL';
        }
        if (in_array('deleted_at', $wriCols, true)) {
            $where[] = 'wri.deleted_at IS NULL';
        }

        $bagSelect = $hasBag
            ? 'wri.bag_id, mb.bag_code, mb.seal_number, mb.total_shipments AS bag_shipment_count, mb.total_weight_gram AS bag_weight_gram, mb.status AS bag_status'
            : 'NULL AS bag_id, NULL AS bag_code, NULL AS seal_number, 0 AS bag_shipment_count, 0 AS bag_weight_gram, NULL AS bag_status';
        $bagJoin = $hasBag ? 'LEFT JOIN manifest_bags mb ON mb.id = wri.bag_id' : '';

        $stmt = $this->pdo->prepare(
            "SELECT wri.id, wri.shipment_id,
                    s.tracking_code, s.recipient_name, s.chargeable_weight_gram AS shipment_weight_gram, s.status AS shipment_status,
                    {$bagSelect}
             FROM warehouse_receipt_items wri
             LEFT JOIN shipments s ON s.id = wri.shipment_id
             {$bagJoin}
             WHERE " . implode(' AND ', $where) . '
             ORDER BY wri.id ASC'
        );
        $stmt->execute([':rid' => $receiptId]);

        $items = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $isBag = $r['bag_id'] !== null;
            $items[] = [
                'id' => (int) $r['id'],
                'item_type' => $isBag ? 'bag' : 'shipment',
                'shipment_id' => $r['shipment_id'] !== null ? (int) $r['shipment_id'] : null,
                'bag_id' => $r['bag_id'] !== null ? (int) $r['bag_id'] : null,
                'code' => $isBag
                    ? (string) ($r['seal_number'] ?? $r['bag_code'] ?? '')
                    : (string) ($r['tracking_code'] ?? ''),
                'subtitle' => $isBag
                    ? ('Túi Seal • ' . (int) ($r['bag_shipment_count'] ?? 0) . ' đơn')
                    : ('Vận đơn lẻ • ' . (string) ($r['recipient_name'] ?? '')),
                'weight_gram' => $isBag
                    ? (int) ($r['bag_weight_gram'] ?? 0)
                    : (int) ($r['shipment_weight_gram'] ?? 0),
                'status' => $isBag
                    ? (string) ($r['bag_status'] ?? 'in_transit')
                    : (string) ($r['shipment_status'] ?? 'in_transit'),
            ];
        }

        return $items;
    }

    /**
     * @param list<int> $receiptIds
     * @return array<int, array{departed_at: ?string, arrived_at: ?string}>
     */
    private function fetchLinehaulAuditStates(array $receiptIds): array
    {
        $ph = implode(', ', $receiptIds);
        $stmt = $this->pdo->query(
            "SELECT record_id, action, created_at
             FROM audit_logs
             WHERE table_name = 'warehouse_receipts'
               AND action IN ('DRIVER_LINEHAUL_DEPARTED', 'DRIVER_LINEHAUL_ARRIVED')
               AND record_id IN ({$ph})
             ORDER BY id ASC"
        );

        $map = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $rid = (int) $row['record_id'];
            $map[$rid] ??= ['departed_at' => null, 'arrived_at' => null];
            if ($row['action'] === 'DRIVER_LINEHAUL_DEPARTED') {
                $map[$rid]['departed_at'] = (string) $row['created_at'];
            } elseif ($row['action'] === 'DRIVER_LINEHAUL_ARRIVED') {
                $map[$rid]['arrived_at'] = (string) $row['created_at'];
            }
        }

        return $map;
    }

    private function insertShipmentStatusHistory(
        int $shipmentId,
        ?string $fromStatus,
        string $toStatus,
        ?int $branchId,
        ?int $actorId,
        string $description,
    ): void {
        $stmt = $this->pdo->prepare(
            'INSERT INTO shipment_status_history
                (shipment_id, from_status, to_status, branch_id, actor_id, description, is_public_visible, occurred_at, created_at)
             VALUES
                (:shipment_id, :from_status, :to_status, :branch_id, :actor_id, :description, 1, NOW(), NOW())'
        );
        $stmt->execute([
            ':shipment_id' => $shipmentId,
            ':from_status' => $fromStatus,
            ':to_status' => $toStatus,
            ':branch_id' => $branchId,
            ':actor_id' => $actorId,
            ':description' => $description,
        ]);
    }

    /**
     * @param array<string, mixed>|null $oldValues
     * @param array<string, mixed>|null $newValues
     */
    private function writeAuditLog(
        int $userId,
        ?int $branchId,
        string $action,
        string $tableName,
        int $recordId,
        ?array $oldValues,
        ?array $newValues,
        string $ip,
        ?string $userAgent,
    ): void {
        $stmt = $this->pdo->prepare(
            'INSERT INTO audit_logs (user_id, branch_id, action, table_name, record_id, old_values, new_values, ip_address, user_agent)
             VALUES (:user_id, :branch_id, :action, :table_name, :record_id, :old_values, :new_values, :ip_address, :user_agent)'
        );
        $stmt->execute([
            ':user_id' => $userId,
            ':branch_id' => $branchId,
            ':action' => $action,
            ':table_name' => $tableName,
            ':record_id' => $recordId,
            ':old_values' => $oldValues !== null ? json_encode($oldValues, JSON_UNESCAPED_UNICODE) : null,
            ':new_values' => $newValues !== null ? json_encode($newValues, JSON_UNESCAPED_UNICODE) : null,
            ':ip_address' => $ip,
            ':user_agent' => $userAgent !== null ? mb_substr($userAgent, 0, 255) : null,
        ]);
    }
}