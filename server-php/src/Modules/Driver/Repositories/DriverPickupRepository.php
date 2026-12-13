<?php

declare(strict_types=1);

namespace App\Modules\Driver\Repositories;

use App\Core\ApiException;
use App\Core\Crypto;
use App\Core\Database;
use App\Core\ScopeGuard;
use App\Core\UlidGenerator;
use App\Modules\Shipment\DTOs\CreateShipmentDto;
use App\Modules\Shipment\Repositories\ShipmentRepository;
use App\Modules\Shipment\Repositories\TrackingRangeRepository;
use App\Modules\Shipment\Services\ShipmentPricingService;
use PDO;
use Throwable;

final class DriverPickupRepository
{
    /** @var array<string, list<string>> */
    private array $columnCache = [];

    public function __construct(
        private readonly PDO $pdo,
        private readonly ShipmentRepository $shipmentRepository,
        private readonly TrackingRangeRepository $trackingRangeRepository,
        private readonly ShipmentPricingService $pricingService,
    ) {
    }

    private function hasColumn(string $table, string $column): bool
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

        return in_array($column, $this->columnCache[$table], true);
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return list<array<string, mixed>>
     */
    public function listAssignedPickups(
        int $driverId,
        array $scopeContext,
        ?string $status = null,
        ?string $search = null,
    ): array {
        $params = [':driver_id' => $driverId];
        $where = [
            'pr.assigned_driver_id = :driver_id',
            ScopeGuard::applyBranchFilter($scopeContext, 'pr.branch_id', $params),
        ];

        if ($this->hasColumn('pickup_requests', 'deleted_at')) {
            $where[] = 'pr.deleted_at IS NULL';
        }

        if ($status !== null && $status !== '' && $status !== 'all') {
            $where[] = 'pr.status = :status';
            $params[':status'] = $status;
        }

        if ($search !== null && trim($search) !== '') {
            $kw = '%' . trim($search) . '%';
            $where[] = '(pr.request_code LIKE :s1 OR pr.sender_name LIKE :s2 OR pr.sender_phone_masked LIKE :s3 OR pr.pickup_address LIKE :s4)';
            $params[':s1'] = $kw;
            $params[':s2'] = $kw;
            $params[':s3'] = $kw;
            $params[':s4'] = $kw;
        }

        $shipDeletedSql = $this->hasColumn('shipments', 'deleted_at') ? ' AND s.deleted_at IS NULL' : '';
        $whereSql = implode(' AND ', $where);
        $sql = "SELECT pr.*,
                       b.code AS branch_code,
                       b.name AS branch_name,
                       p.name AS province_name,
                       d.name AS district_name,
                       w.name AS ward_name,
                       (
                           SELECT COUNT(*)
                           FROM shipments s
                           WHERE s.pickup_request_id = pr.id{$shipDeletedSql}
                       ) AS shipment_count,
                       TIMESTAMPDIFF(MINUTE, NOW(), pr.sla_deadline_at) AS minutes_remaining,
                       CASE
                           WHEN pr.status IN ('assigned', 'accepted') AND pr.sla_deadline_at < NOW() THEN 1
                           ELSE 0
                       END AS is_sla_breached,
                       CASE
                           WHEN pr.status IN ('assigned', 'accepted')
                                AND pr.sla_deadline_at >= NOW()
                                AND pr.sla_deadline_at <= DATE_ADD(NOW(), INTERVAL 30 MINUTE) THEN 1
                           ELSE 0
                       END AS is_sla_warning
                FROM pickup_requests pr
                INNER JOIN branches b ON b.id = pr.branch_id
                LEFT JOIN provinces p ON p.id = pr.province_id
                LEFT JOIN districts d ON d.id = pr.district_id
                LEFT JOIN wards w ON w.id = pr.ward_id
                WHERE {$whereSql}
                ORDER BY
                    FIELD(pr.status, 'accepted', 'assigned', 'picked_up', 'pickup_failed', 'cancelled'),
                    is_sla_breached DESC,
                    is_sla_warning DESC,
                    pr.sla_deadline_at ASC,
                    pr.id DESC
                LIMIT 100";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        $items = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $items[] = $this->formatPickup($row, []);
        }

        return $items;
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function findAssignedPickupDetail(string $identifier, int $driverId, array $scopeContext): array
    {
        $row = $this->fetchAssignedRaw($identifier, $driverId, $scopeContext, false);
        $shipments = $this->fetchLinkedShipments((int) $row['id']);

        return $this->formatPickup($row, $shipments);
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function acceptPickup(
        string $identifier,
        int $expectedVersion,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($identifier, $expectedVersion, $driverId, $scopeContext, $ip, $userAgent): array {
            $row = $this->fetchAssignedRaw($identifier, $driverId, $scopeContext, true);
            $pickupId = (int) $row['id'];
            $branchId = (int) $row['branch_id'];

            if ((int) $row['version'] !== $expectedVersion) {
                throw new ApiException(
                    '409_VERSION_CONFLICT',
                    'Lệnh lấy hàng đã thay đổi phiên bản, vui lòng tải lại danh sách.',
                    ['current_version' => (int) $row['version']],
                    409,
                );
            }

            if ((string) $row['status'] !== 'assigned') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Chỉ có thể nhận lệnh khi yêu cầu đang ở trạng thái chờ tài xế xác nhận (assigned).',
                    ['status' => [$row['status']]],
                    422,
                );
            }

            $stmt = $this->pdo->prepare(
                "UPDATE pickup_requests
                 SET status = 'accepted',
                     version = version + 1
                 WHERE id = :id AND version = :version"
            );
            $stmt->execute([':id' => $pickupId, ':version' => $expectedVersion]);

            if ($stmt->rowCount() === 0) {
                throw new ApiException('409_VERSION_CONFLICT', 'Xung đột phiên bản khi nhận lệnh lấy hàng.', [], 409);
            }

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_ACCEPT_PICKUP',
                'pickup_requests',
                $pickupId,
                ['status' => 'assigned', 'version' => $expectedVersion],
                ['status' => 'accepted', 'version' => $expectedVersion + 1],
                $ip,
                $userAgent,
            );

            return $this->findAssignedPickupDetail((string) $pickupId, $driverId, $scopeContext);
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function rejectOrFailPickup(
        string $identifier,
        string $reason,
        int $expectedVersion,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($identifier, $reason, $expectedVersion, $driverId, $scopeContext, $ip, $userAgent): array {
            $row = $this->fetchAssignedRaw($identifier, $driverId, $scopeContext, true);
            $pickupId = (int) $row['id'];
            $branchId = (int) $row['branch_id'];
            $currentStatus = (string) $row['status'];

            if ((int) $row['version'] !== $expectedVersion) {
                throw new ApiException(
                    '409_VERSION_CONFLICT',
                    'Lệnh lấy hàng đã thay đổi phiên bản, vui lòng tải lại danh sách.',
                    ['current_version' => (int) $row['version']],
                    409,
                );
            }

            $cleanReason = trim($reason);
            if ($currentStatus === 'assigned') {
                $stmt = $this->pdo->prepare(
                    "UPDATE pickup_requests
                     SET status = 'pending',
                         assigned_driver_id = NULL,
                         assigned_by = NULL,
                         assigned_at = NULL,
                         failure_reason = :reason,
                         version = version + 1
                     WHERE id = :id AND version = :version"
                );
                $stmt->execute([
                    ':reason' => $cleanReason,
                    ':id' => $pickupId,
                    ':version' => $expectedVersion,
                ]);

                if ($stmt->rowCount() === 0) {
                    throw new ApiException('409_VERSION_CONFLICT', 'Xung đột phiên bản khi từ chối lệnh lấy hàng.', [], 409);
                }

                $this->writeAuditLog(
                    $driverId,
                    $branchId,
                    'DRIVER_REJECT_PICKUP',
                    'pickup_requests',
                    $pickupId,
                    ['status' => 'assigned', 'assigned_driver_id' => $driverId, 'version' => $expectedVersion],
                    ['status' => 'pending', 'failure_reason' => $cleanReason, 'version' => $expectedVersion + 1],
                    $ip,
                    $userAgent,
                );

                return [
                    'public_id' => $row['public_id'],
                    'request_code' => $row['request_code'],
                    'status' => 'pending',
                    'failure_reason' => $cleanReason,
                    'version' => $expectedVersion + 1,
                ];
            }

            if ($currentStatus === 'accepted') {
                $stmt = $this->pdo->prepare(
                    "UPDATE pickup_requests
                     SET status = 'pickup_failed',
                         failure_reason = :reason,
                         version = version + 1
                     WHERE id = :id AND version = :version"
                );
                $stmt->execute([
                    ':reason' => $cleanReason,
                    ':id' => $pickupId,
                    ':version' => $expectedVersion,
                ]);

                if ($stmt->rowCount() === 0) {
                    throw new ApiException('409_VERSION_CONFLICT', 'Xung đột phiên bản khi báo lấy hàng thất bại.', [], 409);
                }

                $this->writeAuditLog(
                    $driverId,
                    $branchId,
                    'DRIVER_PICKUP_FAILED',
                    'pickup_requests',
                    $pickupId,
                    ['status' => 'accepted', 'version' => $expectedVersion],
                    ['status' => 'pickup_failed', 'failure_reason' => $cleanReason, 'version' => $expectedVersion + 1],
                    $ip,
                    $userAgent,
                );

                return $this->findAssignedPickupDetail((string) $pickupId, $driverId, $scopeContext);
            }

            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Không thể từ chối hoặc báo thất bại lệnh lấy hàng ở trạng thái hiện tại.',
                ['status' => [$currentStatus]],
                422,
            );
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function getQuickCreateBootstrap(array $scopeContext): array
    {
        $branchConds = ['1 = 1'];
        if ($this->hasColumn('branches', 'is_active')) {
            $branchConds[] = 'b.is_active = 1';
        }
        if ($this->hasColumn('branches', 'deleted_at')) {
            $branchConds[] = 'b.deleted_at IS NULL';
        }
        $branchesStmt = $this->pdo->query(
            'SELECT b.id, b.public_id, b.code, b.name, b.branch_type,
                    b.province_id, b.district_id, b.ward_id, p.name AS province_name
             FROM branches b
             LEFT JOIN provinces p ON p.id = b.province_id
             WHERE ' . implode(' AND ', $branchConds) . '
             ORDER BY b.name ASC'
        );
        $branches = [];
        foreach ($branchesStmt->fetchAll(PDO::FETCH_ASSOC) as $b) {
            $branches[] = [
                'id' => (int) $b['id'],
                'public_id' => $b['public_id'],
                'code' => $b['code'],
                'name' => $b['name'],
                'branch_type' => $b['branch_type'] ?? null,
                'province_id' => $b['province_id'] !== null ? (int) $b['province_id'] : null,
                'district_id' => $b['district_id'] !== null ? (int) $b['district_id'] : null,
                'ward_id' => $b['ward_id'] !== null ? (int) $b['ward_id'] : null,
                'province_name' => $b['province_name'],
            ];
        }

        $svcWhere = $this->hasColumn('service_types', 'is_active') ? 'WHERE is_active = 1' : '';
        $serviceStmt = $this->pdo->query(
            "SELECT id, code, name FROM service_types {$svcWhere} ORDER BY id ASC"
        );
        $serviceTypes = array_map(static fn (array $r): array => [
            'id' => (int) $r['id'],
            'code' => $r['code'],
            'name' => $r['name'],
        ], $serviceStmt->fetchAll(PDO::FETCH_ASSOC));

        $cargoWhere = $this->hasColumn('cargo_categories', 'is_active') ? 'WHERE is_active = 1' : '';
        $cargoStmt = $this->pdo->query(
            "SELECT id, code, name FROM cargo_categories {$cargoWhere} ORDER BY id ASC"
        );
        $cargoCategories = array_map(static fn (array $r): array => [
            'id' => (int) $r['id'],
            'code' => $r['code'],
            'name' => $r['name'],
        ], $cargoStmt->fetchAll(PDO::FETCH_ASSOC));

        $provWhere = $this->hasColumn('provinces', 'is_active') ? 'WHERE is_active = 1' : '';
        $provStmt = $this->pdo->query(
            "SELECT id, code, name FROM provinces {$provWhere} ORDER BY name ASC"
        );
        $provinces = array_map(static fn (array $r): array => [
            'id' => (int) $r['id'],
            'code' => $r['code'],
            'name' => $r['name'],
        ], $provStmt->fetchAll(PDO::FETCH_ASSOC));

        return [
            'branches' => $branches,
            'service_types' => $serviceTypes,
            'cargo_categories' => $cargoCategories,
            'provinces' => $provinces,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function createQuickShipment(
        string $pickupIdentifier,
        array $body,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($pickupIdentifier, $body, $driverId, $scopeContext, $ip, $userAgent): array {
            $pickup = $this->fetchAssignedRaw($pickupIdentifier, $driverId, $scopeContext, true);
            $pickupId = (int) $pickup['id'];
            $originBranchId = (int) $pickup['branch_id'];
            $expectedVersion = (int) ($body['version'] ?? $pickup['version']);

            if ((int) $pickup['version'] !== $expectedVersion) {
                throw new ApiException(
                    '409_VERSION_CONFLICT',
                    'Yêu cầu lấy hàng đã được cập nhật, vui lòng tải lại dữ liệu mới nhất.',
                    ['current_version' => (int) $pickup['version']],
                    409,
                );
            }

            if ((string) $pickup['status'] !== 'accepted') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Vui lòng bấm Nhận lệnh lấy hàng trước khi tạo vận đơn nhanh.',
                    ['status' => [$pickup['status']]],
                    422,
                );
            }

            $senderPhonePlain = trim((string) ($body['sender_phone'] ?? '0900000000'));
            if (!empty($pickup['sender_phone_encrypted'])) {
                try {
                    $senderPhonePlain = Crypto::decrypt((string) $pickup['sender_phone_encrypted']);
                } catch (Throwable) {
                }
            }

            $parcelCount = max(1, (int) ($body['parcel_count'] ?? 1));
            $actualWeightGram = max(1, (int) ($body['actual_weight_gram'] ?? 500));
            $lengthCm = number_format(max(1.0, (float) ($body['length_cm'] ?? 20)), 2, '.', '');
            $widthCm = number_format(max(1.0, (float) ($body['width_cm'] ?? 15)), 2, '.', '');
            $heightCm = number_format(max(1.0, (float) ($body['height_cm'] ?? 10)), 2, '.', '');
            $perParcelWeight = max(1, (int) floor($actualWeightGram / $parcelCount));

            $parcels = [];
            for ($i = 0; $i < $parcelCount; $i++) {
                $w = ($i === $parcelCount - 1)
                    ? max(1, $actualWeightGram - $perParcelWeight * ($parcelCount - 1))
                    : $perParcelWeight;
                $parcels[] = [
                    'actual_weight_gram' => $w,
                    'length_cm' => $lengthCm,
                    'width_cm' => $widthCm,
                    'height_cm' => $heightCm,
                    'description' => isset($body['parcel_description']) && trim((string) $body['parcel_description']) !== ''
                        ? trim((string) $body['parcel_description'])
                        : null,
                ];
            }

            $paymentMethod = (string) ($body['payment_method'] ?? 'ngttn');
            if (!in_array($paymentMethod, ['ngttn', 'ngtts'], true)) {
                $paymentMethod = 'ngttn';
            }

            $codAmount = number_format(max(0.0, (float) ($body['cod_amount'] ?? 0)), 2, '.', '');
            $declaredValue = number_format(max(0.0, (float) ($body['declared_value'] ?? 0)), 2, '.', '');

            $senderDistrictId = isset($pickup['district_id']) && (int) $pickup['district_id'] > 0
                ? (int) $pickup['district_id']
                : null;
            $recipientDistrictId = isset($body['recipient_district_id']) && (int) $body['recipient_district_id'] > 0
                ? (int) $body['recipient_district_id']
                : null;

            $dto = new CreateShipmentDto(
                senderName: (string) $pickup['sender_name'],
                senderPhone: $senderPhonePlain,
                senderAddress: (string) $pickup['pickup_address'],
                senderProvinceId: (int) $pickup['province_id'],
                senderDistrictId: $senderDistrictId,
                senderWardId: (int) $pickup['ward_id'],
                recipientName: trim((string) $body['recipient_name']),
                recipientPhone: trim((string) $body['recipient_phone']),
                recipientAddress: trim((string) $body['recipient_address']),
                recipientProvinceId: (int) $body['recipient_province_id'],
                recipientDistrictId: $recipientDistrictId,
                recipientWardId: (int) $body['recipient_ward_id'],
                destinationBranchId: (int) $body['destination_branch_id'],
                serviceTypeId: (int) $body['service_type_id'],
                cargoCategoryId: (int) $body['cargo_category_id'],
                paymentMethod: $paymentMethod,
                codAmount: $codAmount,
                declaredValue: $declaredValue,
                creationMode: 'driver_pickup',
                parcels: $parcels,
                vasIds: [],
                surchargeIds: [],
            );

            $trackingCode = $this->trackingRangeRepository->allocateNext($originBranchId);
            $shipmentPublicId = UlidGenerator::generate();
            $createdAt = date('Y-m-d H:i:s');

            $pricing = $this->pricingService->calculate(
                $dto,
                $originBranchId,
                $trackingCode,
                substr($createdAt, 0, 10),
            );

            $shipmentId = $this->shipmentRepository->createShipment([
                ':public_id' => $shipmentPublicId,
                ':tracking_code' => $trackingCode,
                ':shipment_type' => 'normal',
                ':parent_shipment_id' => null,
                ':pickup_request_id' => $pickupId,
                ':customer_id' => $pickup['customer_id'] !== null ? (int) $pickup['customer_id'] : null,
                ':origin_branch_id' => $originBranchId,
                ':destination_branch_id' => $dto->destinationBranchId,
                ':current_branch_id' => $originBranchId,
                ':current_warehouse_id' => null,
                ':assigned_driver_id' => $driverId,
                ':service_type_id' => $dto->serviceTypeId,
                ':cargo_category_id' => $dto->cargoCategoryId,
                ':sender_name' => $dto->senderName,
                ':sender_phone_encrypted' => Crypto::encrypt($dto->senderPhone),
                ':sender_phone_hash' => Crypto::hashPhone($dto->senderPhone),
                ':sender_phone_masked' => Crypto::maskPhone($dto->senderPhone),
                ':sender_province_id' => $dto->senderProvinceId,
                ':sender_district_id' => $dto->senderDistrictId,
                ':sender_ward_id' => $dto->senderWardId,
                ':sender_address' => $dto->senderAddress,
                ':recipient_name' => $dto->recipientName,
                ':recipient_phone_encrypted' => Crypto::encrypt($dto->recipientPhone),
                ':recipient_phone_hash' => Crypto::hashPhone($dto->recipientPhone),
                ':recipient_phone_masked' => Crypto::maskPhone($dto->recipientPhone),
                ':recipient_province_id' => $dto->recipientProvinceId,
                ':recipient_district_id' => $dto->recipientDistrictId,
                ':recipient_ward_id' => $dto->recipientWardId,
                ':recipient_address' => $dto->recipientAddress,
                ':parcel_count' => $pricing['parcel_count'],
                ':total_actual_weight_gram' => $pricing['total_actual_weight_gram'],
                ':total_volumetric_weight_gram' => $pricing['total_volumetric_weight_gram'],
                ':chargeable_weight_gram' => $pricing['chargeable_weight_gram'],
                ':declared_value' => $dto->declaredValue,
                ':payment_method' => $dto->paymentMethod,
                ':is_counter_freight_paid' => 0,
                ':base_freight_amount' => $pricing['base_freight_amount'],
                ':surcharge_amount' => $pricing['surcharge_amount'],
                ':vas_amount' => $pricing['vas_amount'],
                ':vat_amount' => $pricing['vat_amount'],
                ':total_freight_amount' => $pricing['total_freight_amount'],
                ':cod_amount' => $dto->codAmount,
                ':is_priority' => 0,
                ':status' => 'picked_up',
                ':version' => 1,
                ':created_by' => $driverId,
                ':updated_by' => $driverId,
            ]);

            $this->shipmentRepository->createParcels($shipmentId, $pricing['parcels']);

            $codRows = [];
            if ((float) $dto->codAmount > 0) {
                $codRows[] = [
                    'public_id' => UlidGenerator::generate(),
                    'transaction_type' => 'cod',
                    'expected_amount' => $dto->codAmount,
                ];
            }
            if ($dto->paymentMethod === 'ngttn' && (float) $pricing['total_freight_amount'] > 0) {
                $codRows[] = [
                    'public_id' => UlidGenerator::generate(),
                    'transaction_type' => 'freight_collect',
                    'expected_amount' => $pricing['total_freight_amount'],
                ];
            }
            $this->shipmentRepository->createCodTransactions($shipmentId, $originBranchId, $codRows);

            $whiteReceiptUrl = isset($body['white_receipt_url']) && trim((string) $body['white_receipt_url']) !== ''
                ? trim((string) $body['white_receipt_url'])
                : null;
            $historyDesc = 'Tài xế tạo đơn nhanh tại điểm lấy hàng và đã nhận kiện hàng.';
            if ($whiteReceiptUrl !== null) {
                $historyDesc .= ' Ảnh biên lai trắng: ' . $whiteReceiptUrl;
            }

            $this->shipmentRepository->createStatusHistory(
                $shipmentId,
                'pending_pickup',
                'picked_up',
                $originBranchId,
                $driverId,
                $historyDesc,
                true,
            );

            $this->shipmentRepository->createAuditLog(
                $driverId,
                $originBranchId,
                'DRIVER_QUICK_CREATE_SHIPMENT',
                $shipmentId,
                [],
                [
                    'public_id' => $shipmentPublicId,
                    'tracking_code' => $trackingCode,
                    'pickup_request_id' => $pickupId,
                    'white_receipt_url' => $whiteReceiptUrl,
                ],
                $ip,
                $userAgent,
            );

            $completePickup = !array_key_exists('complete_pickup', $body) || (bool) $body['complete_pickup'];
            if ($completePickup) {
                $updatedNote = $this->appendNote($pickup['note'] ?? null, $whiteReceiptUrl, null);
                $uStmt = $this->pdo->prepare(
                    "UPDATE pickup_requests
                     SET status = 'picked_up',
                         picked_up_at = NOW(),
                         note = :note,
                         version = version + 1
                     WHERE id = :id AND version = :version"
                );
                $uStmt->execute([
                    ':note' => $updatedNote,
                    ':id' => $pickupId,
                    ':version' => $expectedVersion,
                ]);

                $this->writeAuditLog(
                    $driverId,
                    $originBranchId,
                    'DRIVER_COMPLETE_PICKUP',
                    'pickup_requests',
                    $pickupId,
                    ['status' => 'accepted', 'version' => $expectedVersion],
                    ['status' => 'picked_up', 'white_receipt_url' => $whiteReceiptUrl, 'version' => $expectedVersion + 1],
                    $ip,
                    $userAgent,
                );
            }

            return [
                'shipment' => [
                    'public_id' => $shipmentPublicId,
                    'tracking_code' => $trackingCode,
                    'recipient_name' => $dto->recipientName,
                    'recipient_phone_masked' => Crypto::maskPhone($dto->recipientPhone),
                    'recipient_address' => $dto->recipientAddress,
                    'chargeable_weight_gram' => $pricing['chargeable_weight_gram'],
                    'total_freight_amount' => (float) $pricing['total_freight_amount'],
                    'cod_amount' => (float) $dto->codAmount,
                    'payment_method' => $dto->paymentMethod,
                    'status' => 'picked_up',
                    'white_receipt_url' => $whiteReceiptUrl,
                ],
                'pickup' => $this->findAssignedPickupDetail((string) $pickupId, $driverId, $scopeContext),
            ];
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function completePickup(
        string $identifier,
        int $expectedVersion,
        ?string $whiteReceiptUrl,
        ?string $note,
        int $driverId,
        array $scopeContext,
        string $ip,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($identifier, $expectedVersion, $whiteReceiptUrl, $note, $driverId, $scopeContext, $ip, $userAgent): array {
            $row = $this->fetchAssignedRaw($identifier, $driverId, $scopeContext, true);
            $pickupId = (int) $row['id'];
            $branchId = (int) $row['branch_id'];

            if ((int) $row['version'] !== $expectedVersion) {
                throw new ApiException(
                    '409_VERSION_CONFLICT',
                    'Lệnh lấy hàng đã thay đổi phiên bản, vui lòng tải lại dữ liệu.',
                    ['current_version' => (int) $row['version']],
                    409,
                );
            }

            if ((string) $row['status'] !== 'accepted') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Chỉ có thể hoàn tất lấy hàng khi lệnh ở trạng thái đang thực hiện (accepted).',
                    ['status' => [$row['status']]],
                    422,
                );
            }

            $linked = $this->fetchLinkedShipments($pickupId);
            if ($linked === []) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Yêu cầu lấy hàng chưa có vận đơn nào. Vui lòng Tạo đơn nhanh trước khi chốt lấy hàng.',
                    ['shipments' => ['Chưa có vận đơn gắn với lệnh lấy hàng này.']],
                    422,
                );
            }

            $shipDeletedSql = $this->hasColumn('shipments', 'deleted_at') ? ' AND deleted_at IS NULL' : '';
            $sStmt = $this->pdo->prepare(
                "SELECT id FROM shipments
                 WHERE pickup_request_id = :pid AND status = 'pending_pickup'{$shipDeletedSql}
                 FOR UPDATE"
            );
            $sStmt->execute([':pid' => $pickupId]);
            $pendingShipments = $sStmt->fetchAll(PDO::FETCH_COLUMN);

            if ($pendingShipments !== []) {
                $updShip = $this->pdo->prepare(
                    "UPDATE shipments
                     SET status = 'picked_up',
                         assigned_driver_id = :assigned_driver_id,
                         updated_by = :updated_by,
                         version = version + 1
                     WHERE id = :sid"
                );
                $desc = 'Tài xế xác nhận đã lấy hàng từ người gửi.';
                if ($whiteReceiptUrl !== null && $whiteReceiptUrl !== '') {
                    $desc .= ' Ảnh biên lai trắng: ' . $whiteReceiptUrl;
                }
                foreach ($pendingShipments as $sidRaw) {
                    $sid = (int) $sidRaw;
                    $updShip->execute([':assigned_driver_id' => $driverId, ':updated_by' => $driverId, ':sid' => $sid]);
                    $this->shipmentRepository->createStatusHistory(
                        $sid,
                        'pending_pickup',
                        'picked_up',
                        $branchId,
                        $driverId,
                        $desc,
                        true,
                    );
                }
            }

            $updatedNote = $this->appendNote($row['note'] ?? null, $whiteReceiptUrl, $note);
            $uStmt = $this->pdo->prepare(
                "UPDATE pickup_requests
                 SET status = 'picked_up',
                     picked_up_at = NOW(),
                     note = :note,
                     version = version + 1
                 WHERE id = :id AND version = :version"
            );
            $uStmt->execute([
                ':note' => $updatedNote,
                ':id' => $pickupId,
                ':version' => $expectedVersion,
            ]);

            if ($uStmt->rowCount() === 0) {
                throw new ApiException('409_VERSION_CONFLICT', 'Xung đột phiên bản khi hoàn tất lấy hàng.', [], 409);
            }

            $this->writeAuditLog(
                $driverId,
                $branchId,
                'DRIVER_COMPLETE_PICKUP',
                'pickup_requests',
                $pickupId,
                ['status' => 'accepted', 'version' => $expectedVersion],
                [
                    'status' => 'picked_up',
                    'white_receipt_url' => $whiteReceiptUrl,
                    'shipment_count' => count($linked),
                    'version' => $expectedVersion + 1,
                ],
                $ip,
                $userAgent,
            );

            return $this->findAssignedPickupDetail((string) $pickupId, $driverId, $scopeContext);
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @param array<string, mixed> $payload
     */
    public function recordShiftEvent(
        int $driverId,
        array $scopeContext,
        array $payload,
        string $ip,
        ?string $userAgent,
    ): void {
        $branchId = isset($scopeContext['active_branch_id']) && is_int($scopeContext['active_branch_id'])
            ? $scopeContext['active_branch_id']
            : null;
        $status = strtoupper((string) ($payload['status'] ?? 'ON_DUTY'));

        $this->writeAuditLog(
            $driverId,
            $branchId,
            'DRIVER_SHIFT_' . $status,
            'users',
            $driverId,
            null,
            [
                'shift_status' => $payload['status'] ?? 'onDuty',
                'vehicle_plate' => $payload['vehicle_plate'] ?? null,
                'device_id' => $payload['device_id'] ?? null,
            ],
            $ip,
            $userAgent,
        );
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    private function fetchAssignedRaw(string $identifier, int $driverId, array $scopeContext, bool $forUpdate): array
    {
        if (ctype_digit($identifier)) {
            $where = 'pr.id = :id';
            $params = [':id' => (int) $identifier];
        } elseif (preg_match('/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i', $identifier) === 1) {
            $where = 'pr.public_id = :id';
            $params = [':id' => strtoupper($identifier)];
        } else {
            $where = 'pr.request_code = :id';
            $params = [':id' => strtoupper($identifier)];
        }

        $deletedSql = $this->hasColumn('pickup_requests', 'deleted_at') ? ' AND pr.deleted_at IS NULL' : '';
        $lockSql = $forUpdate ? ' FOR UPDATE' : '';
        $sql = "SELECT pr.*,
                       b.code AS branch_code,
                       b.name AS branch_name,
                       p.name AS province_name,
                       d.name AS district_name,
                       w.name AS ward_name,
                       TIMESTAMPDIFF(MINUTE, NOW(), pr.sla_deadline_at) AS minutes_remaining,
                       CASE
                           WHEN pr.status IN ('assigned', 'accepted') AND pr.sla_deadline_at < NOW() THEN 1
                           ELSE 0
                       END AS is_sla_breached,
                       CASE
                           WHEN pr.status IN ('assigned', 'accepted')
                                AND pr.sla_deadline_at >= NOW()
                                AND pr.sla_deadline_at <= DATE_ADD(NOW(), INTERVAL 30 MINUTE) THEN 1
                           ELSE 0
                       END AS is_sla_warning
                FROM pickup_requests pr
                INNER JOIN branches b ON b.id = pr.branch_id
                LEFT JOIN provinces p ON p.id = pr.province_id
                LEFT JOIN districts d ON d.id = pr.district_id
                LEFT JOIN wards w ON w.id = pr.ward_id
                WHERE {$where}{$deletedSql}
                LIMIT 1{$lockSql}";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy yêu cầu lấy hàng.', [], 404);
        }

        if ((int) ($row['assigned_driver_id'] ?? 0) !== $driverId) {
            throw new ApiException('403_FORBIDDEN', 'Lệnh lấy hàng này không được phân công cho bạn.', [], 403);
        }

        ScopeGuard::assertBranchAccess($scopeContext, (int) $row['branch_id']);

        return $row;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function fetchLinkedShipments(int $pickupId): array
    {
        $deletedSql = $this->hasColumn('shipments', 'deleted_at') ? ' AND deleted_at IS NULL' : '';
        $stmt = $this->pdo->prepare(
            "SELECT public_id, tracking_code, recipient_name, recipient_phone_masked,
                    recipient_address, parcel_count, chargeable_weight_gram,
                    total_freight_amount, cod_amount, payment_method, status, created_at
             FROM shipments
             WHERE pickup_request_id = :pid{$deletedSql}
             ORDER BY id DESC"
        );
        $stmt->execute([':pid' => $pickupId]);

        $list = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $s) {
            $list[] = [
                'public_id' => $s['public_id'],
                'tracking_code' => $s['tracking_code'],
                'recipient_name' => $s['recipient_name'],
                'recipient_phone_masked' => $s['recipient_phone_masked'],
                'recipient_address' => $s['recipient_address'],
                'parcel_count' => (int) $s['parcel_count'],
                'chargeable_weight_gram' => (int) $s['chargeable_weight_gram'],
                'total_freight_amount' => (float) $s['total_freight_amount'],
                'cod_amount' => (float) $s['cod_amount'],
                'payment_method' => $s['payment_method'],
                'status' => $s['status'],
                'created_at' => $s['created_at'],
            ];
        }

        return $list;
    }

    /**
     * @param array<string, mixed> $row
     * @param list<array<string, mixed>> $shipments
     * @return array<string, mixed>
     */
    private function formatPickup(array $row, array $shipments): array
    {
        $fullAddressParts = array_filter([
            $row['pickup_address'] ?? null,
            $row['ward_name'] ?? null,
            $row['district_name'] ?? null,
            $row['province_name'] ?? null,
        ]);

        $senderPhone = null;
        if (!empty($row['sender_phone_encrypted'])) {
            try {
                $senderPhone = Crypto::decrypt((string) $row['sender_phone_encrypted']);
            } catch (Throwable) {
                $senderPhone = null;
            }
        }

        return [
            'public_id' => $row['public_id'],
            'request_code' => $row['request_code'],
            'branch_id' => (int) $row['branch_id'],
            'branch_code' => $row['branch_code'] ?? null,
            'branch_name' => $row['branch_name'] ?? null,
            'pickup_mode' => $row['pickup_mode'],
            'sender_name' => $row['sender_name'],
            'sender_phone' => $senderPhone,
            'sender_phone_masked' => $row['sender_phone_masked'],
            'province_id' => (int) $row['province_id'],
            'district_id' => (int) ($row['district_id'] ?? 0),
            'ward_id' => (int) $row['ward_id'],
            'pickup_address' => $row['pickup_address'],
            'full_pickup_address' => implode(', ', $fullAddressParts),
            'latitude' => $row['latitude'] !== null ? (float) $row['latitude'] : null,
            'longitude' => $row['longitude'] !== null ? (float) $row['longitude'] : null,
            'estimated_parcel_count' => (int) $row['estimated_parcel_count'],
            'estimated_weight_gram' => (int) $row['estimated_weight_gram'],
            'note' => $row['note'],
            'status' => $row['status'],
            'sla_deadline_at' => $row['sla_deadline_at'],
            'minutes_remaining' => (int) ($row['minutes_remaining'] ?? 0),
            'is_sla_breached' => (bool) ($row['is_sla_breached'] ?? false),
            'is_sla_warning' => (bool) ($row['is_sla_warning'] ?? false),
            'assigned_at' => $row['assigned_at'],
            'picked_up_at' => $row['picked_up_at'],
            'failure_reason' => $row['failure_reason'],
            'shipment_count' => isset($row['shipment_count']) ? (int) $row['shipment_count'] : count($shipments),
            'shipments' => $shipments,
            'version' => (int) $row['version'],
            'created_at' => $row['created_at'],
        ];
    }

    private function appendNote(mixed $existingNote, ?string $whiteReceiptUrl, ?string $extraNote): ?string
    {
        $parts = [];
        if (is_string($existingNote) && trim($existingNote) !== '') {
            $parts[] = trim($existingNote);
        }
        if ($extraNote !== null && trim($extraNote) !== '') {
            $parts[] = 'Ghi chú tài xế: ' . trim($extraNote);
        }
        if ($whiteReceiptUrl !== null && trim($whiteReceiptUrl) !== '') {
            $parts[] = 'Biên lai trắng: ' . trim($whiteReceiptUrl);
        }
        return $parts === [] ? null : implode(' | ', $parts);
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
            "INSERT INTO audit_logs (user_id, branch_id, action, table_name, record_id, old_values, new_values, ip_address, user_agent, created_at)
             VALUES (:user_id, :branch_id, :action, :table_name, :record_id, :old_values, :new_values, :ip_address, :user_agent, NOW())"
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