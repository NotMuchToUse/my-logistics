<?php

declare(strict_types=1);

$projectRoot = dirname(__DIR__);
require $projectRoot . '/vendor/autoload.php';

use App\Modules\Customer\Repositories\PublicPortalRepository;
use App\Modules\NetworkOrg\Repositories\NetworkOrgRepository;

function assertSearchQuery(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

try {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec(
        'CREATE TABLE branches (
            id INTEGER PRIMARY KEY,
            public_id TEXT NOT NULL,
            parent_branch_id INTEGER,
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            branch_type TEXT NOT NULL,
            province_id INTEGER,
            district_id INTEGER,
            ward_id INTEGER,
            address_line TEXT,
            latitude REAL,
            longitude REAL,
            hotline_phone TEXT,
            operating_hours TEXT,
            accepts_counter_dropoff INTEGER,
            is_active INTEGER,
            created_at TEXT,
            updated_at TEXT,
            deleted_at TEXT
        )',
    );
    $pdo->exec(
        "INSERT INTO branches VALUES
            (1, '01ARZ3NDEKTSV4RRFFQ69G5FAV', NULL, 'DN-01', 'Central Station', 'post_office',
             1, 1, 1, 'Central Avenue', NULL, NULL, NULL, NULL, 1, 1, NULL, NULL, NULL),
            (2, '01ARZ3NDEKTSV4RRFFQ69G5FAW', NULL, 'HN-01', 'North Depot', 'branch',
             1, 1, 1, 'North Road', NULL, NULL, NULL, NULL, 1, 1, NULL, NULL, NULL)",
    );
    $pdo->exec(
        'CREATE TABLE warehouses (
            id INTEGER PRIMARY KEY,
            public_id TEXT NOT NULL,
            branch_id INTEGER NOT NULL,
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            warehouse_type TEXT NOT NULL,
            address_line TEXT,
            latitude REAL,
            longitude REAL,
            max_capacity_parcels INTEGER,
            is_active INTEGER,
            created_at TEXT,
            updated_at TEXT,
            deleted_at TEXT
        )',
    );
    $pdo->exec(
        "INSERT INTO warehouses VALUES
            (1, '01ARZ3NDEKTSV4RRFFQ69G5FAX', 1, 'WH-DN', 'Central Storage', 'hub_sorting',
             'Central Avenue', NULL, NULL, 5000, 1, NULL, NULL, NULL),
            (2, '01ARZ3NDEKTSV4RRFFQ69G5FAY', 2, 'WH-HN', 'North Storage', 'branch_warehouse',
             'North Road', NULL, NULL, 5000, 1, NULL, NULL, NULL)",
    );
    $pdo->exec('CREATE TABLE provinces (id INTEGER PRIMARY KEY, name TEXT)');
    $pdo->exec('CREATE TABLE districts (id INTEGER PRIMARY KEY, name TEXT)');
    $pdo->exec('CREATE TABLE wards (id INTEGER PRIMARY KEY, name TEXT)');

    $scope = ['is_hq_all' => true, 'active_branch_id' => null];
    $network = new NetworkOrgRepository($pdo);
    $branches = $network->paginateBranches(['search' => 'Central'], $scope, 1, 20);
    assertSearchQuery($branches['total'] === 1, 'Branch search did not match the branch name.');

    $warehouses = $network->paginateWarehouses(['search' => 'Central'], $scope, 1, 20);
    assertSearchQuery($warehouses['total'] === 1, 'Warehouse search did not match the warehouse name.');

    $publicBranches = (new PublicPortalRepository($pdo))->searchBranchesWithGps(['search' => 'Central']);
    assertSearchQuery(
        count($publicBranches) === 1 && $publicBranches[0]['code'] === 'DN-01',
        'Public branch search did not search names, addresses, and codes with a wildcard pattern.',
    );

    echo "Search-query checks passed: scoped branch, warehouse, and public branch search." . PHP_EOL;
} catch (Throwable $exception) {
    fwrite(STDERR, 'Search-query test failed: ' . $exception->getMessage() . PHP_EOL);
    exit(1);
}
