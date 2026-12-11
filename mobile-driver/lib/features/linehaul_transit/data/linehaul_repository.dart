import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/offline/offline_sync_service.dart';
import 'linehaul_models.dart';

class DriverLinehaulRepository {
  final ApiClient _apiClient;
  final OfflineSyncController _syncController;
  static const Uuid _uuid = Uuid();

  DriverLinehaulRepository(this._apiClient, this._syncController);

  Future<List<LinehaulTrip>> fetchTrips({String? vehiclePlate}) async {
    try {
      final response = await _apiClient.dio.get(
        '/driver/linehaul',
        queryParameters: {
          if (vehiclePlate != null && vehiclePlate.trim().isNotEmpty)
            'vehicle_plate': vehiclePlate.trim(),
        },
      );
      final body = response.data as JsonMap;
      final list = body['data'] is List ? body['data'] as List : const [];
      return list.whereType<JsonMap>().map(LinehaulTrip.fromJson).toList();
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<bool> departTrip(String publicId, {String? note}) async {
    final endpoint = '/driver/linehaul/$publicId/depart';
    final payload = {'note': note?.trim()};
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
          actionType: 'linehaul_depart',
          endpoint: endpoint,
          payload: payload,
        );
        return false;
      }
      throw appErr;
    }
  }

  Future<bool> arriveTrip(String publicId, {String? note}) async {
    final endpoint = '/driver/linehaul/$publicId/arrive';
    final payload = {'note': note?.trim()};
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
          actionType: 'linehaul_arrive',
          endpoint: endpoint,
          payload: payload,
        );
        return false;
      }
      throw appErr;
    }
  }

  Future<String> uploadIncidentEvidence(File rawFile) async {
    File fileToUpload = rawFile;
    try {
      final targetPath = p.join(
        Directory.systemTemp.path,
        'incident_${DateTime.now().millisecondsSinceEpoch}.jpg',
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
        'evidence': await MultipartFile.fromFile(
          fileToUpload.path,
          filename: 'incident_${DateTime.now().millisecondsSinceEpoch}.jpg',
        ),
      });

      final response = await _apiClient.dio.post(
        '/driver/linehaul/incident-evidence',
        data: formData,
        options: _apiClient.withIdempotency(
          _uuid.v4(),
          extra: Options(contentType: 'multipart/form-data'),
        ),
      );
      final body = response.data as JsonMap;
      final data = (body['data'] as JsonMap?) ?? const {};
      return (data['url'] ?? '').toString();
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<bool> reportIncident({
    required String receiptPublicId,
    String? trackingCode,
    required String incidentType,
    required String severity,
    required String description,
    File? evidencePhoto,
  }) async {
    const endpoint = '/driver/linehaul/incidents';
    final payload = <String, dynamic>{
      'receipt_public_id': receiptPublicId,
      if (trackingCode != null && trackingCode.trim().isNotEmpty)
        'tracking_code': trackingCode.trim().toUpperCase(),
      'incident_type': incidentType,
      'severity': severity,
      'description': description.trim(),
      'mark_shipment_incident': true,
    };

    try {
      if (evidencePhoto != null) {
        final url = await uploadIncidentEvidence(evidencePhoto);
        payload['evidence_urls'] = [url];
      }

      await _apiClient.dio.post(
        endpoint,
        data: payload,
        options: _apiClient.withIdempotency(_uuid.v4()),
      );
      return true;
    } on AppApiException catch (e) {
      if (e.code == 'NETWORK_UNAVAILABLE') {
        await _syncController.enqueueMutation(
          actionType: 'linehaul_incident',
          endpoint: endpoint,
          payload: payload,
          localPhoto: evidencePhoto,
          uploadEndpoint: '/driver/linehaul/incident-evidence',
          uploadFieldName: 'evidence',
          payloadUrlKey: 'evidence_urls',
        );
        return false;
      }
      rethrow;
    } on DioException catch (e) {
      final appErr = AppApiException.fromDio(e);
      if (appErr.code == 'NETWORK_UNAVAILABLE') {
        await _syncController.enqueueMutation(
          actionType: 'linehaul_incident',
          endpoint: endpoint,
          payload: payload,
          localPhoto: evidencePhoto,
          uploadEndpoint: '/driver/linehaul/incident-evidence',
          uploadFieldName: 'evidence',
          payloadUrlKey: 'evidence_urls',
        );
        return false;
      }
      throw appErr;
    }
  }
}