<?php
declare(strict_types=1);
namespace App\Modules\IncidentCompensation\Validators;
use App\Core\ApiException;
final class CompensationValidator
{
    private const STATUSES = ['pending', 'submitted', 'draft', 'approved', 'rejected', 'paid', 'settled', 'completed', 'cancelled'];
    private const INCIDENT_TYPES = ['lost', 'damaged', 'delayed', 'wrong_delivery', 'other'];
    private const PAYOUT_METHODS = ['bank_transfer', 'cash', 'invoice_offset'];
    /**
     * @param array<string, mixed> $query
     * @return array{
     *     page: int,
     *     per_page: int,
     *     branch_id: ?int,
     *     status: ?string,
     *     tracking_code: ?string,
     *     compensation_code: ?string,
     *     from: ?string,
     *     to: ?string
     * }
     */
    public function validateListQuery(array $query): array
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
        $status = isset($query['status']) && trim((string) $query['status']) !== ''
            ? trim((string) $query['status'])
            : null;
        if ($status !== null && !in_array($status, self::STATUSES, true)) {
            $errors['status'][] = 'Trạng thái hồ sơ đền bù không hợp lệ.';
        }
        $trackingCode = isset($query['tracking_code']) && trim((string) $query['tracking_code']) !== ''
            ? strtoupper(trim((string) $query['tracking_code']))
            : null;
        $compensationCode = isset($query['compensation_code']) && trim((string) $query['compensation_code']) !== ''
            ? strtoupper(trim((string) $query['compensation_code']))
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
            'status' => $status,
            'tracking_code' => $trackingCode,
            'compensation_code' => $compensationCode,
            'from' => $from,
            'to' => $to,
        ];
    }
    /**
     * @param array<string, mixed> $body
     * @return array{
     *     shipment_id: int,
     *     tracking_code: ?string,
     *     branch_id: ?int,
     *     incident_type: string,
     *     reason: string,
     *     proposed_amount: float,
     *     responsible_user_id: ?int,
     *     evidence_urls: list<string>,
     *     note: ?string
     * }
     */
    public function validateCreate(array $body): array
    {
        $errors = [];
        $shipmentId = isset($body['shipment_id']) && $body['shipment_id'] !== ''
            ? ($this->positiveInt($body['shipment_id'], 'shipment_id', $errors) ?? 0)
            : 0;
        $trackingCode = isset($body['tracking_code']) && trim((string) $body['tracking_code']) !== ''
            ? strtoupper(trim((string) $body['tracking_code']))
            : null;
        if ($shipmentId === 0 && $trackingCode === null) {
            $errors['tracking_code'][] = 'Vui lòng cung cấp shipment_id hoặc tracking_code.';
        }
        $branchId = isset($body['branch_id']) && $body['branch_id'] !== ''
            ? $this->positiveInt($body['branch_id'], 'branch_id', $errors)
            : null;
        $incidentType = trim((string) ($body['incident_type'] ?? 'other'));
        if (!in_array($incidentType, self::INCIDENT_TYPES, true)) {
            $errors['incident_type'][] = 'Loại sự cố đền bù không hợp lệ.';
        }
        $reason = trim((string) ($body['reason'] ?? ''));
        if (mb_strlen($reason) < 5) {
            $errors['reason'][] = 'Vui lòng nhập lý do đền bù tối thiểu 5 ký tự.';
        } elseif (mb_strlen($reason) > 1000) {
            $errors['reason'][] = 'Lý do đền bù tối đa 1000 ký tự.';
        }
        $rawAmount = $body['proposed_amount'] ?? $body['claim_amount'] ?? null;
        $proposedAmount = 0.0;
        if ($rawAmount === null || $rawAmount === '' || !is_numeric($rawAmount) || (float) $rawAmount <= 0) {
            $errors['proposed_amount'][] = 'Số tiền đề xuất đền bù phải lớn hơn 0.';
        } else {
            $proposedAmount = round((float) $rawAmount, 2);
        }
        $responsibleUserId = isset($body['responsible_user_id']) && $body['responsible_user_id'] !== ''
            ? $this->positiveInt($body['responsible_user_id'], 'responsible_user_id', $errors)
            : null;
        $evidenceUrls = [];
        if (isset($body['evidence_urls']) && is_array($body['evidence_urls'])) {
            foreach ($body['evidence_urls'] as $url) {
                $clean = trim((string) $url);
                if ($clean !== '') {
                    $evidenceUrls[] = mb_substr($clean, 0, 500);
                }
            }
        }
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;
        $this->throwIfErrors($errors);
        return [
            'shipment_id' => $shipmentId,
            'tracking_code' => $trackingCode,
            'branch_id' => $branchId,
            'incident_type' => $incidentType,
            'reason' => $reason,
            'proposed_amount' => $proposedAmount,
            'responsible_user_id' => $responsibleUserId,
            'evidence_urls' => $evidenceUrls,
            'note' => $note,
        ];
    }
    /**
     * @param array<string, mixed> $body
     * @return array{
     *     approved_amount: float,
     *     company_share_amount: ?float,
     *     employee_share_amount: float,
     *     responsible_user_id: ?int,
     *     note: ?string,
     *     version: ?int
     * }
     */
    public function validateApprove(array $body): array
    {
        $errors = [];
        $rawApproved = $body['approved_amount'] ?? null;
        $approvedAmount = 0.0;
        if ($rawApproved === null || $rawApproved === '' || !is_numeric($rawApproved) || (float) $rawApproved <= 0) {
            $errors['approved_amount'][] = 'Số tiền phê duyệt đền bù phải lớn hơn 0.';
        } else {
            $approvedAmount = round((float) $rawApproved, 2);
        }
        $employeeShare = 0.0;
        if (isset($body['employee_share_amount']) && $body['employee_share_amount'] !== '') {
            if (!is_numeric($body['employee_share_amount']) || (float) $body['employee_share_amount'] < 0) {
                $errors['employee_share_amount'][] = 'Phần chi phí nhân viên chịu phải từ 0 trở lên.';
            } else {
                $employeeShare = round((float) $body['employee_share_amount'], 2);
            }
        }
        $companyShare = null;
        if (isset($body['company_share_amount']) && $body['company_share_amount'] !== '') {
            if (!is_numeric($body['company_share_amount']) || (float) $body['company_share_amount'] < 0) {
                $errors['company_share_amount'][] = 'Phần chi phí công ty chịu phải từ 0 trở lên.';
            } else {
                $companyShare = round((float) $body['company_share_amount'], 2);
            }
        }
        $responsibleUserId = isset($body['responsible_user_id']) && $body['responsible_user_id'] !== ''
            ? $this->positiveInt($body['responsible_user_id'], 'responsible_user_id', $errors)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $this->throwIfErrors($errors);
        return [
            'approved_amount' => $approvedAmount,
            'company_share_amount' => $companyShare,
            'employee_share_amount' => $employeeShare,
            'responsible_user_id' => $responsibleUserId,
            'note' => $note,
            'version' => $version,
        ];
    }
    /**
     * @param array<string, mixed> $body
     * @return array{reject_reason: string, version: ?int}
     */
    public function validateReject(array $body): array
    {
        $errors = [];
        $reason = trim((string) ($body['reject_reason'] ?? ''));
        if (mb_strlen($reason) < 3) {
            $errors['reject_reason'][] = 'Vui lòng nhập lý do từ chối tối thiểu 3 ký tự.';
        } elseif (mb_strlen($reason) > 500) {
            $errors['reject_reason'][] = 'Lý do từ chối tối đa 500 ký tự.';
        }
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $this->throwIfErrors($errors);
        return [
            'reject_reason' => $reason,
            'version' => $version,
        ];
    }
    /**
     * @param array<string, mixed> $body
     * @return array{
     *     payout_method: string,
     *     payment_reference: ?string,
     *     note: ?string,
     *     version: ?int
     * }
     */
    public function validatePay(array $body): array
    {
        $errors = [];
        $payoutMethod = trim((string) ($body['payout_method'] ?? 'bank_transfer'));
        if (!in_array($payoutMethod, self::PAYOUT_METHODS, true)) {
            $errors['payout_method'][] = 'Phương thức chi trả đền bù không hợp lệ.';
        }
        $paymentReference = isset($body['payment_reference']) && trim((string) $body['payment_reference']) !== ''
            ? mb_substr(trim((string) $body['payment_reference']), 0, 120)
            : null;
        $note = isset($body['note']) && trim((string) $body['note']) !== ''
            ? mb_substr(trim((string) $body['note']), 0, 500)
            : null;
        $version = isset($body['version']) && $body['version'] !== ''
            ? $this->positiveInt($body['version'], 'version', $errors)
            : null;
        $this->throwIfErrors($errors);
        return [
            'payout_method' => $payoutMethod,
            'payment_reference' => $paymentReference,
            'note' => $note,
            'version' => $version,
        ];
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
    private function positiveInt(mixed $value, string $field, array &$errors): ?int
    {
        if ($value === null || $value === '') {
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