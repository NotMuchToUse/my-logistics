<?php

declare(strict_types=1);

namespace App\Modules\Finance\Validators;

use App\Core\ApiException;

final class FinanceValidator
{
    private const COLLECTION_STATUSES = ['draft', 'locked', 'unlocked', 'cancelled'];
    private const REMITTANCE_STATUSES = ['draft', 'submitted', 'verified', 'rejected'];
    private const INVOICE_STATUSES = ['draft', 'issued', 'partially_settled', 'settled', 'overdue', 'cancelled'];
    private const TRANSFER_METHODS = ['bank_transfer', 'cash', 'mixed'];

    /**
     * @param array<string, mixed> $query
     * @return array{
     *     page: int,
     *     per_page: int,
     *     branch_id: ?int,
     *     driver_id: ?int,
     *     status: ?string,
     *     collection_code: ?string,
     *     from: ?string,
     *     to: ?string
     * }
     */
    public function validateCashCollectionListQuery(array $query): array
    {
        $errors = [];
        $page = $this->positiveInt($query['page'] ?? 1, 'page', $errors) ?? 1;
        $perPage = $this->positiveInt($query['per_page'] ?? 20, 'per_page', $errors) ?? 20;
        if ($perPage > 100) {
            $perPage = 100;
        }

        $branchId = isset($query['branch_id']) && trim((string) $query['branch_id']) !== ''
            ? $this->positiveInt($query['branch_id'], 'branch_id', $errors)
            : null;
        $driverId = isset($query['driver_id']) && trim((string) $query['driver_id']) !== ''
            ? $this->positiveInt($query['driver_id'], 'driver_id', $errors)
            : null;

        $status = isset($query['status']) && trim((string) $query['status']) !== ''
            ? trim((string) $query['status'])
            : null;
        if ($status !== null && !in_array($status, self::COLLECTION_STATUSES, true)) {
            $errors['status'][] = 'Trạng thái bảng kê thu tiền không hợp lệ.';
        }

        $collectionCode = isset($query['collection_code']) && trim((string) $query['collection_code']) !== ''
            ? strtoupper(trim((string) $query['collection_code']))
            : null;

        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors);
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors);
        if ($from !== null && $to !== null && $from > $to) {
            $errors['to'][] = 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
        }

        $this->throwIfErrors($errors);

        return [
            'page' => $page,
            'per_page' => $perPage,
            'branch_id' => $branchId,
            'driver_id' => $driverId,
            'status' => $status,
            'collection_code' => $collectionCode,
            'from' => $from,
            'to' => $to,
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{branch_id: ?int, driver_id: ?int, tracking_code: ?string}
     */
    public function validateDriverHoldingsQuery(array $query): array
    {
        $errors = [];
        $branchId = isset($query['branch_id']) && trim((string) $query['branch_id']) !== ''
            ? $this->positiveInt($query['branch_id'], 'branch_id', $errors)
            : null;
        $driverId = isset($query['driver_id']) && trim((string) $query['driver_id']) !== ''
            ? $this->positiveInt($query['driver_id'], 'driver_id', $errors)
            : null;
        $trackingCode = isset($query['tracking_code']) && trim((string) $query['tracking_code']) !== ''
            ? strtoupper(trim((string) $query['tracking_code']))
            : null;

        $this->throwIfErrors($errors);

        return [
            'branch_id' => $branchId,
            'driver_id' => $driverId,
            'tracking_code' => $trackingCode,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{
     *     branch_id: int,
     *     driver_id: int,
     *     note: ?string,
     *     cod_refs: list<array{cod_id: int, tracking_code: ?string}>
     * }
     */
    public function validateCreateCashCollection(array $body): array
    {
        $errors = [];
        $branchId = $this->positiveInt($body['branch_id'] ?? null, 'branch_id', $errors, true);
        $driverId = $this->positiveInt($body['driver_id'] ?? null, 'driver_id', $errors, true);
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;

        $codRefs = $this->extractCodRefs($body, $errors);
        $this->throwIfErrors($errors);

        return [
            'branch_id' => (int) $branchId,
            'driver_id' => (int) $driverId,
            'note' => $note,
            'cod_refs' => $codRefs,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{cod_refs: list<array{cod_id: int, tracking_code: ?string}>, version: ?int}
     */
    public function validateModifyCollectionItems(array $body): array
    {
        $errors = [];
        $codRefs = $this->extractCodRefs($body, $errors);
        if ($codRefs === []) {
            $errors['cod_ids'][] = 'Vui lòng cung cấp ít nhất 1 giao dịch COD (cod_id, cod_ids hoặc tracking_code).';
        }
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;

        $this->throwIfErrors($errors);

        return [
            'cod_refs' => $codRefs,
            'version' => $version,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{version: ?int}
     */
    public function validateVersionPayload(array $body): array
    {
        $errors = [];
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $this->throwIfErrors($errors);

        return ['version' => $version];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{version: ?int, note: ?string}
     */
    public function validateLockCashCollection(array $body): array
    {
        $errors = [];
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;

        $this->throwIfErrors($errors);

        return [
            'version' => $version,
            'note' => $note,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{cancel_reason: string, version: ?int}
     */
    public function validateCancelCashCollection(array $body): array
    {
        $errors = [];
        $reason = trim((string) ($body['cancel_reason'] ?? ''));
        if (mb_strlen($reason) < 3) {
            $errors['cancel_reason'][] = 'Vui lòng nhập lý do hủy bảng kê (tối thiểu 3 ký tự).';
        } elseif (mb_strlen($reason) > 500) {
            $errors['cancel_reason'][] = 'Lý do hủy bảng kê tối đa 500 ký tự.';
        }

        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;

        $this->throwIfErrors($errors);

        return [
            'cancel_reason' => $reason,
            'version' => $version,
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{
     *     page: int,
     *     per_page: int,
     *     source_branch_id: ?int,
     *     status: ?string,
     *     remittance_code: ?string,
     *     from: ?string,
     *     to: ?string
     * }
     */
    public function validateRemittanceListQuery(array $query): array
    {
        $errors = [];
        $page = $this->positiveInt($query['page'] ?? 1, 'page', $errors) ?? 1;
        $perPage = $this->positiveInt($query['per_page'] ?? 20, 'per_page', $errors) ?? 20;
        if ($perPage > 100) {
            $perPage = 100;
        }

        $sourceBranchId = isset($query['source_branch_id']) && trim((string) $query['source_branch_id']) !== ''
            ? $this->positiveInt($query['source_branch_id'], 'source_branch_id', $errors)
            : (isset($query['branch_id']) && trim((string) $query['branch_id']) !== ''
                ? $this->positiveInt($query['branch_id'], 'branch_id', $errors)
                : null);

        $status = isset($query['status']) && trim((string) $query['status']) !== ''
            ? trim((string) $query['status'])
            : null;
        if ($status !== null && !in_array($status, self::REMITTANCE_STATUSES, true)) {
            $errors['status'][] = 'Trạng thái phiếu nộp tiền không hợp lệ.';
        }

        $remittanceCode = isset($query['remittance_code']) && trim((string) $query['remittance_code']) !== ''
            ? strtoupper(trim((string) $query['remittance_code']))
            : null;

        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors);
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors);
        if ($from !== null && $to !== null && $from > $to) {
            $errors['to'][] = 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
        }

        $this->throwIfErrors($errors);

        return [
            'page' => $page,
            'per_page' => $perPage,
            'source_branch_id' => $sourceBranchId,
            'status' => $status,
            'remittance_code' => $remittanceCode,
            'from' => $from,
            'to' => $to,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{
     *     source_branch_id: int,
     *     target_branch_id: ?int,
     *     collection_public_ids: list<string>,
     *     transfer_method: string,
     *     bank_name: ?string,
     *     bank_account_no: ?string,
     *     bank_reference_no: ?string,
     *     receipt_image_url: ?string,
     *     note: ?string,
     *     submit_now: bool
     * }
     */
    public function validateCreateRemittance(array $body): array
    {
        $errors = [];
        $sourceBranchId = $this->positiveInt(
            $body['source_branch_id'] ?? $body['branch_id'] ?? null,
            'source_branch_id',
            $errors,
            true,
        );
        $targetBranchId = isset($body['target_branch_id']) && $body['target_branch_id'] !== ''
            ? $this->positiveInt($body['target_branch_id'], 'target_branch_id', $errors)
            : null;

        $collectionIds = [];
        if (isset($body['collection_public_ids']) && is_array($body['collection_public_ids'])) {
            foreach ($body['collection_public_ids'] as $cid) {
                $val = trim((string) $cid);
                if ($val !== '' && !in_array($val, $collectionIds, true)) {
                    $collectionIds[] = $val;
                }
            }
        }
        if ($collectionIds === []) {
            $errors['collection_public_ids'][] = 'Vui lòng chọn ít nhất 1 bảng kê COD đã khóa (collection_public_ids).';
        }

        $transferMethod = trim((string) ($body['transfer_method'] ?? 'bank_transfer'));
        if (!in_array($transferMethod, self::TRANSFER_METHODS, true)) {
            $errors['transfer_method'][] = 'Hình thức nộp tiền không hợp lệ.';
        }

        $bankName = isset($body['bank_name']) && trim((string) $body['bank_name']) !== ''
            ? mb_substr(trim((string) $body['bank_name']), 0, 120)
            : null;
        $bankAccountNo = isset($body['bank_account_no']) && trim((string) $body['bank_account_no']) !== ''
            ? mb_substr(trim((string) $body['bank_account_no']), 0, 60)
            : null;
        $bankReferenceNo = isset($body['bank_reference_no']) && trim((string) $body['bank_reference_no']) !== ''
            ? mb_substr(trim((string) $body['bank_reference_no']), 0, 100)
            : null;
        $receiptImageUrl = isset($body['receipt_image_url']) && trim((string) $body['receipt_image_url']) !== ''
            ? mb_substr(trim((string) $body['receipt_image_url']), 0, 500)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;

        $submitNow = filter_var($body['submit_now'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $this->throwIfErrors($errors);

        return [
            'source_branch_id' => (int) $sourceBranchId,
            'target_branch_id' => $targetBranchId,
            'collection_public_ids' => $collectionIds,
            'transfer_method' => $transferMethod,
            'bank_name' => $bankName,
            'bank_account_no' => $bankAccountNo,
            'bank_reference_no' => $bankReferenceNo,
            'receipt_image_url' => $receiptImageUrl,
            'note' => $note,
            'submit_now' => $submitNow,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{version: ?int, note: ?string}
     */
    public function validateSubmitRemittance(array $body): array
    {
        $errors = [];
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;
        $this->throwIfErrors($errors);

        return ['version' => $version, 'note' => $note];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{version: ?int, note: ?string}
     */
    public function validateVerifyRemittance(array $body): array
    {
        $errors = [];
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;
        $this->throwIfErrors($errors);

        return ['version' => $version, 'note' => $note];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{reject_reason: string, version: ?int, note: ?string}
     */
    public function validateRejectRemittance(array $body): array
    {
        $errors = [];
        $reason = trim((string) ($body['reject_reason'] ?? ''));
        if (mb_strlen($reason) < 3) {
            $errors['reject_reason'][] = 'Vui lòng nhập lý do từ chối phiếu nộp tiền (tối thiểu 3 ký tự).';
        } elseif (mb_strlen($reason) > 500) {
            $errors['reject_reason'][] = 'Lý do từ chối tối đa 500 ký tự.';
        }

        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;

        $this->throwIfErrors($errors);

        return [
            'reject_reason' => $reason,
            'version' => $version,
            'note' => $note,
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{page: int, per_page: int, customer_id: ?int, status: ?string, invoice_code: ?string}
     */
    public function validateCustomerInvoiceListQuery(array $query): array
    {
        $errors = [];
        $page = $this->positiveInt($query['page'] ?? 1, 'page', $errors) ?? 1;
        $perPage = $this->positiveInt($query['per_page'] ?? 20, 'per_page', $errors) ?? 20;
        if ($perPage > 100) {
            $perPage = 100;
        }

        $customerId = isset($query['customer_id']) && trim((string) $query['customer_id']) !== ''
            ? $this->positiveInt($query['customer_id'], 'customer_id', $errors)
            : null;
        $status = isset($query['status']) && trim((string) $query['status']) !== ''
            ? trim((string) $query['status'])
            : null;
        if ($status !== null && !in_array($status, self::INVOICE_STATUSES, true)) {
            $errors['status'][] = 'Trạng thái kỳ đối soát không hợp lệ.';
        }
        $invoiceCode = isset($query['invoice_code']) && trim((string) $query['invoice_code']) !== ''
            ? strtoupper(trim((string) $query['invoice_code']))
            : null;

        $this->throwIfErrors($errors);

        return [
            'page' => $page,
            'per_page' => $perPage,
            'customer_id' => $customerId,
            'status' => $status,
            'invoice_code' => $invoiceCode,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{
     *     customer_id: int,
     *     billing_period_start: string,
     *     billing_period_end: string,
     *     due_date: ?string,
     *     direction: ?string,
     *     compensation_offset_amount: float,
     *     note: ?string
     * }
     */
    public function validateCreateCustomerInvoice(array $body): array
    {
        $errors = [];
        $customerId = $this->positiveInt($body['customer_id'] ?? null, 'customer_id', $errors, true);
        $start = $this->validateIsoDate($body['billing_period_start'] ?? null, 'billing_period_start', $errors);
        $end = $this->validateIsoDate($body['billing_period_end'] ?? null, 'billing_period_end', $errors);

        if ($start === null) {
            $errors['billing_period_start'][] = 'Vui lòng chọn ngày bắt đầu kỳ đối soát.';
        }
        if ($end === null) {
            $errors['billing_period_end'][] = 'Vui lòng chọn ngày kết thúc kỳ đối soát.';
        }
        if ($start !== null && $end !== null && $start > $end) {
            $errors['billing_period_end'][] = 'Ngày kết thúc kỳ đối soát phải từ ngày bắt đầu trở đi.';
        }

        $dueDate = $this->validateIsoDate($body['due_date'] ?? null, 'due_date', $errors);
        $direction = isset($body['direction']) && trim((string) $body['direction']) !== ''
            ? trim((string) $body['direction'])
            : null;
        if ($direction !== null && !in_array($direction, ['pay_customer', 'collect_customer', 'balanced'], true)) {
            $errors['direction'][] = 'Hướng thanh toán đối soát không hợp lệ.';
        }

        $compensationOffset = 0.0;
        if (isset($body['compensation_offset_amount']) && $body['compensation_offset_amount'] !== '') {
            if (!is_numeric($body['compensation_offset_amount'])) {
                $errors['compensation_offset_amount'][] = 'Số tiền cấn trừ đền bù phải là số.';
            } else {
                $compensationOffset = (float) $body['compensation_offset_amount'];
            }
        }

        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;

        $this->throwIfErrors($errors);

        return [
            'customer_id' => (int) $customerId,
            'billing_period_start' => (string) $start,
            'billing_period_end' => (string) $end,
            'due_date' => $dueDate,
            'direction' => $direction,
            'compensation_offset_amount' => $compensationOffset,
            'note' => $note,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{version: ?int, payment_reference: ?string}
     */
    public function validateSettleCustomerInvoice(array $body): array
    {
        $errors = [];
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $paymentReference = isset($body['payment_reference']) && trim((string) $body['payment_reference']) !== ''
            ? mb_substr(trim((string) $body['payment_reference']), 0, 120)
            : null;

        $this->throwIfErrors($errors);

        return [
            'version' => $version,
            'payment_reference' => $paymentReference,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @param array<string, list<string>> $errors
     * @return list<array{cod_id: int, tracking_code: ?string}>
     */
    private function extractCodRefs(array $body, array &$errors): array
    {
        $refs = [];
        $seen = [];

        if (isset($body['cod_id']) && $body['cod_id'] !== '') {
            $id = $this->positiveInt($body['cod_id'], 'cod_id', $errors);
            if ($id !== null) {
                $key = "id:{$id}";
                if (!isset($seen[$key])) {
                    $seen[$key] = true;
                    $refs[] = ['cod_id' => $id, 'tracking_code' => null];
                }
            }
        }

        if (isset($body['cod_ids'])) {
            if (!is_array($body['cod_ids'])) {
                $errors['cod_ids'][] = 'cod_ids phải là một mảng số nguyên dương.';
            } else {
                foreach ($body['cod_ids'] as $idx => $rawId) {
                    $id = $this->positiveInt($rawId, "cod_ids.{$idx}", $errors);
                    if ($id !== null) {
                        $key = "id:{$id}";
                        if (!isset($seen[$key])) {
                            $seen[$key] = true;
                            $refs[] = ['cod_id' => $id, 'tracking_code' => null];
                        }
                    }
                }
            }
        }

        if (isset($body['tracking_codes']) && is_array($body['tracking_codes'])) {
            foreach ($body['tracking_codes'] as $code) {
                $norm = strtoupper(trim((string) $code));
                if ($norm !== '') {
                    $key = "code:{$norm}";
                    if (!isset($seen[$key])) {
                        $seen[$key] = true;
                        $refs[] = ['cod_id' => 0, 'tracking_code' => $norm];
                    }
                }
            }
        }

        return $refs;
    }

    /**
     * @param array<string, list<string>> $errors
     */
    private function validateIsoDate(mixed $value, string $field, array &$errors): ?string
    {
        if ($value === null || trim((string) $value) === '') {
            return null;
        }
        $date = trim((string) $value);
        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if ($parsed === false || $parsed->format('Y-m-d') !== $date) {
            $errors[$field][] = "Trường {$field} phải đúng định dạng YYYY-MM-DD.";
            return null;
        }

        return $date;
    }

    /**
     * @param array<string, list<string>> $errors
     */
    private function positiveInt(mixed $value, string $field, array &$errors, bool $required = false): ?int
    {
        if ($value === null || $value === '') {
            if ($required) {
                $errors[$field][] = "Trường {$field} là bắt buộc.";
            }
            return null;
        }
        $int = filter_var($value, FILTER_VALIDATE_INT);
        if ($int === false || $int < 1) {
            $errors[$field][] = "Trường {$field} phải là số nguyên dương.";
            return null;
        }

        return (int) $int;
    }

    /**
     * @param array<string, list<string>> $errors
     */
    private function throwIfErrors(array $errors): void
    {
        if ($errors !== []) {
            throw new ApiException('422_VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', $errors);
        }
    }
}