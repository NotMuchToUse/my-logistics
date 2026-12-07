<?php

declare(strict_types=1);

namespace App\Middleware;

use App\Core\ApiException;
use App\Core\Request;
use App\Core\Response;
use InvalidArgumentException;

final class RoleMiddleware implements MiddlewareInterface
{
    /**
     * @var list<string>
     */
    private readonly array $allowedRoles;

    /**
     * @param list<string> $allowedRoles
     */
    public function __construct(array $allowedRoles)
    {
        $this->allowedRoles = array_values(array_unique(array_filter(
            array_map(
                static fn (mixed $role): string => is_string($role) ? trim($role) : '',
                $allowedRoles,
            ),
            static fn (string $role): bool => $role !== '',
        )));

        if ($this->allowedRoles === []) {
            throw new InvalidArgumentException('Role middleware requires at least one role code.');
        }
    }

    public function process(Request $request, callable $next): Response
    {
        $auth = $request->attribute('auth');
        $roles = is_array($auth) ? ($auth['roles'] ?? null) : null;
        if (!is_array($roles) || array_intersect($this->allowedRoles, $roles) === []) {
            throw new ApiException(
                '403_FORBIDDEN',
                'Tài khoản không có vai trò phù hợp để truy cập tài nguyên này.',
                ['required_roles' => $this->allowedRoles],
                403,
            );
        }

        return $next($request);
    }
}
