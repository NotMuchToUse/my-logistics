import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import '../../features/auth_shift/presentation/auth_shift_controller.dart';
import '../offline/offline_db.dart';
import '../offline/offline_sync_service.dart';

class GpsTrackingState {
  final bool isTracking;
  final bool hasPermission;
  final double? latitude;
  final double? longitude;
  final double? speedKmh;
  final DateTime? updatedAt;
  final String? statusMessage;

  const GpsTrackingState({
    this.isTracking = false,
    this.hasPermission = false,
    this.latitude,
    this.longitude,
    this.speedKmh,
    this.updatedAt,
    this.statusMessage,
  });

  GpsTrackingState copyWith({
    bool? isTracking,
    bool? hasPermission,
    double? latitude,
    double? longitude,
    double? speedKmh,
    DateTime? updatedAt,
    String? statusMessage,
  }) {
    return GpsTrackingState(
      isTracking: isTracking ?? this.isTracking,
      hasPermission: hasPermission ?? this.hasPermission,
      latitude: latitude ?? this.latitude,
      longitude: longitude ?? this.longitude,
      speedKmh: speedKmh ?? this.speedKmh,
      updatedAt: updatedAt ?? this.updatedAt,
      statusMessage: statusMessage ?? this.statusMessage,
    );
  }
}

class GpsTrackerController extends Notifier<GpsTrackingState> {
  Timer? _timer;

  @override
  GpsTrackingState build() {
    final shift = ref.watch(shiftControllerProvider);
    ref.onDispose(() {
      _timer?.cancel();
    });

    if (shift.isWorking) {
      Future.microtask(_startTracking);
    } else {
      _timer?.cancel();
      return const GpsTrackingState(
        isTracking: false,
        statusMessage: 'Tạm dừng định vị khi chưa vào ca',
      );
    }

    return stateOrDefault;
  }

  GpsTrackingState get stateOrDefault {
    try {
      return state;
    } catch (_) {
      return const GpsTrackingState(isTracking: true);
    }
  }

  Future<void> _startTracking() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      state = state.copyWith(
        isTracking: false,
        hasPermission: false,
        statusMessage: 'GPS thiết bị đang tắt',
      );
      return;
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }

    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      state = state.copyWith(
        isTracking: false,
        hasPermission: false,
        statusMessage: 'Chưa cấp quyền vị trí cho ứng dụng',
      );
      return;
    }

    state = state.copyWith(
      isTracking: true,
      hasPermission: true,
      statusMessage: 'Đang phát tín hiệu GPS trực tuyến',
    );

    await captureNow();

    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 25), (_) async {
      if (ref.read(shiftControllerProvider).isWorking) {
        await captureNow();
      } else {
        _timer?.cancel();
      }
    });
  }

  Future<void> captureNow({int? shipmentId}) async {
    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );

      final speedKmh = pos.speed >= 0 ? (pos.speed * 3.6) : 0.0;
      final now = DateTime.now();

      state = state.copyWith(
        isTracking: true,
        hasPermission: true,
        latitude: pos.latitude,
        longitude: pos.longitude,
        speedKmh: speedKmh,
        updatedAt: now,
        statusMessage: 'Đã ghi nhận tọa độ lúc ${_fmtTime(now)}',
      );

      await ref.read(offlineSyncProvider.notifier).bufferGpsPoint(
            GpsPointRecord(
              latitude: pos.latitude,
              longitude: pos.longitude,
              accuracy: pos.accuracy,
              speed: speedKmh,
              heading: pos.heading,
              shipmentId: shipmentId,
              recordedAt: now.toIso8601String(),
            ),
          );
    } catch (_) {
      // Bỏ qua nếu thiết bị mất tín hiệu vệ tinh tạm thời trong nhà
    }
  }

  String _fmtTime(DateTime dt) {
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    final s = dt.second.toString().padLeft(2, '0');
    return '$h:$m:$s';
  }
}

final gpsTrackerProvider =
    NotifierProvider<GpsTrackerController, GpsTrackingState>(
  GpsTrackerController.new,
);