<?php
declare(strict_types=1);
namespace App\Modules\IncidentCompensation\Services;
use App\Core\ApiException;
use App\Core\Database;
use App\Modules\IncidentCompensation\Repositories\CompensationRepository;
final class CompensationService
{
    public function __construct(private readonly CompensationRepository $repository)
    {
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listCompensations(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($filters['branch_id'] !== null && $allowedBranchIds !== null && !in_array((int) $filters['branch_id'], $allowedBranchIds, true)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Bạn không có quyền truy cập dữ liệu đền bù của chi nhánh này.');
        }
        $result = $this->repository->paginate($filters, $allowedBranchIds);
        return [
            'items' => array_map(fn (array $r): array => $this->formatCompensation($r), $result['items']),
            'total' => $result['total'],
        ];
    }
    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function createCompensation(
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        $shipment = $this->repository->findShipmentByIdOrTracking(
            (int) $payload['shipment_id'],
            $payload['tracking_code'],
        );
        if ($shipment === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy vận đơn cần đề xuất đền bù.');
        }
        $branchId = $payload['branch_id'] ?? (int) ($shipment['resolved_branch_id'] ?? 0);
        if ($branchId <= 0) {
            throw new ApiException('422_VALIDATION_ERROR', 'Không xác định được chi nhánh xử lý đền bù cho vận đơn.');
        }
        $this->assertBranchAllowed($branchId, $scopeContext);
        if ($this->repository->hasOpenCompensationForShipment((int) $shipment['id'])) {
            throw new ApiException('422_VALIDATION_ERROR', 'Vận đơn này đã có hồ sơ đền bù đang xử lý hoặc đã thanh toán.');
        }
        if ($payload['responsible_user_id'] !== null) {
            $respUser = $this->repository->findUserById((int) $payload['responsible_user_id']);
            if ($respUser === null) {
                throw new ApiException('422_VALIDATION_ERROR', 'Nhân viên/tài xế quy trách nhiệm không tồn tại.');
            }
        }
        return Database::transaction(function () use ($payload, $shipment, $branchId, $userId, $ipAddress, $userAgent): array {
            $publicId = $this->generateUlid();
            $code = 'COMP-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
            $id = $this->repository->insert([
                'public_id' => $publicId,
                'compensation_code' => $code,
                'shipment_id' => (int) $shipment['id'],
                'customer_id' => $shipment['customer_id'] !== null ? (int) $shipment['customer_id'] : null,
                'branch_id' => $branchId,
                'incident_type' => $payload['incident_type'],
                'reason' => $payload['reason'],
                'evidence_urls' => $payload['evidence_urls'] !== []
                    ? json_encode($payload['evidence_urls'], JSON_UNESCAPED_UNICODE)
                    : null,
                'proposed_amount' => $payload['proposed_amount'],
                'responsible_user_id' => $payload['responsible_user_id'],
                'note' => $payload['note'],
                'created_by' => $userId,
            ]);
            $created = $this->repository->findByPublicId($publicId, false);
            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'create_compensation',
                'compensations',
                $id,
                null,
                [
                    'compensation_code' => $code,
                    'shipment_id' => (int) $shipment['id'],
                    'tracking_code' => $shipment['tracking_code'],
                    'proposed_amount' => $payload['proposed_amount'],
                ],
                $ipAddress,
                $userAgent,
            );
            return $this->formatCompensation($created ?? []);
        });
    }
    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function showCompensation(string $publicId, array $scopeContext): array
    {
        $row = $this->repository->findByPublicId($publicId, false);
        if ($row === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy hồ sơ đền bù.');
        }
        $branchId = (int) ($row['resolved_branch_id'] ?? $row['branch_id'] ?? 0);
        if ($branchId > 0) {
            $this->assertBranchAllowed($branchId, $scopeContext);
        }
        return $this->formatCompensation($row);
    }
    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function approveCompensation(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $row = $this->repository->findByPublicId($publicId, true);
            if ($row === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy hồ sơ đền bù.');
            }
            $branchId = (int) ($row['resolved_branch_id'] ?? $row['branch_id'] ?? 0);
            if ($branchId > 0) {
                $this->assertBranchAllowed($branchId, $scopeContext);
            }
            if ($payload['version'] !== null && isset($row['version']) && (int) $row['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Hồ sơ đền bù đã được cập nhật bởi người dùng khác.');
            }
            $status = (string) ($row['status'] ?? '');
            if (!in_array($status, ['pending', 'submitted', 'draft'], true)) {
                throw new ApiException('422_VALIDATION_ERROR', "Chỉ có thể phê duyệt hồ sơ ở trạng thái chờ duyệt (hiện tại: '{$status}').");
            }
            $approvedAmount = (float) $payload['approved_amount'];
            $employeeShare = (float) $payload['employee_share_amount'];
            $companyShare = $payload['company_share_amount'] !== null
                ? (float) $payload['company_share_amount']
                : round($approvedAmount - $employeeShare, 2);
            if ($companyShare < 0 || abs(($companyShare + $employeeShare) - $approvedAmount) > 0.01) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Tổng phân bổ chi phí Công ty và Nhân viên phải bằng đúng số tiền phê duyệt đền bù.',
                );
            }
            $responsibleUserId = $payload['responsible_user_id'] ?? ($row['responsible_user_id'] !== null ? (int) $row['responsible_user_id'] : null);
            if ($employeeShare > 0 && $responsibleUserId === null) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Vui lòng chọn nhân viên/tài xế chịu trách nhiệm khi có phân bổ chi phí nhân viên.',
                );
            }
            if ($responsibleUserId !== null && $this->repository->findUserById($responsibleUserId) === null) {
                throw new ApiException('422_VALIDATION_ERROR', 'Nhân viên/tài xế chịu trách nhiệm không tồn tại.');
            }
            $approvedStatus = $this->repository->resolveEnumValue('compensations', 'status', ['approved'], 'approved');
            $id = (int) $row['id'];
            $this->repository->updateFields($id, [
                'status' => $approvedStatus,
                'approved_amount' => $approvedAmount,
                'company_share_amount' => $companyShare,
                'employee_share_amount' => $employeeShare,
                'responsible_user_id' => $responsibleUserId,
                'approved_by' => $userId,
                'approved_at' => '__NOW__',
                'note' => $payload['note'] ?? ($row['note'] ?? null),
            ], $userId);
            $updated = $this->repository->findByPublicId($publicId, false);
            $this->repository->insertAuditLog(
                $userId,
                $branchId > 0 ? $branchId : null,
                'approve_compensation',
                'compensations',
                $id,
                ['status' => $status],
                [
                    'status' => $approvedStatus,
                    'approved_amount' => $approvedAmount,
                    'company_share_amount' => $companyShare,
                    'employee_share_amount' => $employeeShare,
                    'responsible_user_id' => $responsibleUserId,
                ],
                $ipAddress,
                $userAgent,
            );
            return $this->formatCompensation($updated ?? []);
        });
    }
    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function rejectCompensation(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $row = $this->repository->findByPublicId($publicId, true);
            if ($row === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy hồ sơ đền bù.');
            }
            $branchId = (int) ($row['resolved_branch_id'] ?? $row['branch_id'] ?? 0);
            if ($branchId > 0) {
                $this->assertBranchAllowed($branchId, $scopeContext);
            }
            if ($payload['version'] !== null && isset($row['version']) && (int) $row['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Hồ sơ đền bù đã được cập nhật bởi người dùng khác.');
            }
            $status = (string) ($row['status'] ?? '');
            if (!in_array($status, ['pending', 'submitted', 'draft'], true)) {
                throw new ApiException('422_VALIDATION_ERROR', "Không thể từ chối hồ sơ ở trạng thái '{$status}'.");
            }
            $rejectedStatus = $this->repository->resolveEnumValue('compensations', 'status', ['rejected', 'cancelled'], 'rejected');
            $id = (int) $row['id'];
            $this->repository->updateFields($id, [
                'status' => $rejectedStatus,
                'rejected_by' => $userId,
                'rejected_at' => '__NOW__',
                'reject_reason' => $payload['reject_reason'],
                'note' => $payload['reject_reason'],
            ], $userId);
            $updated = $this->repository->findByPublicId($publicId, false);
            $this->repository->insertAuditLog(
                $userId,
                $branchId > 0 ? $branchId : null,
                'reject_compensation',
                'compensations',
                $id,
                ['status' => $status],
                ['status' => $rejectedStatus, 'reject_reason' => $payload['reject_reason']],
                $ipAddress,
                $userAgent,
            );
            return $this->formatCompensation($updated ?? []);
        });
    }
    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function payCompensation(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $row = $this->repository->findByPublicId($publicId, true);
            if ($row === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy hồ sơ đền bù.');
            }
            $branchId = (int) ($row['resolved_branch_id'] ?? $row['branch_id'] ?? 0);
            if ($branchId > 0) {
                $this->assertBranchAllowed($branchId, $scopeContext);
            }
            if ($payload['version'] !== null && isset($row['version']) && (int) $row['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Hồ sơ đền bù đã được cập nhật bởi người dùng khác.');
            }
            $status = (string) ($row['status'] ?? '');
            if ($status !== 'approved') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Chỉ có thể hạch toán chi trả cho hồ sơ đã phê duyệt ('approved', hiện tại: '{$status}').",
                );
            }
            $paidStatus = $this->repository->resolveEnumValue('compensations', 'status', ['paid', 'settled', 'completed'], 'paid');
            $payoutMethod = $this->repository->resolveEnumValue(
                'compensations',
                'payout_method',
                [$payload['payout_method'], 'bank_transfer', 'cash'],
                $payload['payout_method'],
            );
            $id = (int) $row['id'];
            $this->repository->updateFields($id, [
                'status' => $paidStatus,
                'payout_method' => $payoutMethod,
                'payment_reference' => $payload['payment_reference'],
                'paid_by' => $userId,
                'paid_at' => '__NOW__',
                'note' => $payload['note'] ?? ($row['note'] ?? null),
            ], $userId);
            $updated = $this->repository->findByPublicId($publicId, false);
            $this->repository->insertAuditLog(
                $userId,
                $branchId > 0 ? $branchId : null,
                'pay_compensation',
                'compensations',
                $id,
                ['status' => 'approved'],
                [
                    'status' => $paidStatus,
                    'payout_method' => $payoutMethod,
                    'payment_reference' => $payload['payment_reference'],
                    'approved_amount' => (float) ($row['approved_amount'] ?? 0),
                ],
                $ipAddress,
                $userAgent,
            );
            return $this->formatCompensation($updated ?? []);
        });
    }
    /**
     * @param array<string, mixed> $scopeContext
     * @return array<int, int>|null
     */
    private function resolveAllowedBranchIds(array $scopeContext): ?array
    {
        if (($scopeContext['scope_type'] ?? '') === 'hq_all' && ($scopeContext['active_branch_id'] ?? null) === null) {
            return null;
        }
        return array_map('intval', $scopeContext['allowed_branch_ids'] ?? []);
    }
    /**
     * @param array<string, mixed> $scopeContext
     */
    private function assertBranchAllowed(int $branchId, array $scopeContext): void
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($allowedBranchIds !== null && !in_array($branchId, $allowedBranchIds, true)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Bạn không có quyền thao tác đền bù trên chi nhánh này.');
        }
    }
    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatCompensation(array $row): array
    {
        $evidence = [];
        if (!empty($row['evidence_urls'])) {
            $decoded = json_decode((string) $row['evidence_urls'], true);
            $evidence = is_array($decoded) ? $decoded : [(string) $row['evidence_urls']];
        }
        $branchId = $row['resolved_branch_id'] ?? $row['branch_id'] ?? null;
        return [
            'id' => isset($row['id']) ? (int) $row['id'] : null,
            'public_id' => $row['public_id'] ?? null,
            'compensation_code' => $row['compensation_code'] ?? ($row['public_id'] ?? null),
            'shipment_id' => isset($row['shipment_id']) ? (int) $row['shipment_id'] : null,
            'shipment_public_id' => $row['shipment_public_id'] ?? null,
            'tracking_code' => $row['tracking_code'] ?? '',
            'shipment_status' => $row['shipment_status'] ?? null,
            'customer_id' => isset($row['customer_id']) && $row['customer_id'] !== null ? (int) $row['customer_id'] : null,
            'customer_code' => $row['customer_code'] ?? '',
            'customer_name' => $row['customer_name'] ?? '',
            'branch_id' => $branchId !== null ? (int) $branchId : null,
            'branch_code' => $row['branch_code'] ?? '',
            'branch_name' => $row['branch_name'] ?? '',
            'incident_type' => $row['incident_type'] ?? 'other',
            'reason' => $row['reason'] ?? ($row['description'] ?? ''),
            'evidence_urls' => $evidence,
            'proposed_amount' => (float) ($row['proposed_amount'] ?? $row['claim_amount'] ?? 0),
            'approved_amount' => (float) ($row['approved_amount'] ?? 0),
            'company_share_amount' => (float) ($row['company_share_amount'] ?? 0),
            'employee_share_amount' => (float) ($row['employee_share_amount'] ?? 0),
            'responsible_user_id' => isset($row['responsible_user_id']) && $row['responsible_user_id'] !== null
                ? (int) $row['responsible_user_id']
                : null,
            'responsible_user_code' => $row['responsible_user_code'] ?? '',
            'responsible_user_name' => $row['responsible_user_name'] ?? '',
            'status' => $row['status'] ?? 'pending',
            'payout_method' => $row['payout_method'] ?? null,
            'payment_reference' => $row['payment_reference'] ?? null,
            'approved_at' => $row['approved_at'] ?? null,
            'approved_by_name' => $row['approved_by_name'] ?? null,
            'rejected_at' => $row['rejected_at'] ?? null,
            'reject_reason' => $row['reject_reason'] ?? null,
            'paid_at' => $row['paid_at'] ?? null,
            'paid_by_name' => $row['paid_by_name'] ?? null,
            'created_by_name' => $row['created_by_name'] ?? null,
            'note' => $row['note'] ?? null,
            'version' => (int) ($row['version'] ?? 1),
            'created_at' => $row['created_at'] ?? null,
            'updated_at' => $row['updated_at'] ?? null,
        ];
    }
    private function generateUlid(): string
    {
        $alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        $timeMs = (int) floor(microtime(true) * 1000);
        $timeChars = '';
        for ($i = 9; $i >= 0; $i--) {
            $timeChars = $alphabet[$timeMs % 32] . $timeChars;
            $timeMs = intdiv($timeMs, 32);
        }
        $randBytes = random_bytes(10);
        $randChars = '';
        for ($i = 0; $i < 16; $i++) {
            $byte = ord($randBytes[$i % 10]);
            $randChars .= $alphabet[($byte + $i * 7) & 31];
        }
        return $timeChars . $randChars;
    }
}