import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';
import 'package:uuid/uuid.dart';
import '../network/api_client.dart';
import '../network/api_exception.dart';
import '../providers/core_providers.dart';
import '../services/device_service.dart';
import 'offline_db.dart';

class SyncQueueStatus {
  final bool isOnline;
  final bool isSyncing;
  final int pendingActions;
  final int pendingGpsPoints;
  final String? lastSyncedAt;
  final String? lastError;

  const SyncQueueStatus({
    this.isOnline = true,
    this.isSyncing = false,
    this.pendingActions = 0,
    this.pendingGpsPoints = 0,
    this.lastSyncedAt,
    this.lastError,
  });

  int get totalPending => pendingActions + pendingGpsPoints;

  SyncQueueStatus copyWith({
    bool? isOnline,
    bool? isSyncing,
    int? pendingActions,
    int? pendingGpsPoints,
    String? lastSyncedAt,
    String? lastError,
    bool clearError = false,
  }) {
    return SyncQueueStatus(
      isOnline: isOnline ?? this.isOnline,
      isSyncing: isSyncing ?? this.isSyncing,
      pendingActions: pendingActions ?? this.pendingActions,
      pendingGpsPoints: pendingGpsPoints ?? this.pendingGpsPoints,
      lastSyncedAt: lastSyncedAt ?? this.lastSyncedAt,
      lastError: clearError ? null : (lastError ?? this.lastError),
    );
  }
}

class OfflineSyncController extends Notifier<SyncQueueStatus> {
  static const Uuid _uuid = Uuid();
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  Timer? _periodicTimer;

  @override
  SyncQueueStatus build() {
    ref.onDispose(() {
      _connSub?.cancel();
      _periodicTimer?.cancel();
    });

    Future.microtask(_init);
    return const SyncQueueStatus();
  }

  ApiClient get _api => ref.read(apiClientProvider);
  DeviceService get _device => ref.read(deviceServiceProvider);

  Future<void> _init() async {
    final results = await Connectivity().checkConnectivity();
    final online = _hasConnection(results);
    state = state.copyWith(isOnline: online);

    await refreshCounts();

    _connSub = Connectivity().onConnectivityChanged.listen((res) async {
      final nowOnline = _hasConnection(res);
      final wasOffline = !state.isOnline;
      state = state.copyWith(isOnline: nowOnline);
      if (nowOnline && (wasOffline || state.totalPending > 0)) {
        await syncNow();
      }
    });

    _periodicTimer = Timer.periodic(const Duration(seconds: 20), (_) async {
      if (state.isOnline && state.totalPending > 0 && !state.isSyncing) {
        await syncNow();
      }
    });
  }

  bool _hasConnection(List<ConnectivityResult> results) {
    return results.any((r) => r != ConnectivityResult.none);
  }

  Future<void> refreshCounts() async {
    final db = await OfflineDatabase.instance();
    final actionCount = Sqflite.firstIntValue(
          await db.rawQuery(
            "SELECT COUNT(*) FROM offline_sync_queue WHERE status IN ('pending', 'failed')",
          ),
        ) ??
        0;
    final gpsCount = Sqflite.firstIntValue(
          await db.rawQuery('SELECT COUNT(*) FROM gps_buffer'),
        ) ??
        0;

    state = state.copyWith(
      pendingActions: actionCount,
      pendingGpsPoints: gpsCount,
    );
  }

  Future<void> enqueueMutation({
    required String actionType,
    required String endpoint,
    required Map<String, dynamic> payload,
    File? localPhoto,
    String? uploadEndpoint,
    String? uploadFieldName,
    String? payloadUrlKey,
  }) async {
    final db = await OfflineDatabase.instance();
    String? persistedPhotoPath;

    if (localPhoto != null && await localPhoto.exists()) {
      final appDocDir = await getDatabasesPath();
      final offlineImgDir = Directory(p.join(appDocDir, 'offline_photos'));
      if (!await offlineImgDir.exists()) {
        await offlineImgDir.create(recursive: true);
      }
      final target = p.join(
        offlineImgDir.path,
        'offline_${DateTime.now().millisecondsSinceEpoch}_${_uuid.v4().substring(0, 6)}.jpg',
      );
      final copied = await localPhoto.copy(target);
      persistedPhotoPath = copied.path;
    }

    await db.insert('offline_sync_queue', {
      'id': _uuid.v4(),
      'action_type': actionType,
      'endpoint': endpoint,
      'payload_json': jsonEncode(payload),
      'local_file_path': persistedPhotoPath,
      'upload_endpoint': uploadEndpoint,
      'upload_field_name': uploadFieldName,
      'payload_url_key': payloadUrlKey,
      'status': 'pending',
      'retry_count': 0,
      'created_at': DateTime.now().toIso8601String(),
    });

    await refreshCounts();
    if (state.isOnline) {
      unawaited(syncNow());
    }
  }

  Future<void> bufferGpsPoint(GpsPointRecord point) async {
    final db = await OfflineDatabase.instance();
    await db.insert('gps_buffer', {
      'latitude': point.latitude,
      'longitude': point.longitude,
      'accuracy': point.accuracy,
      'speed': point.speed,
      'heading': point.heading,
      'shipment_id': point.shipmentId,
      'recorded_at': point.recordedAt,
    });

    await refreshCounts();
    if (state.isOnline && state.pendingGpsPoints >= 3 && !state.isSyncing) {
      unawaited(syncNow());
    }
  }

  Future<void> syncNow() async {
    if (state.isSyncing) return;

    final conn = await Connectivity().checkConnectivity();
    if (!_hasConnection(conn)) {
      state = state.copyWith(isOnline: false);
      return;
    }

    state = state.copyWith(isOnline: true, isSyncing: true, clearError: true);

    try {
      final db = await OfflineDatabase.instance();

      // 1. Xả hàng đợi nghiệp vụ offline (giao hàng, xuất/cập bến trung chuyển, sự cố)
      final rows = await db.query(
        'offline_sync_queue',
        where: "status IN ('pending', 'failed') AND retry_count < 8",
        orderBy: 'created_at ASC',
      );

      for (final row in rows) {
        final id = row['id'] as String;
        final endpoint = row['endpoint'] as String;
        final payload = jsonDecode(row['payload_json'] as String) as Map<String, dynamic>;
        final localFilePath = row['local_file_path'] as String?;
        final uploadEndpoint = row['upload_endpoint'] as String?;
        final uploadFieldName = row['upload_field_name'] as String?;
        final payloadUrlKey = row['payload_url_key'] as String?;

        try {
          if (localFilePath != null &&
              localFilePath.isNotEmpty &&
              uploadEndpoint != null &&
              uploadEndpoint.isNotEmpty) {
            final file = File(localFilePath);
            if (await file.exists()) {
              final uploadedUrl = await _uploadCompressedPhoto(
                file: file,
                uploadEndpoint: uploadEndpoint,
                fieldName: uploadFieldName ?? 'receipt_photo',
              );
              if (payloadUrlKey != null && payloadUrlKey.isNotEmpty) {
                if (payloadUrlKey == 'evidence_urls') {
                  payload[payloadUrlKey] = [uploadedUrl];
                } else {
                  payload[payloadUrlKey] = uploadedUrl;
                }
              }
            }
          }

          await _api.dio.post(
            endpoint,
            data: payload,
            options: _api.withIdempotency(id),
          );

          await db.delete('offline_sync_queue', where: 'id = ?', whereArgs: [id]);
          if (localFilePath != null && localFilePath.isNotEmpty) {
            final f = File(localFilePath);
            if (await f.exists()) {
              await f.delete();
            }
          }
        } on DioException catch (e) {
          final appErr = AppApiException.fromDio(e);
          // Nếu lỗi 409 hoặc 422 nghiệp vụ (đã xử lý rồi) thì đánh dấu xóa khỏi hàng đợi
          if (appErr.statusCode == 409 || appErr.statusCode == 422) {
            await db.delete('offline_sync_queue', where: 'id = ?', whereArgs: [id]);
          } else {
            await db.update(
              'offline_sync_queue',
              {
                'status': 'failed',
                'retry_count': ((row['retry_count'] as int?) ?? 0) + 1,
                'last_error': appErr.message,
              },
              where: 'id = ?',
              whereArgs: [id],
            );
            state = state.copyWith(lastError: appErr.message);
          }
        } catch (e) {
          await db.update(
            'offline_sync_queue',
            {
              'status': 'failed',
              'retry_count': ((row['retry_count'] as int?) ?? 0) + 1,
              'last_error': e.toString(),
            },
            where: 'id = ?',
            whereArgs: [id],
          );
        }
      }

      // 2. Xả tọa độ GPS tích lũy theo lô
      final gpsRows = await db.query(
        'gps_buffer',
        orderBy: 'id ASC',
        limit: 80,
      );

      if (gpsRows.isNotEmpty) {
        final meta = await _device.getMetadata();
        final points = gpsRows
            .map(
              (g) => {
                'latitude': g['latitude'],
                'longitude': g['longitude'],
                if (g['accuracy'] != null) 'accuracy': g['accuracy'],
                if (g['speed'] != null) 'speed': g['speed'],
                if (g['heading'] != null) 'heading': g['heading'],
                if (g['shipment_id'] != null) 'shipment_id': g['shipment_id'],
                'recorded_at': g['recorded_at'],
              },
            )
            .toList();

        await _api.dio.post(
          '/driver/gps/batch',
          data: {
            'device_id': meta.deviceId,
            'points': points,
          },
        );

        final maxId = gpsRows.last['id'] as int;
        await db.delete('gps_buffer', where: 'id <= ?', whereArgs: [maxId]);
      }

      final now = DateTime.now();
      state = state.copyWith(
        lastSyncedAt:
            '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}:${now.second.toString().padLeft(2, '0')}',
      );
    } catch (_) {
      // Sẽ tự động thử lại ở chu kỳ tiếp theo
    } finally {
      state = state.copyWith(isSyncing: false);
      await refreshCounts();
    }
  }

  Future<String> _uploadCompressedPhoto({
    required File file,
    required String uploadEndpoint,
    required String fieldName,
  }) async {
    File toSend = file;
    try {
      final targetPath = p.join(
        Directory.systemTemp.path,
        'sync_img_${DateTime.now().millisecondsSinceEpoch}.jpg',
      );
      final compressed = await FlutterImageCompress.compressAndGetFile(
        file.absolute.path,
        targetPath,
        quality: 76,
        minWidth: 1280,
        minHeight: 1280,
      );
      if (compressed != null) {
        toSend = File(compressed.path);
      }
    } catch (_) {}

    final formData = FormData.fromMap({
      fieldName: await MultipartFile.fromFile(
        toSend.path,
        filename: 'photo_${DateTime.now().millisecondsSinceEpoch}.jpg',
      ),
    });

    final res = await _api.dio.post(
      uploadEndpoint,
      data: formData,
      options: _api.withIdempotency(
        _uuid.v4(),
        extra: Options(contentType: 'multipart/form-data'),
      ),
    );

    final body = res.data as Map<String, dynamic>;
    final data = (body['data'] as Map<String, dynamic>?) ?? const {};
    return (data['url'] ?? '').toString();
  }
}

final offlineSyncProvider =
    NotifierProvider<OfflineSyncController, SyncQueueStatus>(
  OfflineSyncController.new,
);