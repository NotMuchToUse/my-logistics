<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Core\ApiException;
use App\Core\Database;
use App\Modules\Finance\Repositories\FinanceRepository;

final class FinanceService
{
    public function __construct(private readonly FinanceRepository $repository)
    {
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listCashCollections(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($filters['branch_id'] !== null) {
            $this->assertBranchInScope((int) $filters['branch_id'], $scopeContext);
        }

        $result = $this->repository->paginateCashCollections($filters, $allowedBranchIds);
        $items = array_map(fn (array $row): array => $this->formatCashCollection($row), $result['items']);

        return [
            'items' => $items,
            'total' => $result['total'],
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function getDriverHoldings(array $query, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($query['branch_id'] !== null) {
            $this->assertBranchInScope((int) $query['branch_id'], $scopeContext);
        }

        $rows = $this->repository->listDriverHoldings($query, $allowedBranchIds);
        $byDriver = [];
        $totalAmount = 0.0;

        foreach ($rows as $r) {
            $amount = (float) ($r['cod_amount'] ?? 0);
            $totalAmount += $amount;
            $driverId = (int) ($r['driver_id'] ?? 0);
            if (!isset($byDriver[$driverId])) {
                $byDriver[$driverId] = [
                    'driver_id' => $driverId,
                    'driver_code' => $r['driver_code'] ?? '',
                    'driver_name' => $r['driver_name'] ?? '',
                    'driver_phone_masked' => $r['driver_phone_masked'] ?? '',
                    'branch_id' => isset($r['current_branch_id']) ? (int) $r['current_branch_id'] : null,
                    'branch_name' => $r['branch_name'] ?? '',
                    'shipment_count' => 0,
                    'holding_amount' => 0.0,
                ];
            }
            $byDriver[$driverId]['shipment_count']++;
            $byDriver[$driverId]['holding_amount'] += $amount;
        }

        $items = array_map(static fn (array $r): array => [
            'cod_id' => (int) $r['cod_id'],
            'shipment_id' => (int) $r['shipment_id'],
            'shipment_public_id' => $r['shipment_public_id'],
            'tracking_code' => $r['tracking_code'],
            'driver_id' => isset($r['driver_id']) ? (int) $r['driver_id'] : null,
            'driver_name' => $r['driver_name'] ?? '',
            'branch_id' => isset($r['current_branch_id']) ? (int) $r['current_branch_id'] : null,
            'branch_name' => $r['branch_name'] ?? '',
            'recipient_name' => $r['recipient_name'] ?? '',
            'recipient_phone_masked' => $r['recipient_phone_masked'] ?? '',
            'cod_amount' => (float) ($r['cod_amount'] ?? 0),
            'collected_at' => $r['collected_at'] ?? null,
            'delivered_at' => $r['delivered_at'] ?? null,
            'status' => $r['status'] ?? 'driver_holding',
            'collection_id' => isset($r['collection_id']) && $r['collection_id'] !== null ? (int) $r['collection_id'] : null,
        ], $rows);

        return [
            'summary' => [
                'total_transactions' => count($items),
                'total_holding_amount' => $totalAmount,
            ],
            'drivers' => array_values($byDriver),
            'items' => $items,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function createCashCollection(
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        $branch = $this->assertBranchInScope((int) $payload['branch_id'], $scopeContext);
        $branchId = (int) $branch['id'];

        $driver = $this->repository->findDriverById((int) $payload['driver_id']);
        if ($driver === null || (int) $driver['is_active'] !== 1) {
            throw new ApiException('422_VALIDATION_ERROR', 'Tài xế được chọn không tồn tại hoặc không hoạt động.');
        }

        return Database::transaction(function () use ($payload, $branchId, $driver, $userId, $ipAddress, $userAgent): array {
            $publicId = $this->generateUlid();
            $code = $this->generateCode('CODK');

            $collectionId = $this->repository->insertCashCollection([
                'public_id' => $publicId,
                'collection_code' => $code,
                'branch_id' => $branchId,
                'driver_id' => (int) $driver['id'],
                'status' => 'draft',
                'note' => $payload['note'],
                'created_by' => $userId,
            ]);

            if ($payload['cod_refs'] !== []) {
                $this->attachCodRefsToDraft($collectionId, $branchId, (int) $driver['id'], $payload['cod_refs'], $userId);
                $this->repository->recalculateCashCollectionTotals($collectionId, $userId);
            }

            $row = $this->repository->findCashCollectionByPublicId($publicId, false);
            $items = $this->repository->listCodTransactionsByCollectionId($collectionId, false);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'create_cash_collection',
                'cash_collections',
                $collectionId,
                null,
                [
                    'collection_code' => $code,
                    'branch_id' => $branchId,
                    'driver_id' => (int) $driver['id'],
                    'shipment_count' => (int) ($row['shipment_count'] ?? 0),
                    'total_amount' => (float) ($row['total_amount'] ?? 0),
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCashCollection($row ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function showCashCollection(string $publicId, array $scopeContext): array
    {
        $row = $this->repository->findCashCollectionByPublicId($publicId, false);
        if ($row === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy bảng kê thu tiền COD.');
        }

        $this->assertBranchInScope((int) $row['branch_id'], $scopeContext);
        $items = $this->repository->listCodTransactionsByCollectionId((int) $row['id'], false);

        return [
            ...$this->formatCashCollection($row),
            'items' => $items,
        ];
    }

    /**
     * @param array{cod_refs: list<array{cod_id: int, tracking_code: ?string}>, version: ?int} $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function addItemsToCashCollection(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $collection = $this->repository->findCashCollectionByPublicId($publicId, true);
            if ($collection === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy bảng kê thu tiền COD.');
            }

            $branchId = (int) $collection['branch_id'];
            $this->assertBranchInScope($branchId, $scopeContext);

            if ($payload['version'] !== null && (int) $collection['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Bảng kê thu tiền đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $collection['status'] !== 'draft') {
                throw new ApiException('422_VALIDATION_ERROR', "Chỉ có thể thêm vận đơn vào bảng kê nháp ('draft').");
            }

            $collectionId = (int) $collection['id'];
            $this->attachCodRefsToDraft($collectionId, $branchId, (int) $collection['driver_id'], $payload['cod_refs'], $userId);
            $this->repository->recalculateCashCollectionTotals($collectionId, $userId);
            $this->repository->bumpCashCollectionVersion($collectionId, $userId);

            $updated = $this->repository->findCashCollectionByPublicId($publicId, false);
            $items = $this->repository->listCodTransactionsByCollectionId($collectionId, false);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'add_cash_collection_items',
                'cash_collections',
                $collectionId,
                ['shipment_count' => (int) $collection['shipment_count'], 'total_amount' => (float) $collection['total_amount']],
                ['shipment_count' => (int) ($updated['shipment_count'] ?? 0), 'total_amount' => (float) ($updated['total_amount'] ?? 0)],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCashCollection($updated ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param array{version: ?int} $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function removeItemFromCashCollection(
        string $publicId,
        int $codId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $codId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $collection = $this->repository->findCashCollectionByPublicId($publicId, true);
            if ($collection === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy bảng kê thu tiền COD.');
            }

            $branchId = (int) $collection['branch_id'];
            $this->assertBranchInScope($branchId, $scopeContext);

            if ($payload['version'] !== null && (int) $collection['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Bảng kê thu tiền đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $collection['status'] !== 'draft') {
                throw new ApiException('422_VALIDATION_ERROR', 'Chỉ có thể gỡ giao dịch khỏi bảng kê ở trạng thái draft.');
            }

            $collectionId = (int) $collection['id'];
            $cod = $this->repository->findCodTransactionByIdOrTracking($codId, null, true);
            if ($cod === null || (int) ($cod['collection_id'] ?? 0) !== $collectionId) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy giao dịch COD trong bảng kê này.');
            }

            $this->repository->detachCodFromCollection((int) $cod['id'], $userId);
            $this->repository->recalculateCashCollectionTotals($collectionId, $userId);
            $this->repository->bumpCashCollectionVersion($collectionId, $userId);

            $updated = $this->repository->findCashCollectionByPublicId($publicId, false);
            $items = $this->repository->listCodTransactionsByCollectionId($collectionId, false);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'remove_cash_collection_item',
                'cash_collections',
                $collectionId,
                ['detached_cod_id' => (int) $cod['id'], 'tracking_code' => $cod['tracking_code']],
                ['shipment_count' => (int) ($updated['shipment_count'] ?? 0), 'total_amount' => (float) ($updated['total_amount'] ?? 0)],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCashCollection($updated ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param array{version: ?int, note: ?string} $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function lockCashCollection(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $collection = $this->repository->findCashCollectionByPublicId($publicId, true);
            if ($collection === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy bảng kê thu tiền COD.');
            }

            $branchId = (int) $collection['branch_id'];
            $this->assertBranchInScope($branchId, $scopeContext);

            if ($payload['version'] !== null && (int) $collection['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Bảng kê thu tiền đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $collection['status'] !== 'draft') {
                throw new ApiException('422_VALIDATION_ERROR', "Chỉ có thể khóa bảng kê ở trạng thái 'draft' (hiện tại: '{$collection['status']}').");
            }

            $collectionId = (int) $collection['id'];
            $items = $this->repository->listCodTransactionsByCollectionId($collectionId, true);
            if ($items === []) {
                throw new ApiException('422_VALIDATION_ERROR', 'Bảng kê thu tiền chưa có giao dịch COD nào để khóa.');
            }

            $totalCollected = 0.0;
            foreach ($items as $item) {
                $codId = (int) $item['id'];
                $status = (string) $item['status'];
                if ($status !== 'driver_holding') {
                    throw new ApiException(
                        '422_VALIDATION_ERROR',
                        "Giao dịch COD của vận đơn {$item['tracking_code']} không còn ở trạng thái 'driver_holding' (hiện tại: '{$status}').",
                    );
                }
                if ((int) ($item['current_branch_id'] ?? 0) !== $branchId) {
                    throw new ApiException(
                        '422_VALIDATION_ERROR',
                        "Vận đơn {$item['tracking_code']} không thuộc chi nhánh ID {$branchId}.",
                    );
                }

                $amount = (float) ($item['collected_amount'] ?? $item['cod_amount'] ?? 0);
                $totalCollected += $amount;
                $this->repository->markCodCollectedByBranch($codId, $collectionId, $amount, $userId);
            }

            $this->repository->recalculateCashCollectionTotals($collectionId, $userId);
            $this->repository->lockCashCollection($collectionId, $userId, $payload['note']);

            $updated = $this->repository->findCashCollectionByPublicId($publicId, false);
            $updatedItems = $this->repository->listCodTransactionsByCollectionId($collectionId, false);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'lock_cash_collection',
                'cash_collections',
                $collectionId,
                ['status' => 'draft', 'version' => (int) $collection['version']],
                [
                    'status' => 'locked',
                    'shipment_count' => count($items),
                    'total_amount' => $totalCollected,
                    'version' => (int) ($updated['version'] ?? 0),
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCashCollection($updated ?? []),
                'items' => $updatedItems,
            ];
        });
    }

    /**
     * @param array{cancel_reason: string, version: ?int} $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function cancelCashCollection(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $collection = $this->repository->findCashCollectionByPublicId($publicId, true);
            if ($collection === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy bảng kê thu tiền COD.');
            }

            $branchId = (int) $collection['branch_id'];
            $this->assertBranchInScope($branchId, $scopeContext);

            if ($payload['version'] !== null && (int) $collection['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Bảng kê thu tiền đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $collection['status'] !== 'draft') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Chỉ có thể hủy bảng kê ở trạng thái 'draft' (hiện tại: '{$collection['status']}').",
                );
            }

            $collectionId = (int) $collection['id'];
            $this->repository->releaseDraftCollectionItems($collectionId, $userId);
            $this->repository->cancelCashCollection($collectionId, $userId, $payload['cancel_reason']);

            $updated = $this->repository->findCashCollectionByPublicId($publicId, false);
            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'cancel_cash_collection',
                'cash_collections',
                $collectionId,
                ['status' => 'draft', 'version' => (int) $collection['version']],
                ['status' => 'cancelled', 'cancel_reason' => $payload['cancel_reason'], 'version' => (int) ($updated['version'] ?? 0)],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCashCollection($updated ?? []),
                'items' => [],
            ];
        });
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listRemittances(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($filters['source_branch_id'] !== null) {
            $this->assertBranchInScope((int) $filters['source_branch_id'], $scopeContext);
        }

        $result = $this->repository->paginateRemittances($filters, $allowedBranchIds);
        $items = array_map(fn (array $row): array => $this->formatRemittance($row), $result['items']);

        return [
            'items' => $items,
            'total' => $result['total'],
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function createRemittance(
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        $sourceBranch = $this->assertBranchInScope((int) $payload['source_branch_id'], $scopeContext);
        $sourceBranchId = (int) $sourceBranch['id'];

        return Database::transaction(function () use ($payload, $sourceBranchId, $userId, $ipAddress, $userAgent): array {
            $lockedCollections = [];
            $totalAmount = 0.0;
            $totalShipments = 0;

            foreach ($payload['collection_public_ids'] as $colPublicId) {
                $col = $this->repository->findCashCollectionByPublicId($colPublicId, true);
                if ($col === null) {
                    throw new ApiException('404_NOT_FOUND', "Không tìm thấy bảng kê thu tiền {$colPublicId}.");
                }
                if ((int) $col['branch_id'] !== $sourceBranchId) {
                    throw new ApiException('422_VALIDATION_ERROR', "Bảng kê {$col['collection_code']} không thuộc chi nhánh nguồn.");
                }
                if ((string) $col['status'] !== 'locked') {
                    throw new ApiException(
                        '422_VALIDATION_ERROR',
                        "Bảng kê {$col['collection_code']} chưa ở trạng thái 'locked' (hiện tại: '{$col['status']}').",
                    );
                }
                if ($this->repository->hasActiveRemittanceForCollection((int) $col['id'])) {
                    throw new ApiException(
                        '422_VALIDATION_ERROR',
                        "Bảng kê {$col['collection_code']} đã nằm trong một phiếu nộp tiền hiệu lực khác.",
                    );
                }

                $lockedCollections[] = $col;
                $totalAmount += (float) ($col['total_amount'] ?? 0);
                $totalShipments += (int) ($col['shipment_count'] ?? 0);
            }

            $publicId = $this->generateUlid();
            $code = $this->generateCode('REMIT');
            $initialStatus = $payload['submit_now'] ? 'submitted' : 'draft';

            $remittanceId = $this->repository->insertRemittance([
                'public_id' => $publicId,
                'remittance_code' => $code,
                'source_branch_id' => $sourceBranchId,
                'target_branch_id' => $payload['target_branch_id'],
                'collection_count' => count($lockedCollections),
                'shipment_count' => $totalShipments,
                'total_amount' => $totalAmount,
                'transfer_method' => $payload['transfer_method'],
                'bank_name' => $payload['bank_name'],
                'bank_account_no' => $payload['bank_account_no'],
                'bank_reference_no' => $payload['bank_reference_no'],
                'receipt_image_url' => $payload['receipt_image_url'],
                'status' => $initialStatus,
                'note' => $payload['note'],
                'created_by' => $userId,
            ]);

            foreach ($lockedCollections as $col) {
                $this->repository->insertRemittanceItem(
                    $remittanceId,
                    (int) $col['id'],
                    (float) ($col['total_amount'] ?? 0),
                );
            }

            $row = $this->repository->findRemittanceByPublicId($publicId, false);
            $items = $this->repository->listRemittanceItems($remittanceId);

            $this->repository->insertAuditLog(
                $userId,
                $sourceBranchId,
                'create_cash_remittance',
                'cash_remittances',
                $remittanceId,
                null,
                [
                    'remittance_code' => $code,
                    'source_branch_id' => $sourceBranchId,
                    'collection_count' => count($lockedCollections),
                    'total_amount' => $totalAmount,
                    'status' => $initialStatus,
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatRemittance($row ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function showRemittance(string $publicId, array $scopeContext): array
    {
        $row = $this->repository->findRemittanceByPublicId($publicId, false);
        if ($row === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy phiếu nộp tiền.');
        }

        $this->assertBranchInScope((int) $row['source_branch_id'], $scopeContext);
        $items = $this->repository->listRemittanceItems((int) $row['id']);

        return [
            ...$this->formatRemittance($row),
            'items' => $items,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function submitRemittance(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $remittance = $this->repository->findRemittanceByPublicId($publicId, true);
            if ($remittance === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy phiếu nộp tiền.');
            }

            $branchId = (int) $remittance['source_branch_id'];
            $this->assertBranchInScope($branchId, $scopeContext);

            if ($payload['version'] !== null && (int) $remittance['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Phiếu nộp tiền đã được cập nhật bởi người dùng khác.');
            }

            if (!in_array((string) $remittance['status'], ['draft', 'rejected'], true)) {
                throw new ApiException('422_VALIDATION_ERROR', "Không thể gửi phiếu nộp tiền ở trạng thái '{$remittance['status']}'.");
            }

            $remittanceId = (int) $remittance['id'];
            $this->repository->updateRemittanceStatus(
                $remittanceId,
                'submitted',
                $userId,
                $payload['note'],
                null,
                false,
                true,
            );

            $updated = $this->repository->findRemittanceByPublicId($publicId, false);
            $items = $this->repository->listRemittanceItems($remittanceId);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'submit_cash_remittance',
                'cash_remittances',
                $remittanceId,
                ['status' => $remittance['status'], 'version' => (int) $remittance['version']],
                ['status' => 'submitted', 'version' => (int) ($updated['version'] ?? 0)],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatRemittance($updated ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function verifyRemittance(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $remittance = $this->repository->findRemittanceByPublicId($publicId, true);
            if ($remittance === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy phiếu nộp tiền.');
            }

            $branchId = (int) $remittance['source_branch_id'];
            $targetBranchId = isset($remittance['target_branch_id']) && $remittance['target_branch_id'] !== null
                ? (int) $remittance['target_branch_id']
                : null;
            $this->assertCustomerBranchScope($targetBranchId, $scopeContext);

            if ($payload['version'] !== null && (int) $remittance['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Phiếu nộp tiền đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $remittance['status'] !== 'submitted') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Chỉ có thể xác nhận phiếu nộp tiền ở trạng thái 'submitted' (hiện tại: '{$remittance['status']}').",
                );
            }

            $remittanceId = (int) $remittance['id'];
            $items = $this->repository->listRemittanceItems($remittanceId);
            if ($items === []) {
                throw new ApiException('422_VALIDATION_ERROR', 'Phiếu nộp tiền không có bảng kê thành phần nào.');
            }

            foreach ($items as $item) {
                $colId = (int) $item['collection_id'];
                $col = $this->repository->findCashCollectionByPublicId((string) $item['collection_public_id'], true);
                if ($col === null || !in_array((string) $col['status'], ['locked', 'unlocked'], true)) {
                    throw new ApiException(
                        '422_VALIDATION_ERROR',
                        "Bảng kê {$item['collection_code']} không hợp lệ để xác nhận nộp tiền.",
                    );
                }
                $this->repository->markCodRemittedToHqByCollection($colId, $remittanceId, $userId);
            }

            $this->repository->updateRemittanceStatus(
                $remittanceId,
                'verified',
                $userId,
                $payload['note'],
                null,
                true,
                false,
            );

            $updated = $this->repository->findRemittanceByPublicId($publicId, false);
            $updatedItems = $this->repository->listRemittanceItems($remittanceId);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'verify_cash_remittance',
                'cash_remittances',
                $remittanceId,
                ['status' => 'submitted', 'version' => (int) $remittance['version']],
                [
                    'status' => 'verified',
                    'total_amount' => (float) ($remittance['total_amount'] ?? 0),
                    'version' => (int) ($updated['version'] ?? 0),
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatRemittance($updated ?? []),
                'items' => $updatedItems,
            ];
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function rejectRemittance(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $remittance = $this->repository->findRemittanceByPublicId($publicId, true);
            if ($remittance === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy phiếu nộp tiền.');
            }

            $branchId = (int) $remittance['source_branch_id'];
            $targetBranchId = isset($remittance['target_branch_id']) && $remittance['target_branch_id'] !== null
                ? (int) $remittance['target_branch_id']
                : null;
            $this->assertCustomerBranchScope($targetBranchId, $scopeContext);

            if ($payload['version'] !== null && (int) $remittance['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Phiếu nộp tiền đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $remittance['status'] !== 'submitted') {
                throw new ApiException('422_VALIDATION_ERROR', "Chỉ có thể từ chối phiếu nộp tiền ở trạng thái 'submitted'.");
            }

            $remittanceId = (int) $remittance['id'];
            $items = $this->repository->listRemittanceItems($remittanceId);
            foreach ($items as $item) {
                $this->repository->unlockCollectionAfterRejectedRemittance((int) $item['collection_id'], $userId);
            }

            $this->repository->updateRemittanceStatus(
                $remittanceId,
                'rejected',
                $userId,
                $payload['note'],
                $payload['reject_reason'],
                false,
                false,
            );

            $updated = $this->repository->findRemittanceByPublicId($publicId, false);
            $updatedItems = $this->repository->listRemittanceItems($remittanceId);

            $this->repository->insertAuditLog(
                $userId,
                $branchId,
                'reject_cash_remittance',
                'cash_remittances',
                $remittanceId,
                ['status' => 'submitted', 'version' => (int) $remittance['version']],
                [
                    'status' => 'rejected',
                    'reject_reason' => $payload['reject_reason'],
                    'version' => (int) ($updated['version'] ?? 0),
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatRemittance($updated ?? []),
                'items' => $updatedItems,
            ];
        });
    }

    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listCustomerInvoices(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        $result = $this->repository->paginateCustomerInvoices($filters, $allowedBranchIds);
        $items = array_map(fn (array $row): array => $this->formatCustomerInvoice($row), $result['items']);

        return [
            'items' => $items,
            'total' => $result['total'],
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function createCustomerInvoice(
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        $customer = $this->repository->findCustomerById((int) $payload['customer_id']);
        if ($customer === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy khách hàng đối soát.');
        }

        $customerBranchId = isset($customer['branch_id']) && $customer['branch_id'] !== null ? (int) $customer['branch_id'] : null;
        $this->assertCustomerBranchScope($customerBranchId, $scopeContext);

        return Database::transaction(function () use ($payload, $customer, $customerBranchId, $userId, $ipAddress, $userAgent): array {
            $eligible = $this->repository->findEligibleShipmentsForCustomerInvoice(
                (int) $customer['id'],
                $payload['billing_period_start'],
                $payload['billing_period_end'],
            );

            if ($eligible === []) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    'Không có vận đơn hoàn tất/hoàn hàng đủ điều kiện đối soát trong khoảng thời gian này.',
                );
            }

            foreach ($eligible as $row) {
                $this->assertCustomerBranchScope(
                    isset($row['branch_id']) ? (int) $row['branch_id'] : null,
                    $scopeContext,
                );
            }

            $totalFreight = 0.0;
            $totalCod = 0.0;
            $lineItems = [];

            foreach ($eligible as $row) {
                $freight = (float) ($row['freight_amount'] ?? 0);
                $cod = (string) ($row['shipment_status'] ?? '') === 'delivered'
                    ? (float) ($row['cod_amount'] ?? 0)
                    : 0.0;
                $net = $cod - $freight;

                $totalFreight += $freight;
                $totalCod += $cod;
                $lineItems[] = [
                    'shipment_id' => (int) $row['shipment_id'],
                    'cod_transaction_id' => isset($row['cod_transaction_id']) && $row['cod_transaction_id'] !== null
                        ? (int) $row['cod_transaction_id']
                        : null,
                    'freight_amount' => $freight,
                    'cod_amount' => $cod,
                    'net_amount' => $net,
                ];
            }

            $compensationOffset = (float) ($payload['compensation_offset_amount'] ?? 0);
            $netPayable = ($totalCod - $totalFreight) + $compensationOffset;
            $direction = $payload['direction'] ?? ($netPayable >= 0 ? 'pay_customer' : 'collect_customer');

            $publicId = $this->generateUlid();
            $invoiceCode = $this->generateCode('INV');

            $invoiceId = $this->repository->insertCustomerInvoice([
                'public_id' => $publicId,
                'invoice_code' => $invoiceCode,
                'customer_id' => (int) $customer['id'],
                'billing_period_start' => $payload['billing_period_start'],
                'billing_period_end' => $payload['billing_period_end'],
                'total_shipments' => count($lineItems),
                'due_date' => $payload['due_date'],
                'direction' => $direction,
                'total_freight_ngtts' => $totalFreight,
                'total_cod_collected' => $totalCod,
                'compensation_offset_amount' => $compensationOffset,
                'net_payable_amount' => $netPayable,
                'status' => 'issued',
                'note' => $payload['note'],
                'created_by' => $userId,
            ]);

            foreach ($lineItems as $item) {
                $this->repository->insertCustomerInvoiceItem($invoiceId, $item);
            }

            $invoice = $this->repository->findCustomerInvoiceByPublicId($publicId, false);
            $items = $this->repository->listCustomerInvoiceItems($invoiceId);

            $this->repository->insertAuditLog(
                $userId,
                $customerBranchId,
                'create_customer_invoice',
                'customer_invoices',
                $invoiceId,
                null,
                [
                    'invoice_code' => $invoiceCode,
                    'customer_id' => (int) $customer['id'],
                    'total_freight_ngtts' => $totalFreight,
                    'total_cod_collected' => $totalCod,
                    'net_payable_amount' => $netPayable,
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCustomerInvoice($invoice ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function showCustomerInvoice(string $publicId, array $scopeContext): array
    {
        $invoice = $this->repository->findCustomerInvoiceByPublicId($publicId, false);
        if ($invoice === null) {
            throw new ApiException('404_NOT_FOUND', 'Không tìm thấy kỳ đối soát khách hàng.');
        }

        $this->assertCustomerBranchScope(
            $invoice['customer_branch_id'] !== null ? (int) $invoice['customer_branch_id'] : null,
            $scopeContext,
        );

        $items = $this->repository->listCustomerInvoiceItems((int) $invoice['id']);
        foreach ($items as $item) {
            $this->assertCustomerBranchScope(
                isset($item['branch_id']) ? (int) $item['branch_id'] : null,
                $scopeContext,
            );
        }

        return [
            ...$this->formatCustomerInvoice($invoice),
            'items' => $items,
        ];
    }

    /**
     * @param array{version: ?int, payment_reference: ?string} $payload
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function settleCustomerInvoice(
        string $publicId,
        array $payload,
        array $scopeContext,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($publicId, $payload, $scopeContext, $userId, $ipAddress, $userAgent): array {
            $invoice = $this->repository->findCustomerInvoiceByPublicId($publicId, true);
            if ($invoice === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy kỳ đối soát khách hàng.');
            }

            if ($invoice['customer_branch_id'] !== null) {
                $this->assertBranchInScope((int) $invoice['customer_branch_id'], $scopeContext);
            }

            $items = $this->repository->listCustomerInvoiceItems((int) $invoice['id']);
            foreach ($items as $item) {
                $this->assertCustomerBranchScope(
                    isset($item['branch_id']) ? (int) $item['branch_id'] : null,
                    $scopeContext,
                );
            }

            if ($payload['version'] !== null && (int) $invoice['version'] !== (int) $payload['version']) {
                throw new ApiException('409_VERSION_CONFLICT', 'Kỳ đối soát đã được cập nhật bởi người dùng khác.');
            }

            if ((string) $invoice['status'] === 'settled') {
                throw new ApiException('422_VALIDATION_ERROR', 'Kỳ đối soát này đã được tất toán.');
            }
            if ((string) $invoice['status'] === 'cancelled') {
                throw new ApiException('422_VALIDATION_ERROR', 'Không thể tất toán kỳ đối soát đã hủy.');
            }

            $invoiceId = (int) $invoice['id'];
            $this->repository->settleCustomerInvoice($invoiceId, $userId, $payload['payment_reference']);
            $this->repository->markInvoiceCodTransactionsSettled($invoiceId, $userId);

            $updated = $this->repository->findCustomerInvoiceByPublicId($publicId, false);
            $items = $this->repository->listCustomerInvoiceItems($invoiceId);

            $this->repository->insertAuditLog(
                $userId,
                $invoice['customer_branch_id'] !== null ? (int) $invoice['customer_branch_id'] : null,
                'settle_customer_invoice',
                'customer_invoices',
                $invoiceId,
                ['status' => $invoice['status'], 'version' => (int) $invoice['version']],
                [
                    'status' => 'settled',
                    'payment_reference' => $payload['payment_reference'],
                    'net_payable_amount' => (float) ($invoice['net_payable_amount'] ?? 0),
                    'version' => (int) ($updated['version'] ?? 0),
                ],
                $ipAddress,
                $userAgent,
            );

            return [
                ...$this->formatCustomerInvoice($updated ?? []),
                'items' => $items,
            ];
        });
    }

    /**
     * @param list<array{cod_id: int, tracking_code: ?string}> $codRefs
     */
    private function attachCodRefsToDraft(
        int $collectionId,
        int $branchId,
        int $driverId,
        array $codRefs,
        int $userId,
    ): void {
        foreach ($codRefs as $ref) {
            $cod = $this->repository->findCodTransactionByIdOrTracking($ref['cod_id'], $ref['tracking_code'], true);
            if ($cod === null) {
                throw new ApiException('404_NOT_FOUND', 'Không tìm thấy giao dịch COD tương ứng.');
            }
            if ((string) $cod['status'] !== 'driver_holding') {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Giao dịch COD của vận đơn {$cod['tracking_code']} đang ở trạng thái '{$cod['status']}', không thể đưa vào bảng kê.",
                );
            }
            if ((int) ($cod['current_branch_id'] ?? 0) !== $branchId) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Vận đơn {$cod['tracking_code']} không thuộc chi nhánh ID {$branchId}.",
                );
            }
            if ((int) ($cod['driver_id'] ?? 0) !== $driverId) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Giao dịch COD của vận đơn {$cod['tracking_code']} không thuộc tài xế ID {$driverId}.",
                );
            }
            if ($cod['collection_id'] !== null && (int) $cod['collection_id'] !== $collectionId) {
                throw new ApiException(
                    '422_VALIDATION_ERROR',
                    "Giao dịch COD của vận đơn {$cod['tracking_code']} đã nằm trong bảng kê khác.",
                );
            }

            $this->repository->attachCodToDraftCollection((int) $cod['id'], $collectionId, $userId);
        }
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
     * @return array<string, mixed>
     */
    private function assertBranchInScope(int $branchId, array $scopeContext): array
    {
        $branch = $this->repository->findBranchById($branchId);
        if ($branch === null || (int) $branch['is_active'] !== 1) {
            throw new ApiException('404_NOT_FOUND', "Không tìm thấy chi nhánh/bưu cục ID {$branchId}.");
        }

        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($allowedBranchIds !== null && !in_array($branchId, $allowedBranchIds, true)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Bạn không có quyền thao tác tài chính trên chi nhánh này.');
        }

        return $branch;
    }

    /**
     * @param array<string, mixed> $scopeContext
     */
    private function assertCustomerBranchScope(?int $customerBranchId, array $scopeContext): void
    {
        if ($customerBranchId !== null) {
            $this->assertBranchInScope($customerBranchId, $scopeContext);
            return;
        }

        $isHq = ($scopeContext['scope_type'] ?? '') === 'hq_all'
            && ($scopeContext['active_branch_id'] ?? null) === null;
        if (!$isHq) {
            throw new ApiException('403_BRANCH_SCOPE', 'Chỉ kế toán Trung tâm (HQ) mới được thao tác với khách hàng chưa gắn chi nhánh.');
        }
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatCashCollection(array $row): array
    {
        return [
            'id' => isset($row['id']) ? (int) $row['id'] : null,
            'public_id' => $row['public_id'] ?? null,
            'collection_code' => $row['collection_code'] ?? null,
            'branch_id' => isset($row['branch_id']) ? (int) $row['branch_id'] : null,
            'branch_code' => $row['branch_code'] ?? null,
            'branch_name' => $row['branch_name'] ?? null,
            'driver_id' => isset($row['driver_id']) ? (int) $row['driver_id'] : null,
            'driver_code' => $row['driver_code'] ?? '',
            'driver_name' => $row['driver_name'] ?? '',
            'driver_phone_masked' => $row['driver_phone_masked'] ?? '',
            'shipment_count' => (int) ($row['shipment_count'] ?? 0),
            'total_amount' => (float) ($row['total_amount'] ?? 0),
            'status' => $row['status'] ?? 'draft',
            'note' => $row['note'] ?? null,
            'locked_at' => $row['locked_at'] ?? null,
            'locked_by_name' => $row['locked_by_name'] ?? null,
            'cancelled_at' => $row['cancelled_at'] ?? null,
            'cancelled_by_name' => $row['cancelled_by_name'] ?? null,
            'cancel_reason' => $row['cancel_reason'] ?? null,
            'created_by_name' => $row['created_by_name'] ?? null,
            'version' => (int) ($row['version'] ?? 1),
            'created_at' => $row['created_at'] ?? null,
            'updated_at' => $row['updated_at'] ?? null,
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatRemittance(array $row): array
    {
        return [
            'id' => isset($row['id']) ? (int) $row['id'] : null,
            'public_id' => $row['public_id'] ?? null,
            'remittance_code' => $row['remittance_code'] ?? null,
            'source_branch_id' => isset($row['source_branch_id']) ? (int) $row['source_branch_id'] : null,
            'source_branch_code' => $row['source_branch_code'] ?? null,
            'source_branch_name' => $row['source_branch_name'] ?? null,
            'target_branch_id' => isset($row['target_branch_id']) && $row['target_branch_id'] !== null ? (int) $row['target_branch_id'] : null,
            'target_branch_code' => $row['target_branch_code'] ?? null,
            'target_branch_name' => $row['target_branch_name'] ?? null,
            'collection_count' => (int) ($row['collection_count'] ?? 0),
            'shipment_count' => (int) ($row['shipment_count'] ?? 0),
            'total_amount' => (float) ($row['total_amount'] ?? 0),
            'transfer_method' => $row['transfer_method'] ?? 'bank_transfer',
            'bank_name' => $row['bank_name'] ?? null,
            'bank_account_no' => $row['bank_account_no'] ?? null,
            'bank_reference_no' => $row['bank_reference_no'] ?? null,
            'receipt_image_url' => $row['receipt_image_url'] ?? null,
            'status' => $row['status'] ?? 'draft',
            'note' => $row['note'] ?? null,
            'reject_reason' => $row['reject_reason'] ?? null,
            'submitted_at' => $row['submitted_at'] ?? null,
            'verified_at' => $row['verified_at'] ?? null,
            'verified_by_name' => $row['verified_by_name'] ?? null,
            'rejected_at' => $row['rejected_at'] ?? null,
            'created_by_name' => $row['created_by_name'] ?? null,
            'version' => (int) ($row['version'] ?? 1),
            'created_at' => $row['created_at'] ?? null,
            'updated_at' => $row['updated_at'] ?? null,
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatCustomerInvoice(array $row): array
    {
        return [
            'id' => isset($row['id']) ? (int) $row['id'] : null,
            'public_id' => $row['public_id'] ?? null,
            'invoice_code' => $row['invoice_code'] ?? null,
            'customer_id' => isset($row['customer_id']) ? (int) $row['customer_id'] : null,
            'customer_code' => $row['customer_code'] ?? '',
            'customer_name' => $row['customer_name'] ?? '',
            'customer_phone_masked' => $row['customer_phone_masked'] ?? '',
            'billing_period_start' => $row['billing_period_start'] ?? null,
            'billing_period_end' => $row['billing_period_end'] ?? null,
            'due_date' => $row['due_date'] ?? null,
            'direction' => $row['direction'] ?? 'pay_customer',
            'total_freight_ngtts' => (float) ($row['total_freight_ngtts'] ?? 0),
            'total_cod_collected' => (float) ($row['total_cod_collected'] ?? 0),
            'compensation_offset_amount' => (float) ($row['compensation_offset_amount'] ?? 0),
            'net_payable_amount' => (float) ($row['net_payable_amount'] ?? 0),
            'status' => $row['status'] ?? 'issued',
            'payment_reference' => $row['payment_reference'] ?? null,
            'settled_at' => $row['settled_at'] ?? null,
            'settled_by_name' => $row['settled_by_name'] ?? null,
            'note' => $row['note'] ?? null,
            'version' => (int) ($row['version'] ?? 1),
            'created_at' => $row['created_at'] ?? null,
            'updated_at' => $row['updated_at'] ?? null,
        ];
    }

    private function generateCode(string $prefix): string
    {
        return $prefix . '-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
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