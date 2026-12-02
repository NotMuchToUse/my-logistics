<?php

declare(strict_types=1);

use App\Core\Database;
use App\Core\Router;
use App\Middleware\AuthMiddleware;
use App\Middleware\IdempotencyMiddleware;
use App\Middleware\RoleMiddleware;
use App\Modules\Customer\Controllers\CustomerPortalController;
use App\Modules\Customer\Controllers\PublicPortalController;
use App\Modules\Customer\Repositories\CustomerPortalRepository;
use App\Modules\Customer\Repositories\PublicPortalRepository;

return static function (Router $router): void {
    $pdo = Database::getConnection();
    $publicController = new PublicPortalController(new PublicPortalRepository($pdo));
    $customerController = new CustomerPortalController(new CustomerPortalRepository($pdo));
    $auth = new AuthMiddleware($pdo);
    $customerRole = new RoleMiddleware(['customer_individual', 'customer_corporate']);
    $idempotency = new IdempotencyMiddleware($pdo);

    // Public APIs (không cần Bearer token)
    $router->get('/api/v1/public/tracking/{tracking_code}', [$publicController, 'tracking']);
    $router->get('/api/v1/public/branches', [$publicController, 'branches']);
    $router->post('/api/v1/public/calculate-rate', [$publicController, 'calculateRate']);

    // Customer Portal APIs (Bearer token khách hàng)
    $router->get('/api/v1/customer/addresses', [$customerController, 'listAddresses'], [$auth, $customerRole]);
    $router->post('/api/v1/customer/addresses', [$customerController, 'createAddress'], [$auth, $customerRole, $idempotency]);
    $router->put('/api/v1/customer/addresses/{public_id}', [$customerController, 'updateAddress'], [$auth, $customerRole]);
    $router->patch('/api/v1/customer/addresses/{public_id}', [$customerController, 'updateAddress'], [$auth, $customerRole]);
    $router->delete('/api/v1/customer/addresses/{public_id}', [$customerController, 'deleteAddress'], [$auth, $customerRole]);

    $router->get('/api/v1/customer/pickup-requests', [$customerController, 'indexPickupRequests'], [$auth, $customerRole]);
    $router->post('/api/v1/customer/pickup-requests', [$customerController, 'createPickupRequest'], [$auth, $customerRole, $idempotency]);
    $router->get('/api/v1/customer/pickup-requests/{public_id}', [$customerController, 'showPickupRequest'], [$auth, $customerRole]);
    $router->post('/api/v1/customer/pickup-requests/{public_id}/cancel', [$customerController, 'cancelPickupRequest'], [$auth, $customerRole]);
};