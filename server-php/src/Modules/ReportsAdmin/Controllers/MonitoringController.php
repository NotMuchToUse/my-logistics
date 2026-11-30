<?php
declare(strict_types=1);
namespace App\Modules\ReportsAdmin\Controllers;
use App\Core\Request;
use App\Core\Response;
use App\Modules\ReportsAdmin\Services\MonitoringService;
use App\Modules\ReportsAdmin\Validators\MonitoringValidator;
final class MonitoringController
{
    public function __construct(
        private readonly MonitoringService $service,
        private readonly MonitoringValidator $validator,
    ) {
    }
    public function driverGpsLogs(Request $request): Response
    {
        $filters = $this->validator->validateDriverGpsQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $result = $this->service->listDriverGpsLogs($filters, $scopeContext);
        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy nhật ký tọa độ GPS tài xế thành công.',
        );
    }
    public function auditLogs(Request $request): Response
    {
        $filters = $this->validator->validateAuditLogsQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $result = $this->service->listAuditLogs($filters, $scopeContext);
        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy nhật ký thao tác hệ thống (audit logs) thành công.',
        );
    }
    public function systemErrorLogs(Request $request): Response
    {
        $filters = $this->validator->validateSystemErrorLogsQuery($request->queryParameters());
        $result = $this->service->listSystemErrorLogs($filters);
        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy nhật ký lỗi hệ thống thành công.',
        );
    }
    public function systemSettings(Request $request): Response
    {
        $filters = $this->validator->validateSystemSettingsQuery($request->queryParameters());
        $data = $this->service->getSystemSettings($filters);
        return Response::success($data, 'Lấy cấu hình hệ thống thành công.');
    }
    public function updateSystemSettings(Request $request): Response
    {
        $payload = $this->validator->validateUpdateSystemSettings($request->jsonBody());
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);
        $data = $this->service->updateSystemSettings(
            $payload['settings'],
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );
        return Response::success($data, 'Cập nhật cấu hình hệ thống thành công.');
    }
}