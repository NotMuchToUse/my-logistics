import 'dart:convert';

typedef JsonMap = Map<String,dynamic>;

class DriverUser {
  final String publicId;
  final String fullName;
  final String email;
  final String phoneMasked;
  final String? employeeCode;
  final String userType;
  final bool mustChangePassword;

  const DriverUser({
    required this.publicId,
    required this.fullName,
    required this.email,
    required this.phoneMasked,
    this.employeeCode,
    required this.userType,
    this.mustChangePassword = false,
  });

  factory DriverUser.fromJson(JsonMap json) {
    return DriverUser(
      publicId: (json['public_id'] ?? '').toString(),
      fullName: (json['full_name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      phoneMasked: (json['phone_masked'] ?? '').toString(),
      employeeCode: json['employee_code']?.toString(),
      userType: (json['user_type'] ?? 'staff').toString(),
      mustChangePassword: json['must_change_password'] == true,
    );
  }

  JsonMap toJson() => {
        'public_id': publicId,
        'full_name': fullName,
        'email': email,
        'phone_masked': phoneMasked,
        'employee_code': employeeCode,
        'user_type': userType,
        'must_change_password': mustChangePassword,
      };
}

class BranchScope {
  final String branchId;
  final String branchCode;
  final String branchName;
  final bool isDefault;

  const BranchScope({
    required this.branchId,
    required this.branchCode,
    required this.branchName,
    this.isDefault = false,
  });

  factory BranchScope.fromJson(JsonMap json) {
    final resolvedId = (json['branch_public_id'] ??
            json['public_id'] ??
            json['branch_id'] ??
            json['id'] ??
            '')
        .toString();
    final code = (json['branch_code'] ?? json['code'] ?? resolvedId).toString();
    final name =
        (json['branch_name'] ?? json['name'] ?? 'Chi nhánh $code').toString();

    return BranchScope(
      branchId: resolvedId,
      branchCode: code,
      branchName: name,
      isDefault: json['is_default'] == true || json['is_default'] == 1,
    );
  }

  JsonMap toJson() => {
        'branch_id': branchId,
        'branch_code': branchCode,
        'branch_name': branchName,
        'is_default': isDefault,
      };
}

class AuthSession {
  final String accessToken;
  final String? expiresAt;
  final DriverUser user;
  final List<String> roles;
  final List<String> permissions;
  final List<BranchScope> branchScopes;

  const AuthSession({
    required this.accessToken,
    this.expiresAt,
    required this.user,
    required this.roles,
    required this.permissions,
    required this.branchScopes,
  });

  bool get isPickupDeliveryDriver => roles.contains('pickup_delivery_driver');
  bool get isLinehaulDriver => roles.contains('linehaul_driver');

  bool hasPermission(String permission) => permissions.contains(permission);

  AuthSession copyWith({
    DriverUser? user,
    List<String>? roles,
    List<String>? permissions,
    List<BranchScope>? branchScopes,
  }) {
    return AuthSession(
      accessToken: accessToken,
      expiresAt: expiresAt,
      user: user ?? this.user,
      roles: roles ?? this.roles,
      permissions: permissions ?? this.permissions,
      branchScopes: branchScopes ?? this.branchScopes,
    );
  }

  JsonMap toJson() => {
        'access_token': accessToken,
        'expires_at': expiresAt,
        'user': user.toJson(),
        'roles': roles,
        'permissions': permissions,
        'branch_scopes': branchScopes.map((e) => e.toJson()).toList(),
      };

  factory AuthSession.fromJson(JsonMap json) {
    final rawScopes = json['branch_scopes'] is List
        ? (json['branch_scopes'] as List)
            .whereType<JsonMap>()
            .map(BranchScope.fromJson)
            .toList()
        : <BranchScope>[];

    return AuthSession(
      accessToken: (json['access_token'] ?? '').toString(),
      expiresAt: json['expires_at']?.toString(),
      user: DriverUser.fromJson(
        (json['user'] as JsonMap?) ?? const {},
      ),
      roles: (json['roles'] as List?)?.map((e) => e.toString()).toList() ??
          const [],
      permissions:
          (json['permissions'] as List?)?.map((e) => e.toString()).toList() ??
              const [],
      branchScopes: rawScopes,
    );
  }

  String encode() => jsonEncode(toJson());

  static AuthSession? decode(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      final map = jsonDecode(raw);
      if (map is JsonMap) {
        return AuthSession.fromJson(map);
      }
    } catch (_) {}
    return null;
  }
}

enum ShiftStatus {
  offDuty,
  onDuty,
  onBreak,
}

class DriverShiftState {
  final ShiftStatus status;
  final String? branchId;
  final String? branchName;
  final String? vehiclePlate;
  final String? deviceId;
  final DateTime? startedAt;
  final DateTime? lastEndedAt;

  const DriverShiftState({
    this.status = ShiftStatus.offDuty,
    this.branchId,
    this.branchName,
    this.vehiclePlate,
    this.deviceId,
    this.startedAt,
    this.lastEndedAt,
  });

  bool get isWorking => status == ShiftStatus.onDuty;
  bool get hasActiveShift =>
      status == ShiftStatus.onDuty || status == ShiftStatus.onBreak;

  DriverShiftState copyWith({
    ShiftStatus? status,
    String? branchId,
    String? branchName,
    String? vehiclePlate,
    String? deviceId,
    DateTime? startedAt,
    DateTime? lastEndedAt,
    bool clearStartedAt = false,
  }) {
    return DriverShiftState(
      status: status ?? this.status,
      branchId: branchId ?? this.branchId,
      branchName: branchName ?? this.branchName,
      vehiclePlate: vehiclePlate ?? this.vehiclePlate,
      deviceId: deviceId ?? this.deviceId,
      startedAt: clearStartedAt ? null : (startedAt ?? this.startedAt),
      lastEndedAt: lastEndedAt ?? this.lastEndedAt,
    );
  }

  JsonMap toJson() => {
        'status': status.name,
        'branch_id': branchId,
        'branch_name': branchName,
        'vehicle_plate': vehiclePlate,
        'device_id': deviceId,
        'started_at': startedAt?.toIso8601String(),
        'last_ended_at': lastEndedAt?.toIso8601String(),
      };

  factory DriverShiftState.fromJson(JsonMap json) {
    final statusName = (json['status'] ?? 'offDuty').toString();
    final parsedStatus = ShiftStatus.values.firstWhere(
      (e) => e.name == statusName,
      orElse: () => ShiftStatus.offDuty,
    );

    return DriverShiftState(
      status: parsedStatus,
      branchId: json['branch_id']?.toString(),
      branchName: json['branch_name']?.toString(),
      vehiclePlate: json['vehicle_plate']?.toString(),
      deviceId: json['device_id']?.toString(),
      startedAt: json['started_at'] != null
          ? DateTime.tryParse(json['started_at'].toString())
          : null,
      lastEndedAt: json['last_ended_at'] != null
          ? DateTime.tryParse(json['last_ended_at'].toString())
          : null,
    );
  }

  String encode() => jsonEncode(toJson());

  static DriverShiftState decode(String? raw) {
    if (raw == null || raw.isEmpty) return const DriverShiftState();
    try {
      final map = jsonDecode(raw);
      if (map is JsonMap) {
        return DriverShiftState.fromJson(map);
      }
    } catch (_) {}
    return const DriverShiftState();
  }
}