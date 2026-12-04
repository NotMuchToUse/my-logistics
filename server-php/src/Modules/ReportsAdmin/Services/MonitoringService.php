<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Services;
use App\Core\ApiException;
use App\Core\Database;
use App\Modules\ReportsAdmin\Repositories\MonitoringRepository;
final class MonitoringService
{
    public function __construct(private readonly MonitoringRepository $repository)
    {
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listDriverGpsLogs(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        $result = $this->repository->paginateDriverGpsLogs($filters, $allowedBranchIds);
        $items = array_map(static fn (array $r): array => [
            'id' => (int) $r['id'],
            'driver_id' => isset($r['driver_id']) ? (int) $r['driver_id'] : null,
            'branch_id' => isset($r['branch_id']) ? (int) $r['branch_id'] : null,
            'driver_code' => $r['driver_code'] ?? '',
            'driver_name' => $r['driver_name'] ?? '',
            'driver_phone_masked' => $r['driver_phone_masked'] ?? '',
            'shipment_id' => isset($r['shipment_id']) && $r['shipment_id'] !== null ? (int) $r['shipment_id'] : null,
            'tracking_code' => $r['tracking_code'] ?? null,
            'latitude' => (float) ($r['latitude'] ?? $r['lat'] ?? 0),
            'longitude' => (float) ($r['longitude'] ?? $r['lng'] ?? $r['lon'] ?? 0),
            'speed_kmh' => isset($r['speed_kmh']) ? (float) $r['speed_kmh'] : (isset($r['speed']) ? (float) $r['speed'] : null),
            'heading' => isset($r['heading']) ? (float) $r['heading'] : null,
            'accuracy_m' => isset($r['accuracy_m']) ? (float) $r['accuracy_m'] : (isset($r['accuracy']) ? (float) $r['accuracy'] : null),
            'battery_level' => isset($r['battery_level']) ? (int) $r['battery_level'] : null,
            'recorded_at' => $r['recorded_at'] ?? $r['logged_at'] ?? $r['created_at'] ?? null,
        ], $result['items']);
        return [
            'items' => $items,
            'total' => $result['total'],
        ];
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listAuditLogs(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($filters['branch_id'] !== null && $allowedBranchIds !== null && !in_array((int) $filters['branch_id'], $allowedBranchIds, true)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Bạn không có quyền xem audit logs của chi nhánh này.');
        }
        $result = $this->repository->paginateAuditLogs($filters, $allowedBranchIds);
        $items = array_map(static fn (array $r): array => [
            'id' => (int) $r['id'],
            'user_id' => isset($r['user_id']) ? (int) $r['user_id'] : null,
            'user_code' => $r['user_code'] ?? '',
            'user_name' => $r['user_name'] ?? '',
            'branch_id' => isset($r['branch_id']) && $r['branch_id'] !== null ? (int) $r['branch_id'] : null,
            'branch_code' => $r['branch_code'] ?? '',
            'branch_name' => $r['branch_name'] ?? '',
            'action' => $r['action'] ?? '',
            'table_name' => $r['table_name'] ?? ($r['entity_type'] ?? ''),
            'record_id' => isset($r['record_id']) ? (int) $r['record_id'] : (isset($r['entity_id']) ? (int) $r['entity_id'] : null),
            'old_values' => !empty($r['old_values']) ? json_decode((string) $r['old_values'], true) : null,
            'new_values' => !empty($r['new_values']) ? json_decode((string) $r['new_values'], true) : null,
            'ip_address' => $r['ip_address'] ?? null,
            'user_agent' => $r['user_agent'] ?? null,
            'created_at' => $r['created_at'] ?? null,
        ], $result['items']);
        return [
            'items' => $items,
            'total' => $result['total'],
        ];
    }
    /**
     * @param array<string, mixed> $filters
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listSystemErrorLogs(array $filters): array
    {
        $result = $this->repository->paginateSystemErrorLogs($filters);
        $items = array_map(static fn (array $r): array => [
            'id' => (int) $r['id'],
            'level' => $r['level'] ?? $r['severity'] ?? 'error',
            'error_code' => $r['error_code'] ?? $r['code'] ?? 'INTERNAL_ERROR',
            'message' => $r['message'] ?? $r['error_message'] ?? '',
            'method' => $r['method'] ?? $r['http_method'] ?? null,
            'path' => $r['path'] ?? $r['endpoint'] ?? $r['request_uri'] ?? null,
            'file' => $r['file'] ?? null,
            'line' => isset($r['line']) ? (int) $r['line'] : null,
            'stack_trace' => $r['stack_trace'] ?? $r['trace'] ?? null,
            'context' => !empty($r['context']) ? json_decode((string) $r['context'], true) : null,
            'user_id' => isset($r['user_id']) && $r['user_id'] !== null ? (int) $r['user_id'] : null,
            'user_name' => $r['user_name'] ?? null,
            'ip_address' => $r['ip_address'] ?? null,
            'created_at' => $r['created_at'] ?? null,
        ], $result['items']);
        return [
            'items' => $items,
            'total' => $result['total'],
        ];
    }
    /**
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public function getSystemSettings(array $filters): array
    {
        $rows = $this->repository->listSystemSettings($filters);
        $items = [];
        $grouped = [];
        foreach ($rows as $r) {
            $key = (string) ($r['setting_key'] ?? $r['key'] ?? '');
            $rawVal = $r['setting_value'] ?? $r['value'] ?? null;
            $type = (string) ($r['value_type'] ?? $r['data_type'] ?? 'string');
            $group = (string) ($r['category'] ?? $r['setting_group'] ?? 'general');
            $parsedVal = $this->castSettingValue($rawVal, $type);
            $entry = [
                'id' => isset($r['id']) ? (int) $r['id'] : null,
                'key' => $key,
                'value' => $parsedVal,
                'raw_value' => $rawVal,
                'value_type' => $type,
                'group' => $group,
                'description' => $r['description'] ?? null,
                'is_public' => isset($r['is_public']) ? (bool) $r['is_public'] : false,
                'updated_at' => $r['updated_at'] ?? null,
            ];
            $items[] = $entry;
            $grouped[$group][$key] = $parsedVal;
        }
        return [
            'items' => $items,
            'grouped' => $grouped,
        ];
    }
    /**
     * @param list<array{key: string, value: mixed, group: ?string, description: ?string}> $settings
     * @return array<string, mixed>
     */
    public function updateSystemSettings(
        array $settings,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
    ): array {
        return Database::transaction(function () use ($settings, $userId, $ipAddress, $userAgent): array {
            foreach ($settings as $item) {
                $key = $item['key'];
                $existing = $this->repository->findSystemSettingByKey($key);
                $oldVal = $existing !== null ? ($existing['setting_value'] ?? $existing['value'] ?? null) : null;
                $serialized = is_array($item['value']) || is_bool($item['value'])
                    ? (string) json_encode($item['value'], JSON_UNESCAPED_UNICODE)
                    : (string) ($item['value'] ?? '');
                $id = $this->repository->upsertSystemSetting(
                    $key,
                    $serialized,
                    $item['group'],
                    $item['description'],
                    $userId,
                );
                $this->repository->insertAuditLog(
                    $userId,
                    null,
                    'update_system_setting',
                    'system_settings',
                    $id,
                    ['key' => $key, 'value' => $oldVal],
                    ['key' => $key, 'value' => $serialized],
                    $ipAddress,
                    $userAgent,
                );
            }
            return $this->getSystemSettings(['group' => null, 'key' => null]);
        });
    }
    private function castSettingValue(mixed $rawValue, string $type): mixed
    {
        if ($rawValue === null) {
            return null;
        }
        $str = (string) $rawValue;
        return match (strtolower($type)) {
            'int', 'integer' => (int) $str,
            'float', 'decimal', 'number' => (float) $str,
            'bool', 'boolean' => in_array(strtolower($str), ['1', 'true', 'yes'], true),
            'json', 'array', 'object' => json_decode($str, true) ?? $str,
            default => $str,
        };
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
}