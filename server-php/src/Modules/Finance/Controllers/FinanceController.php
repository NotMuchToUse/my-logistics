<?php

declare(strict_types=1);

namespace App\Modules\Finance\Controllers;

use App\Core\ApiException;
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

    public function uploadRemittanceReceipt(Request $request): Response
    {
        $files = $request->uploadedFiles();
        $file = $files['receipt'] ?? $files['file'] ?? (is_array(reset($files)) ? reset($files) : null);

        if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Vui lòng chọn tệp chứng từ chuyển khoản hợp lệ.',
                ['file' => ['Tệp chứng từ tải lên không hợp lệ hoặc bị lỗi.']],
                422,
            );
        }

        $tmpPath = (string) ($file['tmp_name'] ?? '');
        $origName = (string) ($file['name'] ?? '');
        $size = (int) ($file['size'] ?? 0);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        $allowedExt = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

        if ($size <= 0 || $size > 5 * 1024 * 1024 || !in_array($ext, $allowedExt, true) || !is_file($tmpPath)) {
            throw new ApiException(
                '422_VALIDATION_ERROR',
                'Chứng từ chỉ hỗ trợ JPG, PNG, WEBP, PDF với dung lượng tối đa 5MB.',
                ['file' => ['Định dạng hoặc dung lượng tệp không hợp lệ.']],
                422,
            );
        }

        $storageDir = dirname(__DIR__, 4) . '/storage/uploads/remittance-receipts';
        if (!is_dir($storageDir)) {
            mkdir($storageDir, 0775, true);
        }

        $savedName = date('YmdHis') . '_' . bin2hex(random_bytes(8)) . '.' . $ext;
        $destPath = $storageDir . '/' . $savedName;

        if (!move_uploaded_file($tmpPath, $destPath) && !rename($tmpPath, $destPath)) {
            throw new ApiException('500_INTERNAL_ERROR', 'Không thể lưu tệp chứng từ lên máy chủ.', [], 500);
        }

        $relativeUrl = '/api/v1/finance/remittance-receipts/' . $savedName;

        return Response::success(
            [
                'file_name' => $savedName,
                'url' => $relativeUrl,
                'receipt_url' => $relativeUrl,
            ],
            'Tải lên chứng từ nộp tiền thành công.',
            201,
        );
    }

    public function showRemittanceReceipt(Request $request): Response
    {
        $fileName = basename($request->path());
        if ($fileName === '' || !preg_match('/^[A-Za-z0-9._-]+$/', $fileName)) {
            return Response::error('400_BAD_REQUEST', 'Tên tệp chứng từ không hợp lệ.', [], 400);
        }

        $filePath = dirname(__DIR__, 4) . '/storage/uploads/remittance-receipts/' . $fileName;
        if (!is_file($filePath)) {
            return Response::error('404_NOT_FOUND', 'Không tìm thấy tệp chứng từ.', [], 404);
        }

        $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'pdf' => 'application/pdf',
            default => 'application/octet-stream',
        };

        http_response_code(200);
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . (string) filesize($filePath));
        header('X-Content-Type-Options: nosniff');
        readfile($filePath);
        exit;
    }
}

