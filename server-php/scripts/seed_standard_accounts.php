<?php

declare(strict_types=1);

use App\Core\Crypto;
use App\Core\Database;
use App\Core\UlidGenerator;
use Dotenv\Dotenv;

$projectRoot = dirname(__DIR__);
require $projectRoot . '/vendor/autoload.php';
Dotenv::createImmutable($projectRoot)->safeLoad();

const STANDARD_PASSWORD = 'Vietstar@2026';

try {
    $databaseName = trim((string) ($_ENV['DB_DATABASE'] ?? ''));
    $isTestDatabase = preg_match('/(^|[_-])test([_-]|$)/i', $databaseName) === 1;
    if (
        ($_ENV['APP_ENV'] ?? '') !== 'testing'
        || !$isTestDatabase
        || ($_ENV['ALLOW_TEST_ACCOUNT_SEED'] ?? '') !== '1'
    ) {
        throw new RuntimeException(
            'Refusing to reset accounts: set APP_ENV=testing, use a test-named DB_DATABASE, '
            . 'and explicitly set ALLOW_TEST_ACCOUNT_SEED=1.',
        );
    }

    $pdo = Database::getConnection();
    $pdo->exec(file_get_contents($projectRoot . '/database/seeds/001_seed_auth_roles.sql'));

    $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
    foreach ([
        'user_consents',
        'personal_access_tokens',
        'password_reset_tokens',
        'idempotency_keys',
        'login_attempts',
        'user_branch_scopes',
        'user_has_roles',
        'customers',
        'users',
    ] as $table) {
        $pdo->exec("DELETE FROM `{$table}`");
    }

    $permissionIds = $pdo->query('SELECT id FROM permissions')->fetchAll(PDO::FETCH_COLUMN);
    $superRoleId = (int) $pdo->query("SELECT id FROM roles WHERE code = 'super_admin'")->fetchColumn();
    $pdo->prepare('DELETE FROM role_has_permissions WHERE role_id = :role_id')
        ->execute([':role_id' => $superRoleId]);
    $grantPermission = $pdo->prepare(
        'INSERT IGNORE INTO role_has_permissions (role_id, permission_id) VALUES (:role_id, :permission_id)',
    );
    foreach ($permissionIds as $permissionId) {
        $grantPermission->execute([
            ':role_id' => $superRoleId,
            ':permission_id' => (int) $permissionId,
        ]);
    }
    $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');

    $postOfficeId = (int) $pdo->query(
        "SELECT id FROM branches WHERE code = 'TEST-PO-DN' LIMIT 1",
    )->fetchColumn();
    if ($postOfficeId === 0) {
        $insertPostOffice = $pdo->prepare(
            'INSERT INTO branches
                (public_id, parent_branch_id, code, name, branch_type, province_id, district_id, ward_id,
                 address_line, is_active)
             VALUES
                (:public_id, :parent_branch_id, :code, :name, :branch_type, :province_id, :district_id,
                 :ward_id, :address_line, 1)',
        );
        $insertPostOffice->execute([
            ':public_id' => UlidGenerator::generate(),
            ':parent_branch_id' => 4,
            ':code' => 'TEST-PO-DN',
            ':name' => 'Bưu cục Sơn Trà kiểm thử',
            ':branch_type' => 'post_office',
            ':province_id' => 2,
            ':district_id' => 201,
            ':ward_id' => 2001,
            ':address_line' => 'Số 1 đường kiểm thử',
        ]);
        $postOfficeId = (int) $pdo->lastInsertId();
    }

    $accounts = [
        ['super_admin', 'SUPER_ADMIN', 'super.admin@vietstar.vn', 'SPV', 'hq_all', null, null, 'staff'],
        ['receptionist', 'Nhân viên tiếp nhận', 'receptionist@vietstar.vn', 'RCP', 'post_office', $postOfficeId, null, 'staff'],
        ['coordinator', 'Điều phối viên', 'coordinator@vietstar.vn', 'CDN', 'region_center', 2, null, 'staff'],
        ['warehouse_staff', 'Nhân viên kho', 'warehouse.staff@vietstar.vn', 'WHS', 'warehouse', 3, 1, 'staff'],
        ['branch_accountant', 'Kế toán chi nhánh', 'branch.accountant@vietstar.vn', 'BAC', 'branch', 4, null, 'staff'],
        ['hq_accountant', 'Kế toán trung tâm', 'hq.accountant@vietstar.vn', 'HAC', 'hq_all', null, null, 'staff'],
        ['branch_manager', 'Quản lý chi nhánh', 'branch.manager@vietstar.vn', 'BMN', 'branch', 4, null, 'staff'],
        ['board_director', 'Ban giám đốc', 'board.director@vietstar.vn', 'BDR', 'hq_all', null, null, 'staff'],
        ['system_admin', 'Quản trị hệ thống', 'system.admin@vietstar.vn', 'SAD', 'hq_all', null, null, 'staff'],
        ['system_dev', 'Phát triển hệ thống', 'system.dev@vietstar.vn', 'DEV', 'hq_all', null, null, 'staff'],
        ['pickup_delivery_driver', 'Tài xế lấy giao', 'pickup.driver@vietstar.vn', 'PDR', 'post_office', $postOfficeId, null, 'staff'],
        ['linehaul_driver', 'Tài xế trung chuyển', 'linehaul.driver@vietstar.vn', 'LDR', 'warehouse', 1, 2, 'staff'],
        ['customer_individual', 'Khách hàng cá nhân', 'customer.individual@vietstar.vn', 'CUSI', null, null, null, 'customer'],
        ['customer_corporate', 'Khách hàng doanh nghiệp', 'customer.corporate@vietstar.vn', 'CUSC', null, null, null, 'customer'],
    ];

    $passwordHash = password_hash(STANDARD_PASSWORD, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT);
    $insertUser = $pdo->prepare(
        'INSERT INTO users
            (public_id, employee_code, full_name, email, phone_encrypted, phone_hash, phone_masked,
             password_hash, user_type, must_change_password, is_active)
         VALUES
            (:public_id, :employee_code, :full_name, :email, :phone_encrypted, :phone_hash, :phone_masked,
             :password_hash, :user_type, 0, 1)',
    );
    $insertRole = $pdo->prepare(
        'INSERT INTO user_has_roles (user_id, role_id) VALUES (:user_id, :role_id)',
    );
    $insertScope = $pdo->prepare(
        'INSERT INTO user_branch_scopes
            (user_id, scope_type, branch_id, warehouse_id, is_primary)
         VALUES
            (:user_id, :scope_type, :branch_id, :warehouse_id, 1)',
    );

    echo "ROLE CODE|TEN HIEN THI|EMAIL / MA NV|MAT KHAU|PHAM VI CHI NHANH/KHO" . PHP_EOL;

    foreach ($accounts as $index => $account) {
        [$roleCode, $displayName, $email, $employeeCode, $scopeType, $branchId, $warehouseId, $userType] = $account;
        $phone = '090' . str_pad((string) (100000 + $index), 6, '0', STR_PAD_LEFT);
        $phoneEncrypted = Crypto::encrypt($phone);
        $phoneHash = Crypto::hashPhone($phone);
        $phoneMasked = Crypto::maskPhone($phone);

        $insertUser->execute([
            ':public_id' => UlidGenerator::generate(),
            ':employee_code' => $employeeCode,
            ':full_name' => $displayName,
            ':email' => $email,
            ':phone_encrypted' => $phoneEncrypted,
            ':phone_hash' => $phoneHash,
            ':phone_masked' => $phoneMasked,
            ':password_hash' => $passwordHash,
            ':user_type' => $userType,
        ]);
        $userId = (int) $pdo->lastInsertId();

        $roleId = (int) $pdo->query("SELECT id FROM roles WHERE code = " . $pdo->quote($roleCode))->fetchColumn();
        $insertRole->execute([':user_id' => $userId, ':role_id' => $roleId]);

        if ($scopeType !== null) {
            $insertScope->execute([
                ':user_id' => $userId,
                ':scope_type' => $scopeType,
                ':branch_id' => $branchId,
                ':warehouse_id' => $warehouseId,
            ]);
        }

        if ($userType === 'customer') {
            $customerType = $roleCode === 'customer_corporate' ? 'corporate_postpaid' : 'individual';
            $createCustomer = $pdo->prepare(
                'INSERT INTO customers
                    (public_id, user_id, customer_code, customer_type, company_name, full_name,
                     phone_encrypted, phone_hash, phone_masked, email, is_active)
                 VALUES
                    (:public_id, :user_id, :customer_code, :customer_type, :company_name, :full_name,
                     :phone_encrypted, :phone_hash, :phone_masked, :email, 1)',
            );
            $createCustomer->execute([
                ':public_id' => UlidGenerator::generate(),
                ':user_id' => $userId,
                ':customer_code' => $roleCode === 'customer_corporate' ? 'CORP-001' : 'IND-001',
                ':customer_type' => $customerType,
                ':company_name' => $roleCode === 'customer_corporate' ? 'Vietstar Customer Test' : null,
                ':full_name' => $displayName,
                ':phone_encrypted' => $phoneEncrypted,
                ':phone_hash' => $phoneHash,
                ':phone_masked' => $phoneMasked,
                ':email' => $email,
            ]);

            $pdo->prepare(
                "INSERT INTO user_consents
                    (user_id, consent_type, policy_version, is_granted, ip_address)
                 VALUES
                    (:user_id, 'personal_data_processing', '2026-12-01', 1, '127.0.0.1')",
            )->execute([':user_id' => $userId]);
        }

        $scopeText = $scopeType === 'hq_all'
            ? 'Toàn quốc'
            : ($warehouseId !== null
                ? 'Kho #' . $warehouseId
                : ($branchId !== null ? 'Chi nhánh #' . $branchId : 'Không có scope'));
        echo implode('|', [$roleCode, $displayName, $employeeCode . ' / ' . $email, STANDARD_PASSWORD, $scopeText]) . PHP_EOL;
    }

    echo PHP_EOL . 'Seed hoàn tất. Mật khẩu dùng chung cho toàn bộ tài khoản test.' . PHP_EOL;
} catch (Throwable $exception) {
    fwrite(STDERR, 'Seed standard accounts failed: ' . $exception->getMessage() . PHP_EOL);
    exit(1);
}
