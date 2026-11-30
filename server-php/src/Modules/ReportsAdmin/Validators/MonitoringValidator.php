<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Validators;
use App\Core\ApiException;
final class MonitoringValidator
{
    /**
     * @param array<string, mixed> $query
     * @return array{
     *     page: int,
     *     per_page: int,
     *     driver_id: ?int,
     *     shipment_id: ?int,
     *     from: ?string,
     *     to: ?string,
     *     latest_only: bool
     * }
     */
    public function validateDriverGpsQuery(array $query): array
    {
        $errors = [];
        $page = $this->positiveInt($query['page'] ?? 1, 'page', $errors) ?? 1;
        $perPage = $this->positiveInt($query['per_page'] ?? 50, 'per_page', $errors) ?? 50;
        if ($perPage > 200) {
            $perPage = 200;
        }
        $driverId = isset($query['driver_id']) && trim((string) $query['driver_id']) !== ''
            ? $this->positiveInt($query['driver_id'], 'driver_id', $errors)
            : null;
        $shipmentId = isset($query['shipment_id']) && trim((string) $query['shipment_id']) !== ''
            ? $this->positiveInt($query['shipment_id'], 'shipment_id', $errors)
            : null;
        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors);
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors);
        $latestOnly = filter_var($query['latest_only'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $this->throwIfErrors($errors);
        return [
            'page' => $page,
            'per_page' => $perPage,
            'driver_id' => $driverId,
            'shipment_id' => $shipmentId,
            'from' => $from,
            'to' => $to,
            'latest_only' => $latestOnly,
        ];
    }
    /**
     * @param array<string, mixed> $query
     * @return array{
     *     page: int,
     *     per_page: int,
     *     user_id: ?int,
     *     branch_id: ?int,
     *     action: ?string,
     *     table_name: ?string,
     *     record_id: ?int,
     *     from: ?string,
     *     to: ?string
     * }
     */
    public function validateAuditLogsQuery(array $query): array
    {
        $errors = [];
        $page = $this->positiveInt($query['page'] ?? 1, 'page', $errors) ?? 1;
        $perPage = $this->positiveInt($query['per_page'] ?? 30, 'per_page', $errors) ?? 30;
        if ($perPage > 100) {
            $perPage = 100;
        }
        $userId = isset($query['user_id']) && trim((string) $query['user_id']) !== ''
            ? $this->positiveInt($query['user_id'], 'user_id', $errors)
            : null;
        $branchId = isset($query['branch_id']) && trim((string) $query['branch_id']) !== ''
            ? $this->positiveInt($query['branch_id'], 'branch_id', $errors)
            : null;
        $action = isset($query['action']) && trim((string) $query['action']) !== ''
            ? trim((string) $query['action'])
            : null;
        $tableName = isset($query['table_name']) && trim((string) $query['table_name']) !== ''
            ? trim((string) $query['table_name'])
            : null;
        $recordId = isset($query['record_id']) && trim((string) $query['record_id']) !== ''
            ? $this->positiveInt($query['record_id'], 'record_id', $errors)
            : null;
        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors);
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors);
        $this->throwIfErrors($errors);
        return [
            'page' => $page,
            'per_page' => $perPage,
            'user_id' => $userId,
            'branch_id' => $branchId,
            'action' => $action,
            'table_name' => $tableName,
            'record_id' => $recordId,
            'from' => $from,
            'to' => $to,
        ];
    }
    /**
     * @param array<string, mixed> $query
     * @return array{
     *     page: int,
     *     per_page: int,
     *     level: ?string,
     *     error_code: ?string,
     *     keyword: ?string,
     *     from: ?string,
     *     to: ?string
     * }
     */
    public function validateSystemErrorLogsQuery(array $query): array
    {
        $errors = [];
        $page = $this->positiveInt($query['page'] ?? 1, 'page', $errors) ?? 1;
        $perPage = $this->positiveInt($query['per_page'] ?? 30, 'per_page', $errors) ?? 30;
        if ($perPage > 100) {
            $perPage = 100;
        }
        $level = isset($query['level']) && trim((string) $query['level']) !== ''
            ? strtolower(trim((string) $query['level']))
            : null;
        $errorCode = isset($query['error_code']) && trim((string) $query['error_code']) !== ''
            ? strtoupper(trim((string) $query['error_code']))
            : null;
        $keyword = isset($query['keyword']) && trim((string) $query['keyword']) !== ''
            ? trim((string) $query['keyword'])
            : null;
        $from = $this->validateIsoDate($query['from'] ?? null, 'from', $errors);
        $to = $this->validateIsoDate($query['to'] ?? null, 'to', $errors);
        $this->throwIfErrors($errors);
        return [
            'page' => $page,
            'per_page' => $perPage,
            'level' => $level,
            'error_code' => $errorCode,
            'keyword' => $keyword,
            'from' => $from,
            'to' => $to,
        ];
    }
    /**
     * @param array<string, mixed> $query
     * @return array{group: ?string, key: ?string}
     */
    public function validateSystemSettingsQuery(array $query): array
    {
        $group = isset($query['group']) && trim((string) $query['group']) !== ''
            ? trim((string) $query['group'])
            : (isset($query['category']) && trim((string) $query['category']) !== ''
                ? trim((string) $query['category'])
                : null);
        $key = isset($query['key']) && trim((string) $query['key']) !== ''
            ? trim((string) $query['key'])
            : null;
        return [
            'group' => $group,
            'key' => $key,
        ];
    }
    /**
     * @param array<string, mixed> $body
     * @return array{settings: list<array{key: string, value: mixed, group: ?string, description: ?string}>}
     */
    public function validateUpdateSystemSettings(array $body): array
    {
        $errors = [];
        $items = [];
        if (isset($body['settings']) && is_array($body['settings'])) {
            foreach ($body['settings'] as $idx => $entry) {
                if (!is_array($entry) || empty(trim((string) ($entry['key'] ?? '')))) {
                    $errors["settings.{$idx}"][] = 'Mỗi cấu hình phải có key hợp lệ.';
                    continue;
                }
                $items[] = [
                    'key' => trim((string) $entry['key']),
                    'value' => $entry['value'] ?? null,
                    'group' => isset($entry['group']) ? trim((string) $entry['group']) : null,
                    'description' => isset($entry['description']) ? trim((string) $entry['description']) : null,
                ];
            }
        } elseif (!empty(trim((string) ($body['key'] ?? '')))) {
            $items[] = [
                'key' => trim((string) $body['key']),
                'value' => $body['value'] ?? null,
                'group' => isset($body['group']) ? trim((string) $body['group']) : null,
                'description' => isset($body['description']) ? trim((string) $body['description']) : null,
            ];
        }
        if ($items === []) {
            $errors['settings'][] = 'Vui lòng cung cấp danh sách settings hoặc cặp key/value cần cập nhật.';
        }
        $this->throwIfErrors($errors);
        return ['settings' => $items];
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
            throw new ApiException('422_VALIDATION_ERROR', 'Tham số không hợp lệ.', $errors);
        }
    }
}