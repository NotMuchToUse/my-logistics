<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Validators;
use App\Core\ApiException;
final class ReportValidator
{
    /**
     * @param array<string, mixed> $query
     * @return array{from: string, to: string, branch_id: ?int, customer_id: ?int, service_type_id: ?int}
     */
    public function validateShipmentsSummaryQuery(array $query): array
    {
        $errors = [];
        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors) ?? date('Y-m-01');
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors) ?? date('Y-m-d');
        if ($from > $to) {
            $errors['to'][] = 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
        }
        $branchId = isset($query['branch_id']) && trim((string) $query['branch_id']) !== ''
            ? $this->positiveInt($query['branch_id'], 'branch_id', $errors)
            : null;
        $customerId = isset($query['customer_id']) && trim((string) $query['customer_id']) !== ''
            ? $this->positiveInt($query['customer_id'], 'customer_id', $errors)
            : null;
        $serviceTypeId = isset($query['service_type_id']) && trim((string) $query['service_type_id']) !== ''
            ? $this->positiveInt($query['service_type_id'], 'service_type_id', $errors)
            : null;
        $this->throwIfErrors($errors);
        return [
            'from' => $from,
            'to' => $to,
            'branch_id' => $branchId,
            'customer_id' => $customerId,
            'service_type_id' => $serviceTypeId,
        ];
    }
    /**
     * @param array<string, mixed> $query
     * @return array{from: ?string, to: ?string, branch_id: ?int, driver_id: ?int, customer_id: ?int, service_type_id: ?int}
     */
    public function validateCodDebtQuery(array $query): array
    {
        $errors = [];
        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors);
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors);
        if ($from !== null && $to !== null && $from > $to) {
            $errors['to'][] = 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
        }
        $branchId = isset($query['branch_id']) && trim((string) $query['branch_id']) !== ''
            ? $this->positiveInt($query['branch_id'], 'branch_id', $errors)
            : null;
        $driverId = isset($query['driver_id']) && trim((string) $query['driver_id']) !== ''
            ? $this->positiveInt($query['driver_id'], 'driver_id', $errors)
            : null;
        $customerId = isset($query['customer_id']) && trim((string) $query['customer_id']) !== ''
            ? $this->positiveInt($query['customer_id'], 'customer_id', $errors)
            : null;
        $serviceTypeId = isset($query['service_type_id']) && trim((string) $query['service_type_id']) !== ''
            ? $this->positiveInt($query['service_type_id'], 'service_type_id', $errors)
            : null;
        $this->throwIfErrors($errors);
        return [
            'from' => $from,
            'to' => $to,
            'branch_id' => $branchId,
            'driver_id' => $driverId,
            'customer_id' => $customerId,
            'service_type_id' => $serviceTypeId,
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
            throw new ApiException('422_VALIDATION_ERROR', 'Tham số truy vấn báo cáo không hợp lệ.', $errors);
        }
    }
}