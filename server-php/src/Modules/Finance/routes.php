<?php

declare(strict_types=1);

use App\Core\Database;
use App\Core\Router;
use App\Middleware\AuthMiddleware;
use App\Middleware\BranchScopeMiddleware;
use App\Middleware\IdempotencyMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Modules\Finance\Controllers\FinanceController;
use App\Modules\Finance\Repositories\FinanceRepository;
use App\Modules\Finance\Services\FinanceService;
use App\Modules\Finance\Validators\FinanceValidator;

return static function (Router $router): void {
    $pdo = Database::getConnection();
    $controller = new FinanceController(
        new FinanceService(new FinanceRepository($pdo)),
        new FinanceValidator(),
    );

    $auth = new AuthMiddleware($pdo);
    $branchScope = new BranchScopeMiddleware($pdo);
    $idempotency = new IdempotencyMiddleware($pdo);

    // 1. Thu tiền tài xế tại chi nhánh / bưu cục (cash_collections & cod_transactions)
    $router->get('/api/v1/finance/cash-collections', [$controller, 'indexCashCollections'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->get('/api/v1/finance/cash-collections/driver-holdings', [$controller, 'driverHoldings'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->post('/api/v1/finance/cash-collections', [$controller, 'storeCashCollection'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.collect'),
        $branchScope,
        $idempotency,
    ]);
    $router->get('/api/v1/finance/cash-collections/{public_id}', [$controller, 'showCashCollection'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->post('/api/v1/finance/cash-collections/{public_id}/items', [$controller, 'addCashCollectionItems'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.collect'),
        $branchScope,
        $idempotency,
    ]);
    if (method_exists($router, 'delete')) {
        $router->delete('/api/v1/finance/cash-collections/{public_id}/items/{cod_id}', [$controller, 'removeCashCollectionItem'], [
            $auth,
            new PermissionMiddleware($pdo, 'finance.collect'),
            $branchScope,
            $idempotency,
        ]);
    }
    $router->post('/api/v1/finance/cash-collections/{public_id}/items/{cod_id}/remove', [$controller, 'removeCashCollectionItem'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.collect'),
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/finance/cash-collections/{public_id}/lock', [$controller, 'lockCashCollection'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.collect'),
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/finance/cash-collections/{public_id}/cancel', [$controller, 'cancelCashCollection'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.collect'),
        $branchScope,
        $idempotency,
    ]);

    // 2. Nộp tiền về Trung tâm & Kế toán HQ xác nhận (cash_remittances)
    $router->post('/api/v1/finance/remittance-receipts', [$controller, 'uploadRemittanceReceipt'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.remit'),
        $branchScope,
        $idempotency,
    ]);
    $router->get('/api/v1/finance/remittance-receipts/{file_name}', [$controller, 'showRemittanceReceipt'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->get('/api/v1/finance/remittances', [$controller, 'indexRemittances'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->post('/api/v1/finance/remittances', [$controller, 'storeRemittance'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.remit'),
        $branchScope,
        $idempotency,
    ]);
    $router->get('/api/v1/finance/remittances/{public_id}', [$controller, 'showRemittance'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->post('/api/v1/finance/remittances/{public_id}/submit', [$controller, 'submitRemittance'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.remit'),
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/finance/remittances/{public_id}/verify', [$controller, 'verifyRemittance'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.verify'),
        $branchScope,
        $idempotency,
    ]);
    $router->post('/api/v1/finance/remittances/{public_id}/reject', [$controller, 'rejectRemittance'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.verify'),
        $branchScope,
        $idempotency,
    ]);

    // 3. Đối soát & Tất toán khách hàng trả sau NGTTS (customer_invoices)
    $router->get('/api/v1/finance/customer-invoices', [$controller, 'indexCustomerInvoices'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->post('/api/v1/finance/customer-invoices', [$controller, 'storeCustomerInvoice'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.verify'),
        $branchScope,
        $idempotency,
    ]);
    $router->get('/api/v1/finance/customer-invoices/{public_id}', [$controller, 'showCustomerInvoice'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.read'),
        $branchScope,
    ]);
    $router->post('/api/v1/finance/customer-invoices/{public_id}/settle', [$controller, 'settleCustomerInvoice'], [
        $auth,
        new PermissionMiddleware($pdo, 'finance.verify'),
        $branchScope,
        $idempotency,
    ]);
};