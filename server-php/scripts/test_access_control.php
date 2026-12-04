<?php

declare(strict_types=1);

$projectRoot = dirname(__DIR__);
require $projectRoot . '/vendor/autoload.php';

use App\Core\ApiException;
use App\Core\Request;
use App\Core\Response;
use App\Middleware\PermissionMiddleware;
use App\Middleware\RoleMiddleware;

function assertAccessControl(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function accessControlRequest(array $roles, array $permissions): Request
{
    $request = new Request(
        'GET',
        '/api/v1/test',
        [],
        '',
        [],
        ['Accept' => 'application/json'],
        null,
        'AccessControlTest/1.0',
    );
    $request->setAttribute('auth', [
        'user_id' => 1,
        'roles' => $roles,
        'permissions' => $permissions,
    ]);

    return $request;
}

try {
    $pdo = new PDO('sqlite::memory:');
    $permission = new PermissionMiddleware($pdo, 'pricing.manage');
    $handler = static fn (Request $request): Response => Response::success(['ok' => true]);

    $authorized = $permission->process(
        accessControlRequest(['pricing_manager'], ['pricing.manage']),
        $handler,
    );
    assertAccessControl($authorized->statusCode() === 200, 'A permitted pricing role was rejected.');

    try {
        $permission->process(accessControlRequest(['system_dev'], ['system.read']), $handler);
        throw new RuntimeException('system_dev bypassed an ungranted permission.');
    } catch (ApiException $exception) {
        assertAccessControl($exception->errorCode === '403_FORBIDDEN', 'system_dev received the wrong denial.');
    }

    $superAdmin = $permission->process(accessControlRequest(['super_admin'], []), $handler);
    assertAccessControl($superAdmin->statusCode() === 200, 'super_admin did not bypass permission checks.');

    $customer = new RoleMiddleware(['customer_individual', 'customer_corporate']);
    $customer->process(accessControlRequest(['customer_individual'], []), $handler);
    try {
        $customer->process(accessControlRequest(['branch_manager'], []), $handler);
        throw new RuntimeException('A non-customer role accessed customer portal middleware.');
    } catch (ApiException $exception) {
        assertAccessControl($exception->errorCode === '403_FORBIDDEN', 'Non-customer received the wrong denial.');
    }

    echo "Access-control checks passed: permission grants, system_dev restriction, super_admin, customer-role gate." . PHP_EOL;
} catch (Throwable $exception) {
    fwrite(STDERR, 'Access-control test failed: ' . $exception->getMessage() . PHP_EOL);
    exit(1);
}
