import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/services/device_service.dart';
import 'auth_shift_models.dart';

class AuthShiftRepository {
  static const _sessionCacheKey = 'driver_auth_session_v1';
  static const _shiftPrefixKey = 'driver_shift_state_';

  final ApiClient _apiClient;
  final FlutterSecureStorage _storage;
  final SharedPreferences _prefs;
  final DeviceService _deviceService;

  AuthShiftRepository(
    this._apiClient,
    this._storage,
    this._prefs,
    this._deviceService,
  );

  Future<AuthSession?> restoreCachedSession() async {
    final token = await _storage.read(key: ApiClient.accessTokenKey);
    if (token == null || token.isEmpty) return null;
    final cached = AuthSession.decode(_prefs.getString(_sessionCacheKey));
    if (cached == null) return null;
    return AuthSession(
      accessToken: token,
      expiresAt: cached.expiresAt,
      user: cached.user,
      roles: cached.roles,
      permissions: cached.permissions,
      branchScopes: cached.branchScopes,
    );
  }

  Future<AuthSession> login({
    required String identifier,
    required String password,
  }) async {
    try {
      final device = await _deviceService.getMetadata();
      final response = await _apiClient.dio.post(
        '/auth/login',
        data: {
          'identifier': identifier.trim(),
          'password': password,
          'device_id': device.deviceId,
          'device_name': device.deviceName,
        },
      );

      final body = response.data as JsonMap;
      final data = (body['data'] as JsonMap?) ?? const {};
      final session = AuthSession.fromJson(data);

      if (!session.isPickupDeliveryDriver && !session.isLinehaulDriver) {
        throw const AppApiException(
          code: '403_FORBIDDEN',
          message: 'Tài khoản không có vai trò tài xế hợp lệ.',
        );
      }

      await _persistSession(session);
      return session;
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<AuthSession> refreshMe(AuthSession current) async {
    try {
      final response = await _apiClient.dio.get('/auth/me');
      final body = response.data as JsonMap;
      final data = (body['data'] as JsonMap?) ?? const {};

      final refreshed = current.copyWith(
        user: DriverUser.fromJson(
          (data['user'] as JsonMap?) ?? const {},
        ),
        roles: (data['roles'] as List?)?.map((e) => e.toString()).toList() ??
            current.roles,
        permissions:
            (data['permissions'] as List?)?.map((e) => e.toString()).toList() ??
                current.permissions,
        branchScopes: data['branch_scopes'] is List
            ? (data['branch_scopes'] as List)
                .whereType<JsonMap>()
                .map(BranchScope.fromJson)
                .toList()
            : current.branchScopes,
      );

      await _persistSession(refreshed);
      return refreshed;
    } on DioException catch (e) {
      throw AppApiException.fromDio(e);
    }
  }

  Future<void> logout() async {
    try {
      await _apiClient.dio.post('/auth/logout');
    } catch (_) {
    } finally {
      await clearLocalAuth();
    }
  }

  Future<void> clearLocalAuth() async {
    await _storage.delete(key: ApiClient.accessTokenKey);
    await _prefs.remove(_sessionCacheKey);
    await _prefs.remove(ApiClient.activeBranchIdKey);
  }

  Future<void> _persistSession(AuthSession session) async {
    await _storage.write(
      key: ApiClient.accessTokenKey,
      value: session.accessToken,
    );
    await _prefs.setString(_sessionCacheKey, session.encode());

    final existingBranch = _prefs.getString(ApiClient.activeBranchIdKey);
    if ((existingBranch == null || existingBranch.isEmpty) &&
        session.branchScopes.isNotEmpty) {
      final defaultScope = session.branchScopes.firstWhere(
        (b) => b.isDefault,
        orElse: () => session.branchScopes.first,
      );
      await setActiveBranchId(defaultScope.branchId);
    }
  }

  Future<void> setActiveBranchId(String branchId) async {
    await _prefs.setString(ApiClient.activeBranchIdKey, branchId);
  }

  String? getActiveBranchId() => _prefs.getString(ApiClient.activeBranchIdKey);

  DriverShiftState loadShift(String userPublicId) {
    return DriverShiftState.decode(
      _prefs.getString('$_shiftPrefixKey$userPublicId'),
    );
  }

  Future<void> syncShiftStatus(DriverShiftState state) async {
    try {
      await _apiClient.dio.post(
        '/driver/shifts/status',
        data: {
          'status': state.status.name,
          'vehicle_plate': state.vehiclePlate,
          'device_id': state.deviceId,
        },
      );
    } catch (_) {
      // Giữ trạng thái cục bộ nếu thiết bị đang ngoại tuyến
    }
  }

  Future<void> saveShift(String userPublicId, DriverShiftState state) async {
    await _prefs.setString('$_shiftPrefixKey$userPublicId', state.encode());
    if (state.branchId != null && state.branchId!.isNotEmpty) {
      await setActiveBranchId(state.branchId!);
    }
  }
}