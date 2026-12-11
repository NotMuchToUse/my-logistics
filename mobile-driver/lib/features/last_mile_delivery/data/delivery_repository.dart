import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/offline/offline_sync_service.dart';
import 'delivery_models.dart';

class DriverDeliveryRepository {
  final ApiClient _apiClient;
  final OfflineSyncController _syncController;
  static const Uuid _uuid = Uuid();

  DriverDeliveryRepository(this._apiClient, this._syncController);

  Future<DeliveryDashboardData> fetchDeliveries({
    String? status,
    String? search,
  }) async {
    try {
      final response = await _apiClient.dio.get(
        '/driver/deliveries',
        queryParameters: {
          if (status != null && status.isNotEmpty && status != 'all')
            'status': status,
          if (search != null && search.trim().isNotEmpty)
            'search': search.trim(),
        },
      );
      final body = response.data as JsonMap;
      return DeliveryDashboardData.fromJson(
        (body['data'] as JsonMap?) ?? const {},
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<void> acknowledgeHandoff(String publicId) async {
    try {
      await _apiClient.dio.post(
        '/driver/deliveries/handoffs/$publicId/ack',
        data: const {},
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<String> uploadPinkReceipt(File rawFile) async {
    File fileToUpload = rawFile;
    try {
      final targetPath = p.join(
        Directory.systemTemp.path,
        'pink_receipt_${DateTime.now().millisecondsSinceEpoch}.jpg',
      );
      final compressed = await FlutterImageCompress.compressAndGetFile(
        rawFile.absolute.path,
        targetPath,
        quality: 78,
        minWidth: 1280,
        minHeight: 1280,
      );
      if (compressed != null) {
        fileToUpload = File(compressed.path);
      }
    } catch (_) {}

    try {
      final formData = FormData.fromMap({
        'receipt_photo': await MultipartFile.fromFile(
          fileToUpload.path,
          filename: 'pink_receipt_${DateTime.now().millisecondsSinceEpoch}.jpg',
        ),
      });

      final response = await _apiClient.dio.post(
        '/driver/deliveries/pink-receipt',
        data: formData,
        options: _apiClient.withIdempotency(
          _uuid.v4(),
          extra: Options(contentType: 'multipart/form-data'),
        ),
      );

      final body = response.data as JsonMap;
      final data = (body['data'] as JsonMap?) ?? const {};
      final url = (data['url'] ?? '').toString();
      if (url.isEmpty) {
        throw const AppApiException(
          code: 'UPLOAD_ERROR',
          message: 'Máy chủ không trả về đường dẫn ảnh biên lai hồng.',
        );
      }
      return url;
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  /// Trả về true nếu đã đồng bộ trực tiếp lên server, false nếu đã lưu hàng đợi offline
  Future<bool> completeDelivery({
    required DeliveryShipmentItem shipment,
    required String actualRecipientName,
    String? note,
    File? pinkReceiptPhoto,
  }) async {
    final endpoint = '/driver/deliveries/${shipment.publicId}/complete';
    final basePayload = <String, dynamic>{
      'version': shipment.version,
      'actual_recipient_name': actualRecipientName.trim(),
      'note': note?.trim(),
    };

    try {
      if (pinkReceiptPhoto != null) {
        final url = await uploadPinkReceipt(pinkReceiptPhoto);
        basePayload['pink_receipt_url'] = url;
      }

      await _apiClient.dio.post(
        endpoint,
        data: basePayload,
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
      return true;
    } on AppApiException catch (e) {
      if (e.code == 'NETWORK_UNAVAILABLE') {
        await _syncController.enqueueMutation(
          actionType: 'delivery_complete',
          endpoint: endpoint,
          payload: basePayload,
          localPhoto: pinkReceiptPhoto,
          uploadEndpoint: '/driver/deliveries/pink-receipt',
          uploadFieldName: 'receipt_photo',
          payloadUrlKey: 'pink_receipt_url',
        );
        return false;
      }
      rethrow;
    } on DioException catch (e) {
      final appErr = AppApiException.fromDio(e);
      if (appErr.code == 'NETWORK_UNAVAILABLE') {
        await _syncController.enqueueMutation(
          actionType: 'delivery_complete',
          endpoint: endpoint,
          payload: basePayload,
          localPhoto: pinkReceiptPhoto,
          uploadEndpoint: '/driver/deliveries/pink-receipt',
          uploadFieldName: 'receipt_photo',
          payloadUrlKey: 'pink_receipt_url',
        );
        return false;
      }
      throw appErr;
    }
  }

  /// Trả về true nếu đã gửi trực tiếp lên server, false nếu đã lưu hàng đợi offline
  Future<bool> failDelivery({
    required DeliveryShipmentItem shipment,
    required String reason,
    String? note,
  }) async {
    final endpoint = '/driver/deliveries/${shipment.publicId}/fail';
    final payload = <String, dynamic>{
      'version': shipment.version,
      'reason': reason.trim(),
      'note': note?.trim(),
    };

    try {
      await _apiClient.dio.post(
        endpoint,
        data: payload,
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
      return true;
    } on DioException catch (e) {
      final appErr = AppApiException.fromDio(e);
      if (appErr.code == 'NETWORK_UNAVAILABLE') {
        await _syncController.enqueueMutation(
          actionType: 'delivery_fail',
          endpoint: endpoint,
          payload: payload,
        );
        return false;
      }
      throw appErr;
    }
  }
}