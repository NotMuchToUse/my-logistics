<?php
declare(strict_types=1);
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use App\Middleware\AuthMiddleware;
use App\Middleware\BranchScopeMiddleware;
use App\Middleware\IdempotencyMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Modules\ReportsAdmin\Controllers\MonitoringController;
use App\Modules\ReportsAdmin\Controllers\ReportController;
use App\Modules\ReportsAdmin\Repositories\MonitoringRepository;
use App\Modules\ReportsAdmin\Repositories\ReportRepository;
use App\Modules\ReportsAdmin\Services\ApiDocsCatalog;
use App\Modules\ReportsAdmin\Services\MonitoringService;
use App\Modules\ReportsAdmin\Services\ReportService;
use App\Modules\ReportsAdmin\Validators\MonitoringValidator;
use App\Modules\ReportsAdmin\Validators\ReportValidator;
return static function (Router $router): void {
    $router->get('/api/v1/health', static function (Request $request): Response {
        return Response::success([
            'status' => 'ok',
            'timezone' => '+07:00',
        ]);
    });
    $router->get('/api/v1/docs/spec', static function (Request $request) use ($router): Response {
        $catalog = new ApiDocsCatalog();
        return Response::success($catalog->build($router), 'Lấy tài liệu đặc tả API thành công.');
    });
    $pdo = Database::getConnection();
    $auth = new AuthMiddleware($pdo);
    $branchScope = new BranchScopeMiddleware($pdo);
    $idempotency = new IdempotencyMiddleware($pdo);
    $reportController = new ReportController(
        new ReportService(new ReportRepository($pdo)),
        new ReportValidator(),
    );
    $monitoringController = new MonitoringController(
        new MonitoringService(new MonitoringRepository($pdo)),
        new MonitoringValidator(),
    );
    // 1. Báo cáo tổng hợp vận đơn & công nợ COD (áp dụng BranchScope)
    $router->get('/api/v1/reports/shipments-summary', [$reportController, 'shipmentsSummary'], [
        $auth,
        new PermissionMiddleware($pdo, 'reports.read'),
        $branchScope,
    ]);
    $router->get('/api/v1/reports/cod-debt', [$reportController, 'codDebt'], [
        $auth,
        new PermissionMiddleware($pdo, 'reports.read'),
        $branchScope,
    ]);
    // 2. Giám sát GPS tài xế, Audit Logs, System Error Logs & System Settings
    $readMonitoringScoped = [$auth, new PermissionMiddleware($pdo, 'monitoring.read'), $branchScope];
    $readMonitoringSystem = [$auth, new PermissionMiddleware($pdo, 'monitoring.read')];
    $router->get('/api/v1/monitoring/driver-gps-logs', [$monitoringController, 'driverGpsLogs'], $readMonitoringScoped);
    $router->get('/api/v1/admin/driver-gps-logs', [$monitoringController, 'driverGpsLogs'], $readMonitoringScoped);
    $router->get('/api/v1/monitoring/audit-logs', [$monitoringController, 'auditLogs'], $readMonitoringScoped);
    $router->get('/api/v1/admin/audit-logs', [$monitoringController, 'auditLogs'], $readMonitoringScoped);
    $router->get('/api/v1/monitoring/system-error-logs', [$monitoringController, 'systemErrorLogs'], $readMonitoringSystem);
    $router->get('/api/v1/admin/system-error-logs', [$monitoringController, 'systemErrorLogs'], $readMonitoringSystem);
    $router->get('/api/v1/system/settings', [$monitoringController, 'systemSettings'], [
        $auth,
        new PermissionMiddleware($pdo, 'system.settings.read'),
    ]);
    $router->get('/api/v1/admin/system-settings', [$monitoringController, 'systemSettings'], [
        $auth,
        new PermissionMiddleware($pdo, 'system.settings.read'),
    ]);
    $router->put('/api/v1/system/settings', [$monitoringController, 'updateSystemSettings'], [
        $auth,
        new PermissionMiddleware($pdo, 'system.settings.update'),
        $idempotency,
    ]);
    $router->patch('/api/v1/system/settings', [$monitoringController, 'updateSystemSettings'], [
        $auth,
        new PermissionMiddleware($pdo, 'system.settings.update'),
        $idempotency,
    ]);
    $router->put('/api/v1/admin/system-settings', [$monitoringController, 'updateSystemSettings'], [
        $auth,
        new PermissionMiddleware($pdo, 'system.settings.update'),
        $idempotency,
    ]);
};