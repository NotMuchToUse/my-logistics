<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Services;
use App\Core\ApiException;
use App\Modules\ReportsAdmin\Repositories\ReportRepository;
final class ReportService
{
    public function __construct(private readonly ReportRepository $repository)
    {
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function getShipmentsSummary(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($filters['branch_id'] !== null && $allowedBranchIds !== null && !in_array((int) $filters['branch_id'], $allowedBranchIds, true)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Bạn không có quyền xem báo cáo của chi nhánh này.');
        }
        $report = $this->repository->getShipmentsSummary($filters, $allowedBranchIds);
        return [
            'period' => [
                'from' => $filters['from'],
                'to' => $filters['to'],
            ],
            ...$report,
        ];
    }
    /**
     * @param array<string, mixed> $filters
     * @param array<string, mixed> $scopeContext
     * @return array<string, mixed>
     */
    public function getCodDebtReport(array $filters, array $scopeContext): array
    {
        $allowedBranchIds = $this->resolveAllowedBranchIds($scopeContext);
        if ($filters['branch_id'] !== null && $allowedBranchIds !== null && !in_array((int) $filters['branch_id'], $allowedBranchIds, true)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Bạn không có quyền xem công nợ COD của chi nhánh này.');
        }
        return $this->repository->getCodDebtReport($filters, $allowedBranchIds);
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