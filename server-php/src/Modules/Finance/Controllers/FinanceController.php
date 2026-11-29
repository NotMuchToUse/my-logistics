<?php

declare(strict_types=1);

namespace App\Modules\Finance\Controllers;

use App\Core\Request;
use App\Core\Response;
use App\Modules\Finance\Services\FinanceService;
use App\Modules\Finance\Validators\FinanceValidator;

final class FinanceController
{
    public function __construct(
        private readonly FinanceService $service,
        private readonly FinanceValidator $validator,
    ) {
    }

    public function indexCashCollections(Request $request): Response
    {
        $filters = $this->validator->validateCashCollectionListQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $result = $this->service->listCashCollections($filters, $scopeContext);

        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy danh sách bảng kê thu tiền COD thành công.',
        );
    }

    public function driverHoldings(Request $request): Response
    {
        $query = $this->validator->validateDriverHoldingsQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $data = $this->service->getDriverHoldings($query, $scopeContext);

        return Response::success($data, 'Lấy danh sách giao dịch COD tài xế đang giữ thành công.');
    }

    public function storeCashCollection(Request $request): Response
    {
        $payload = $this->validator->validateCreateCashCollection($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $created = $this->service->createCashCollection(
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($created, 'Tạo bảng kê thu tiền COD thành công.', 201);
    }

    public function showCashCollection(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $scopeContext = (array) $request->attribute('scope_context', []);

        $detail = $this->service->showCashCollection($publicId, $scopeContext);

        return Response::success($detail, 'Lấy chi tiết bảng kê thu tiền COD thành công.');
    }

    public function addCashCollectionItems(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateModifyCollectionItems($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $updated = $this->service->addItemsToCashCollection(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($updated, 'Thêm giao dịch COD vào bảng kê thành công.');
    }

    public function removeCashCollectionItem(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $codId = (int) ($params['cod_id'] ?? 0);
        $payload = $this->validator->validateVersionPayload($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $updated = $this->service->removeItemFromCashCollection(
            $publicId,
            $codId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($updated, 'Gỡ giao dịch COD khỏi bảng kê thành công.');
    }

    public function lockCashCollection(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateLockCashCollection($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $locked = $this->service->lockCashCollection(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($locked, 'Khóa bảng kê thu tiền COD thành công.');
    }

    public function cancelCashCollection(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateCancelCashCollection($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $cancelled = $this->service->cancelCashCollection(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($cancelled, 'Hủy bảng kê thu tiền COD thành công.');
    }

    public function indexRemittances(Request $request): Response
    {
        $filters = $this->validator->validateRemittanceListQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $result = $this->service->listRemittances($filters, $scopeContext);

        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy danh sách phiếu nộp tiền về Trung tâm thành công.',
        );
    }

    public function storeRemittance(Request $request): Response
    {
        $payload = $this->validator->validateCreateRemittance($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $created = $this->service->createRemittance(
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($created, 'Tạo phiếu nộp tiền về Trung tâm thành công.', 201);
    }

    public function showRemittance(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $scopeContext = (array) $request->attribute('scope_context', []);

        $detail = $this->service->showRemittance($publicId, $scopeContext);

        return Response::success($detail, 'Lấy chi tiết phiếu nộp tiền thành công.');
    }

    public function submitRemittance(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateSubmitRemittance($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $submitted = $this->service->submitRemittance(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($submitted, 'Gửi phiếu nộp tiền lên Trung tâm thành công.');
    }

    public function verifyRemittance(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateVerifyRemittance($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $verified = $this->service->verifyRemittance(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($verified, 'Kế toán Trung tâm xác nhận thu tiền thành công.');
    }

    public function rejectRemittance(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateRejectRemittance($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $rejected = $this->service->rejectRemittance(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($rejected, 'Từ chối phiếu nộp tiền thành công.');
    }

    public function indexCustomerInvoices(Request $request): Response
    {
        $filters = $this->validator->validateCustomerInvoiceListQuery($request->queryParameters());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $result = $this->service->listCustomerInvoices($filters, $scopeContext);

        return Response::paginated(
            $result['items'],
            $filters['page'],
            $filters['per_page'],
            $result['total'],
            'Lấy danh sách kỳ đối soát khách hàng NGTTS thành công.',
        );
    }

    public function storeCustomerInvoice(Request $request): Response
    {
        $payload = $this->validator->validateCreateCustomerInvoice($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $created = $this->service->createCustomerInvoice(
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($created, 'Tạo bảng kê đối soát khách hàng thành công.', 201);
    }

    public function showCustomerInvoice(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $scopeContext = (array) $request->attribute('scope_context', []);

        $detail = $this->service->showCustomerInvoice($publicId, $scopeContext);

        return Response::success($detail, 'Lấy chi tiết kỳ đối soát khách hàng thành công.');
    }

    public function settleCustomerInvoice(Request $request): Response
    {
        $params = (array) $request->attribute('route_params', []);
        $publicId = (string) ($params['public_id'] ?? '');
        $payload = $this->validator->validateSettleCustomerInvoice($request->jsonBody());
        $scopeContext = (array) $request->attribute('scope_context', []);
        $auth = (array) $request->attribute('auth', []);
        $userId = (int) ($auth['user_id'] ?? 0);

        $settled = $this->service->settleCustomerInvoice(
            $publicId,
            $payload,
            $scopeContext,
            $userId,
            $request->ipAddress(),
            $request->userAgent(),
        );

        return Response::success($settled, 'Tất toán kỳ đối soát khách hàng thành công.');
    }
}