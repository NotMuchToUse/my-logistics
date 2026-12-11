import 'dart:io';
import 'package:dio/dio.dart';
import 'package:http_parser/http_parser.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import 'pickup_models.dart';

class DriverPickupRepository {
  final ApiClient _apiClient;
  static const Uuid _uuid = Uuid();

  DriverPickupRepository(this._apiClient);

  Future<List<DriverPickupRequest>> fetchAssignedPickups({
    String? status,
    String? search,
  }) async {
    try {
      final response = await _apiClient.dio.get(
        '/driver/pickups',
        queryParameters: {
          if (status != null && status.isNotEmpty && status != 'all')
            'status': status,
          if (search != null && search.trim().isNotEmpty)
            'search': search.trim(),
        },
      );

      final body = response.data as JsonMap;
      final list = body['data'] is List ? body['data'] as List : const [];
      return list
          .whereType<JsonMap>()
          .map(DriverPickupRequest.fromJson)
          .toList();
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<DriverPickupRequest> fetchPickupDetail(String publicId) async {
    try {
      final response = await _apiClient.dio.get('/driver/pickups/$publicId');
      final body = response.data as JsonMap;
      return DriverPickupRequest.fromJson(
        (body['data'] as JsonMap?) ?? const {},
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<DriverPickupRequest> acceptPickup(String publicId, int version) async {
    try {
      final response = await _apiClient.dio.post(
        '/driver/pickups/$publicId/accept',
        data: {'version': version},
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
      final body = response.data as JsonMap;
      return DriverPickupRequest.fromJson(
        (body['data'] as JsonMap?) ?? const {},
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<void> rejectOrFailPickup({
    required String publicId,
    required int version,
    required String reason,
  }) async {
    try {
      await _apiClient.dio.post(
        '/driver/pickups/$publicId/reject',
        data: {
          'version': version,
          'reason': reason.trim(),
        },
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<String> uploadWhiteReceipt(String publicId, File rawFile) async {
    File fileToUpload = rawFile;
    try {
      final targetPath = p.join(
        Directory.systemTemp.path,
        'white_receipt_${DateTime.now().millisecondsSinceEpoch}.jpg',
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
    } catch (_) {
      // Dùng ảnh gốc nếu thiết bị không hỗ trợ nén phần cứng
    }

    try {
      final formData = FormData.fromMap({
        'receipt_photo': await MultipartFile.fromFile(
          fileToUpload.path,
          filename: 'white_receipt_${DateTime.now().millisecondsSinceEpoch}.jpg',
          contentType: MediaType('image', 'jpeg'),
        ),
      });

      final response = await _apiClient.dio.post(
        '/driver/pickups/$publicId/white-receipt',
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
          message: 'Máy chủ không trả về đường dẫn ảnh biên lai.',
        );
      }
      return url;
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<QuickCreateBootstrap> fetchQuickCreateBootstrap() async {
    try {
      final response = await _apiClient.dio.get('/driver/quick-create/bootstrap');
      final body = response.data as JsonMap;
      return QuickCreateBootstrap.fromJson(
        (body['data'] as JsonMap?) ?? const {},
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<List<LookupOption>> fetchWardsByProvince(int provinceId) async {
    try {
      final allWards = <LookupOption>[];
      var page = 1;
      var totalPages = 1;

      do {
        final response = await _apiClient.dio.get(
          '/public/wards',
          queryParameters: {
            'province_id': provinceId,
            'page': page,
            'per_page': 100,
          },
        );
        final body = response.data as JsonMap;
        final list = body['data'] is List ? body['data'] as List : const [];
        allWards.addAll(
          list.whereType<JsonMap>().map(LookupOption.fromJson),
        );

        final meta = body['meta'] is JsonMap ? body['meta'] as JsonMap : const <String, dynamic>{};
        final pagination = meta['pagination'] is JsonMap ? meta['pagination'] as JsonMap : const <String, dynamic>{};
        totalPages = int.tryParse((pagination['total_pages'] ?? 1).toString()) ?? 1;
        page++;
      } while (page <= totalPages);

      return allWards;
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<DriverPickupRequest> createQuickShipment({
    required String pickupPublicId,
    required QuickShipmentPayload payload,
  }) async {
    try {
      final response = await _apiClient.dio.post(
        '/driver/pickups/$pickupPublicId/quick-shipment',
        data: payload.toJson(),
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
      final body = response.data as JsonMap;
      final data = (body['data'] as JsonMap?) ?? const {};
      return DriverPickupRequest.fromJson(
        (data['pickup'] as JsonMap?) ?? const {},
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<DriverPickupRequest> completePickup({
    required String publicId,
    required int version,
    String? whiteReceiptUrl,
    String? note,
  }) async {
    try {
      final response = await _apiClient.dio.post(
        '/driver/pickups/$publicId/complete',
        data: {
          'version': version,
          'white_receipt_url': whiteReceiptUrl,
          'note': note,
        },
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
      final body = response.data as JsonMap;
      return DriverPickupRequest.fromJson(
        (body['data'] as JsonMap?) ?? const {},
      );
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }
}