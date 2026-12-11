<?php

declare(strict_types=1);

use App\Core\Database;
use App\Core\Router;
use App\Middleware\AuthMiddleware;
use App\Middleware\BranchScopeMiddleware;
use App\Middleware\IdempotencyMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Middleware\RoleMiddleware;
use App\Modules\Driver\Controllers\DriverController;
use App\Modules\Driver\Repositories\DriverOpsRepository;
use App\Modules\Driver\Repositories\DriverPickupRepository;
use App\Modules\Shipment\Repositories\PricingLookupRepository;
use App\Modules\Shipment\Repositories\ShipmentRepository;
use App\Modules\Shipment\Repositories\TrackingRangeRepository;
use App\Modules\Shipment\Services\ShipmentPricingService;

return static function (Router $router): void {
    $pdo = Database::getConnection();
    $controller = new DriverController(
        new DriverPickupRepository(
            $pdo,
            new ShipmentRepository($pdo),
            new TrackingRangeRepository($pdo),
            new ShipmentPricingService(new PricingLookupRepository($pdo)),
        ),
        new DriverOpsRepository($pdo),
    );

    $auth = new AuthMiddleware($pdo);
    $branchScope = new BranchScopeMiddleware($pdo);
    $idempotency = new IdempotencyMiddleware($pdo);
    $driverRole = new RoleMiddleware(['pickup_delivery_driver', 'linehaul_driver']);
    $pickupRead = new PermissionMiddleware($pdo, 'pickup.read_assigned');
    $pickupUpdate = new PermissionMiddleware($pdo, 'pickup.update_assigned');

    // KHA-59: Đồng bộ trạng thái ca làm việc
    $router->post('/api/v1/driver/shifts/status', [$controller, 'updateShiftStatus'], [
        $auth,
        $driverRole,
        $branchScope,
    ]);

    // KHA-60: Tài xế Lấy hàng (First-mile)
    $router->get('/api/v1/driver/pickups', [$controller, 'listPickups'], [
        $auth,
        $pickupRead,
        $branchScope,
    ]);
    $router->get('/api/v1/driver/pickups/{public_id}', [$controller, 'showPickup'], [
        $auth,
        $pickupRead,
        $branchScope,
    ]);
    $router->post('/api/v1/driver/pickups/{public_id}/accept', [$controller, 'acceptPickup'], [
        $auth,
        $pickupUpdate,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/pickups/{public_id}/reject', [$controller, 'rejectPickup'], [
        $auth,
        $pickupUpdate,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/pickups/{public_id}/white-receipt', [$controller, 'uploadWhiteReceipt'], [
        $auth,
        $pickupUpdate,
        $branchScope,
        $idempotency,
    ]);
    $router->get('/api/v1/driver/quick-create/bootstrap', [$controller, 'quickCreateBootstrap'], [
        $auth,
        $pickupRead,
        $branchScope,
    ]);
    $router->post('/api/v1/driver/pickups/{public_id}/quick-shipment', [$controller, 'createQuickShipment'], [
        $auth,
        $pickupUpdate,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/pickups/{public_id}/complete', [$controller, 'completePickup'], [
        $auth,
        $pickupUpdate,
        $branchScope,
        $idempotency,
    ]);

    // KHA-61: Tài xế Giao hàng (Last-mile)
    $router->get('/api/v1/driver/deliveries', [$controller, 'listDeliveries'], [
        $auth,
        $driverRole,
        $branchScope,
    ]);
    $router->post('/api/v1/driver/deliveries/handoffs/{public_id}/ack', [$controller, 'acknowledgeDeliveryHandoff'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/deliveries/pink-receipt', [$controller, 'uploadPinkReceipt'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/deliveries/{public_id}/complete', [$controller, 'completeDelivery'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/deliveries/{public_id}/fail', [$controller, 'failDelivery'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);

    // KHA-62: Tài xế Trung chuyển (Line-haul)
    $router->get('/api/v1/driver/linehaul', [$controller, 'listLinehaulTrips'], [
        $auth,
        $driverRole,
        $branchScope,
    ]);
    $router->post('/api/v1/driver/linehaul/{public_id}/depart', [$controller, 'departLinehaul'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/linehaul/{public_id}/arrive', [$controller, 'arriveLinehaul'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/linehaul/incident-evidence', [$controller, 'uploadIncidentEvidence'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/driver/linehaul/incidents', [$controller, 'reportLinehaulIncident'], [
        $auth,
        $driverRole,
        $branchScope,
        $idempotency,
    ]);

    // KHA-63: Ghi nhận tọa độ GPS theo lô
    $router->post('/api/v1/driver/gps/batch', [$controller, 'recordGpsBatch'], [
        $auth,
        $driverRole,
        $branchScope,
    ]);
};