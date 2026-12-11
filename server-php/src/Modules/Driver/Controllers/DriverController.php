<?php

declare(strict_types=1);

namespace App\Modules\Driver\Controllers;

use App\Core\ApiException;
use App\Core\BaseController;
use App\Core\Request;
use App\Core\Response;
use App\Modules\Driver\Repositories\DriverOpsRepository;
use App\Modules\Driver\Repositories\DriverPickupRepository;

final class DriverController extends BaseController
{
    public function __construct(
        private readonly DriverPickupRepository $repository,
        private readonly DriverOpsRepository $opsRepository,
    ) {
    }

    public function updateShiftStatus(Request $request): Response
    {
        $body = $request->jsonBody();
        $this->repository->recordShiftEvent(
            $this->actorId($request),
            $this->scopeContext($request),
            $body,
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success(['recorded' => true], 'Ghi nhận trạng thái ca làm việc thành công.');
    }

    public function listPickups(Request $request): Response
    {
        $query = $request->queryParameters();
        $items = $this->repository->listAssignedPickups(
            $this->actorId($request),
            $this->scopeContext($request),
            isset($query['status']) ? (string) $query['status'] : null,
            isset($query['search']) ? (string) $query['search'] : null,
        );

        return Response::success($items, 'Lấy danh sách lệnh lấy hàng được giao thành công.');
    }

    public function showPickup(Request $request): Response
    {
        $detail = $this->repository->findAssignedPickupDetail(
            $this->routeParam($request, 'public_id'),
            $this->actorId($request),
            $this->scopeContext($request),
        );

        return Response::success($detail, 'Lấy chi tiết lệnh lấy hàng thành công.');
    }

    public function acceptPickup(Request $request): Response
    {
        $body = $request->jsonBody();
        $version = filter_var($body['version'] ?? null, FILTER_VALIDATE_INT);
        if ($version === false || $version < 1) {
            throw new ApiException('422_VALIDATION_ERROR', 'Trường version là bắt buộc.', ['version' => ['version không hợp lệ']], 422);
        }

        $updated = $this->repository->acceptPickup(
            $this->routeParam($request, 'public_id'),
            (int) $version,
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($updated, 'Đã nhận lệnh lấy hàng.');
    }

    public function rejectPickup(Request $request): Response
    {
        $body = $request->jsonBody();
        $reason = trim((string) ($body['reason'] ?? $body['failure_reason'] ?? ''));
        $version = filter_var($body['version'] ?? null, FILTER_VALIDATE_INT);

        $errors = [];
        if ($reason === '' || mb_strlen($reason) < 5) {
            $errors['reason'] = ['Vui lòng nhập lý do tối thiểu 5 ký tự.'];
        }
        if ($version === false || $version < 1) {
            $errors['version'] = ['Trường version là bắt buộc.'];
        }
        if ($errors !== []) {
            throw new ApiException('422_VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', $errors, 422);
        }

        $updated = $this->repository->rejectOrFailPickup(
            $this->routeParam($request, 'public_id'),
            $reason,
            (int) $version,
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($updated, 'Cập nhật trạng thái lệnh lấy hàng thành công.');
    }

    public function uploadWhiteReceipt(Request $request): Response
    {
        return $this->handlePhotoUpload($request, 'receipt_photo', 'uploads/white-receipts', 'Tải ảnh biên lai trắng thành công.');
    }

    public function quickCreateBootstrap(Request $request): Response
    {
        return Response::success(
            $this->repository->getQuickCreateBootstrap($this->scopeContext($request)),
            'Lấy danh mục tạo đơn nhanh thành công.',
        );
    }

    public function createQuickShipment(Request $request): Response
    {
        $body = $request->jsonBody();
        $errors = [];

        foreach (['recipient_name', 'recipient_phone', 'recipient_address'] as $strField) {
            if (!isset($body[$strField]) || trim((string) $body[$strField]) === '') {
                $errors[$strField] = ["Trường {$strField} là bắt buộc."];
            }
        }
        foreach ([
            'recipient_province_id',
            'recipient_ward_id',
            'destination_branch_id',
            'service_type_id',
            'cargo_category_id',
        ] as $intField) {
            if (filter_var($body[$intField] ?? null, FILTER_VALIDATE_INT) === false || (int) $body[$intField] < 1) {
                $errors[$intField] = ["Vui lòng chọn {$intField} hợp lệ."];
            }
        }
        if (isset($body['recipient_district_id']) && $body['recipient_district_id'] !== '' && $body['recipient_district_id'] !== null) {
            if (filter_var($body['recipient_district_id'], FILTER_VALIDATE_INT) === false || (int) $body['recipient_district_id'] < 1) {
                $errors['recipient_district_id'] = ['Vui lòng chọn recipient_district_id hợp lệ.'];
            }
        }
        if (filter_var($body['actual_weight_gram'] ?? null, FILTER_VALIDATE_INT) === false || (int) $body['actual_weight_gram'] < 1) {
            $errors['actual_weight_gram'] = ['Trọng lượng thực tế (gram) phải lớn hơn 0.'];
        }
        if ($errors !== []) {
            throw new ApiException('422_VALIDATION_ERROR', 'Dữ liệu tạo đơn nhanh không hợp lệ.', $errors, 422);
        }

        $result = $this->repository->createQuickShipment(
            $this->routeParam($request, 'public_id'),
            $body,
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($result, 'Tạo vận đơn nhanh tại điểm lấy hàng thành công.', 201);
    }

    public function completePickup(Request $request): Response
    {
        $body = $request->jsonBody();
        $version = filter_var($body['version'] ?? null, FILTER_VALIDATE_INT);
        if ($version === false || $version < 1) {
            throw new ApiException('422_VALIDATION_ERROR', 'Trường version là bắt buộc.', ['version' => ['version không hợp lệ']], 422);
        }

        $updated = $this->repository->completePickup(
            $this->routeParam($request, 'public_id'),
            (int) $version,
            isset($body['white_receipt_url']) ? (string) $body['white_receipt_url'] : null,
            isset($body['note']) ? (string) $body['note'] : null,
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($updated, 'Hoàn tất lấy hàng thành công.');
    }

    // =========================================================================
    // KHA-61: TÀI XẾ GIAO HÀNG (LAST-MILE DELIVERY)
    // =========================================================================

    public function listDeliveries(Request $request): Response
    {
        $query = $request->queryParameters();
        $data = $this->opsRepository->listDeliveryTasks(
            $this->actorId($request),
            $this->scopeContext($request),
            isset($query['status']) ? (string) $query['status'] : null,
            isset($query['search']) ? (string) $query['search'] : null,
        );

        return Response::success($data, 'Lấy danh sách vận đơn giao hàng thành công.');
    }

    public function acknowledgeDeliveryHandoff(Request $request): Response
    {
        $result = $this->opsRepository->acknowledgeHandoffReceipt(
            $this->routeParam($request, 'public_id'),
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($result, 'Đã xác nhận nhận bàn giao hàng từ kho.');
    }

    public function uploadPinkReceipt(Request $request): Response
    {
        return $this->handlePhotoUpload($request, 'receipt_photo', 'uploads/pink-receipts', 'Tải ảnh biên lai hồng thành công.');
    }

    public function completeDelivery(Request $request): Response
    {
        $updated = $this->opsRepository->completeDelivery(
            $this->routeParam($request, 'public_id'),
            $request->jsonBody(),
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($updated, 'Xác nhận giao hàng thành công.');
    }

    public function failDelivery(Request $request): Response
    {
        $body = $request->jsonBody();
        $reason = trim((string) ($body['reason'] ?? ''));
        if ($reason === '' || mb_strlen($reason) < 3) {
            throw new ApiException('422_VALIDATION_ERROR', 'Vui lòng chọn hoặc nhập lý do giao thất bại.', ['reason' => ['Lý do tối thiểu 3 ký tự.']], 422);
        }

        $updated = $this->opsRepository->failDelivery(
            $this->routeParam($request, 'public_id'),
            $body,
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($updated, 'Đã ghi nhận giao hàng thất bại.');
    }

    // =========================================================================
    // KHA-62: TÀI XẾ TRUNG CHUYỂN (LINE-HAUL TRANSIT)
    // =========================================================================

    public function listLinehaulTrips(Request $request): Response
    {
        $query = $request->queryParameters();
        $trips = $this->opsRepository->listLinehaulTrips(
            $this->actorId($request),
            $this->scopeContext($request),
            isset($query['vehicle_plate']) ? (string) $query['vehicle_plate'] : null,
        );

        return Response::success($trips, 'Lấy danh sách chuyến trung chuyển thành công.');
    }

    public function departLinehaul(Request $request): Response
    {
        $result = $this->opsRepository->departLinehaul(
            $this->routeParam($request, 'public_id'),
            $request->jsonBody(),
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($result, 'Xác nhận xuất bến trung chuyển thành công.');
    }

    public function arriveLinehaul(Request $request): Response
    {
        $result = $this->opsRepository->arriveLinehaul(
            $this->routeParam($request, 'public_id'),
            $request->jsonBody(),
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($result, 'Xác nhận cập bến bàn giao kho đích thành công.');
    }

    public function uploadIncidentEvidence(Request $request): Response
    {
        return $this->handlePhotoUpload($request, 'evidence', 'uploads/incidents', 'Tải ảnh chứng từ sự cố thành công.');
    }

    public function reportLinehaulIncident(Request $request): Response
    {
        $body = $request->jsonBody();
        $desc = trim((string) ($body['description'] ?? ''));
        if ($desc === '' || mb_strlen($desc) < 5) {
            throw new ApiException('422_VALIDATION_ERROR', 'Vui lòng mô tả sự cố tối thiểu 5 ký tự.', ['description' => ['Mô tả tối thiểu 5 ký tự.']], 422);
        }

        $result = $this->opsRepository->reportLinehaulIncident(
            $body,
            $this->actorId($request),
            $this->scopeContext($request),
            $request->ipAddress() ?? '127.0.0.1',
            $request->userAgent(),
        );

        return Response::success($result, 'Đã gửi báo cáo sự cố trung chuyển.', 201);
    }

    // =========================================================================
    // KHA-63: ĐỒNG BỘ TỌA ĐỘ GPS THEO LÔ
    // =========================================================================

    public function recordGpsBatch(Request $request): Response
    {
        $body = $request->jsonBody();
        $points = is_array($body['points'] ?? null) ? $body['points'] : [];
        $deviceId = isset($body['device_id']) ? (string) $body['device_id'] : null;

        $count = $this->opsRepository->recordGpsBatch(
            $this->actorId($request),
            $this->scopeContext($request),
            $points,
            $deviceId,
        );

        return Response::success(['inserted' => $count], 'Đồng bộ tọa độ GPS thành công.');
    }

    private function handlePhotoUpload(Request $request, string $field, string $folderPrefix, string $successMsg): Response
    {
        $files = $request->uploadedFiles();
        $file = $files[$field] ?? $files['receipt_photo'] ?? $files['evidence'] ?? null;
        if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new ApiException('422_VALIDATION_ERROR', 'Vui lòng chụp hoặc chọn ảnh chứng từ hợp lệ.', [$field => ['Thiếu file ảnh']], 422);
        }

        $size = (int) ($file['size'] ?? 0);
        $name = (string) ($file['name'] ?? '');
        $tmp = (string) ($file['tmp_name'] ?? '');

        if ($size < 1 || $size > 8 * 1024 * 1024) {
            throw new ApiException('422_VALIDATION_ERROR', 'Ảnh tải lên phải dưới 8MB.');
        }

        $detectedMime = '';
        if ($tmp !== '' && is_file($tmp) && class_exists(\finfo::class)) {
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $detectedMime = (string) ($finfo->file($tmp) ?: '');
        }
        $mime = $detectedMime !== '' ? $detectedMime : (string) ($file['type'] ?? '');

        if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            throw new ApiException('422_VALIDATION_ERROR', 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.');
        }
        if ($name !== '' && !preg_match('/\.(jpe?g|png|webp)$/i', $name)) {
            throw new ApiException('422_VALIDATION_ERROR', 'Định dạng file ảnh không hợp lệ.');
        }

        $extension = match ($mime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            default => 'webp',
        };
        $yearMonth = date('Ym');
        $relativeDir = $folderPrefix . '/' . $yearMonth;
        $rootDir = dirname(__DIR__, 4);
        $hasPublicDir = is_dir($rootDir . '/public');
        $absoluteDir = ($hasPublicDir ? $rootDir . '/public' : $rootDir) . '/' . $relativeDir;
        $urlPrefix = $hasPublicDir ? '/public/' : '/';

        if (!is_dir($absoluteDir) && !@mkdir($absoluteDir, 0775, true) && !is_dir($absoluteDir)) {
            $absoluteDir = $rootDir . '/storage/uploads/' . $relativeDir;
            $urlPrefix = '/storage/uploads/';
            if (!is_dir($absoluteDir) && !@mkdir($absoluteDir, 0775, true) && !is_dir($absoluteDir)) {
                throw new ApiException('500_INTERNAL_ERROR', 'Không thể tạo thư mục lưu ảnh trên máy chủ.');
            }
        }

        $filename = bin2hex(random_bytes(16)) . '.' . $extension;
        $absolutePath = $absoluteDir . '/' . $filename;
        $saved = (is_uploaded_file($tmp) && @move_uploaded_file($tmp, $absolutePath))
            || (is_file($tmp) && @copy($tmp, $absolutePath));
        if (!$saved) {
            throw new ApiException('500_INTERNAL_ERROR', 'Không thể lưu ảnh lên máy chủ.');
        }

        return Response::success([
            'url' => $urlPrefix . $relativeDir . '/' . $filename,
        ], $successMsg, 201);
    }

    private function routeParam(Request $request, string $name): string
    {
        $params = $request->attribute('route_params');
        $value = is_array($params) ? (string) ($params[$name] ?? '') : '';
        if ($value === '') {
            throw new ApiException('400_BAD_REQUEST', "Thiếu tham số {$name}.");
        }
        return $value;
    }

    private function actorId(Request $request): int
    {
        $auth = $request->attribute('auth');
        if (!is_array($auth) || !isset($auth['user_id'])) {
            throw new ApiException('401_UNAUTHORIZED', 'Chưa xác thực người dùng.');
        }
        return (int) $auth['user_id'];
    }

    /**
     * @return array<string, mixed>
     */
    private function scopeContext(Request $request): array
    {
        $scope = $request->attribute('scope_context');
        if (!is_array($scope)) {
            throw new ApiException('403_BRANCH_SCOPE', 'Thiếu ngữ cảnh chi nhánh.', [], 403);
        }
        return $scope;
    }
}