import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../config/app_config.dart';
import '../services/device_service.dart';

class ApiClient {
  static const String accessTokenKey = 'access_token';
  static const String activeBranchIdKey = 'active_branch_id';

  final Dio dio;
  final FlutterSecureStorage _storage;
  final SharedPreferences _prefs;
  final DeviceService _deviceService;
  VoidCallback? onUnauthorized;

  ApiClient(this._storage, this._prefs, this._deviceService)
      : dio = Dio(
          BaseOptions(
            baseUrl: AppConfig.baseUrl,
            connectTimeout: AppConfig.connectTimeout,
            receiveTimeout: AppConfig.receiveTimeout,
            headers: {
              'Accept': 'application/json',
              'Content-Type': 'application/json',
              'X-Client-Type': AppConfig.clientType,
            },
          ),
        ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.read(key: accessTokenKey);
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }

          final branchId = _prefs.getString(activeBranchIdKey);
          if (branchId != null && branchId.isNotEmpty) {
            options.headers['X-Branch-Id'] = branchId;
          }

          final meta = await _deviceService.getMetadata();
          options.headers['X-Device-Id'] = meta.deviceId;

          return handler.next(options);
        },
        onError: (error, handler) {
          if (error.response?.statusCode == 401 &&
              !error.requestOptions.path.endsWith('/auth/login')) {
            onUnauthorized?.call();
          }
          return handler.next(error);
        },
      ),
    );
  }

  Options withIdempotency(String idempotencyKey, {Options? extra}) {
    final headers = <String, dynamic>{
      ...?extra?.headers,
      'Idempotency-Key': idempotencyKey,
    };
    return (extra ?? Options()).copyWith(headers: headers);
  }
}