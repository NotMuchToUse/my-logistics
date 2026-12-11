import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/offline/offline_sync_service.dart';
import '../../../core/providers/core_providers.dart';
import '../../../core/services/gps_tracker_service.dart';
import '../../auth_shift/presentation/auth_shift_controller.dart';
import '../data/linehaul_models.dart';
import '../data/linehaul_repository.dart';

final linehaulRepositoryProvider = Provider<DriverLinehaulRepository>((ref) {
  return DriverLinehaulRepository(
    ref.watch(apiClientProvider),
    ref.read(offlineSyncProvider.notifier),
  );
});

class LinehaulListState {
  final bool isLoading;
  final List<LinehaulTrip> trips;
  final String? errorMessage;

  const LinehaulListState({
    this.isLoading = true,
    this.trips = const [],
    this.errorMessage,
  });

  LinehaulListState copyWith({
    bool? isLoading,
    List<LinehaulTrip>? trips,
    String? errorMessage,
    bool clearError = false,
  }) {
    return LinehaulListState(
      isLoading: isLoading ?? this.isLoading,
      trips: trips ?? this.trips,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class LinehaulController extends Notifier<LinehaulListState> {
  @override
  LinehaulListState build() {
    Future.microtask(load);
    return const LinehaulListState();
  }

  DriverLinehaulRepository get _repo => ref.read(linehaulRepositoryProvider);

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final plate = ref.read(shiftControllerProvider).vehiclePlate;
      final trips = await _repo.fetchTrips(vehiclePlate: plate);
      state = state.copyWith(isLoading: false, trips: trips);
    } on AppApiException catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<String> confirmDepart(String publicId, {String? note}) async {
    final online = await _repo.departTrip(publicId, note: note);
    await ref.read(gpsTrackerProvider.notifier).captureNow();
    if (online) {
      await load();
      return 'Đã xác nhận nhận hàng & xuất bến trung chuyển.';
    }
    return 'Mất mạng: Đã lưu trạng thái xuất bến vào hàng đợi đồng bộ.';
  }

  Future<String> confirmArrive(String publicId, {String? note}) async {
    final online = await _repo.arriveTrip(publicId, note: note);
    await ref.read(gpsTrackerProvider.notifier).captureNow();
    if (online) {
      await load();
      return 'Đã xác nhận cập bến & bàn giao cho kho đích.';
    }
    return 'Mất mạng: Đã lưu trạng thái cập bến vào hàng đợi đồng bộ.';
  }

  Future<String> submitIncident({
    required String receiptPublicId,
    String? trackingCode,
    required String incidentType,
    required String severity,
    required String description,
    File? evidencePhoto,
  }) async {
    final online = await _repo.reportIncident(
      receiptPublicId: receiptPublicId,
      trackingCode: trackingCode,
      incidentType: incidentType,
      severity: severity,
      description: description,
      evidencePhoto: evidencePhoto,
    );
    await ref.read(gpsTrackerProvider.notifier).captureNow();
    if (online) {
      await load();
      return 'Đã gửi báo cáo sự cố vận hành trung chuyển.';
    }
    return 'Mất mạng: Đã lưu báo cáo sự cố & ảnh vào hàng đợi đồng bộ.';
  }
}

final linehaulControllerProvider =
    NotifierProvider<LinehaulController, LinehaulListState>(
  LinehaulController.new,
);