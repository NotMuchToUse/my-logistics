<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Controllers;
use App\Core\Request;
use App\Core\Response;
use App\Modules\ReportsAdmin\Services\ReportService;
use App\Modules\ReportsAdmin\Validators\ReportValidator;
final class ReportController
{
    public function __construct(
        private readonly ReportService $service,
        private readonly ReportValidator $validator,
    ) {
    }
    public function shipmentsSummary(Request $request): Response
    {
        $filters = $this->validator->validateShipmentsSummaryQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $data = $this->service->getShipmentsSummary($filters, $scopeContext);
        return Response::success($data, 'Lấy báo cáo tổng hợp vận đơn thành công.');
    }
    public function codDebt(Request $request): Response
    {
        $filters = $this->validator->validateCodDebtQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $data = $this->service->getCodDebtReport($filters, $scopeContext);
        return Response::success($data, 'Lấy báo cáo công nợ dòng tiền COD thành công.');
    }
}