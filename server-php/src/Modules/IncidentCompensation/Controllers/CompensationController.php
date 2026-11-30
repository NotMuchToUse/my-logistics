<?php
declare(strict_types=1);
namespace App\Modules\IncidentCompensation\Controllers;
use App\Core\Request;
use App\Core\Response;
use App\Modules\IncidentCompensation\Services\CompensationService;
use App\Modules\IncidentCompensation\Validators\CompensationValidator;
final class CompensationController
{
    public function __construct(
        private readonly CompensationService $service,
        private readonly CompensationValidator $validator,
    ) {
    }
    public function index(Request $request): Response
    {
        $filters = $this->validator->validateListQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $result = $this->service->listCompensations($filters, $scopeContext);
        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy danh sách hồ sơ đền bù thành công.',
        );
    }
    public function store(Request $request): Response
    {
        $payload = $this->validator->validateCreate($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);
        $created = $this->service->createCompensation(
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );
        return Response::success($created, 'Tạo đề xuất đền bù thành công.', 201);
    }
    public function show(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $scopeContext = (array) $request->attribute('scope_context', []);
        $detail = $this->service->showCompensation($publicId, $scopeContext);
        return Response::success($detail, 'Lấy chi tiết hồ sơ đền bù thành công.');
    }
    public function approve(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateApprove($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);
        $updated = $this->service->approveCompensation(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );
        return Response::success($updated, 'Phê duyệt & phân bổ chi phí đền bù thành công.');
    }
    public function reject(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateReject($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);
        $updated = $this->service->rejectCompensation(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );
        return Response::success($updated, 'Từ chối đề xuất đền bù thành công.');
    }
    public function pay(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validatePay($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);
        $updated = $this->service->payCompensation(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );
        return Response::success($updated, 'Hạch toán chi trả đền bù thành công.');
    }
}