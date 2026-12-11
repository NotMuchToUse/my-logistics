import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/offline/offline_sync_service.dart';
import '../../../core/providers/core_providers.dart';
import '../../../core/services/gps_tracker_service.dart';
import '../data/delivery_models.dart';
import '../data/delivery_repository.dart';

final deliveryRepositoryProvider = Provider<DriverDeliveryRepository>((ref) {
  return DriverDeliveryRepository(
    ref.watch(apiClientProvider),
    ref.read(offlineSyncProvider.notifier),
  );
});

class DeliveryListState {
  final bool isLoading;
  final String statusFilter;
  final String searchQuery;
  final DeliveryDashboardData data;
  final String? errorMessage;

  const DeliveryListState({
    this.isLoading = true,
    this.statusFilter = 'all',
    this.searchQuery = '',
    this.data = const DeliveryDashboardData(),
    this.errorMessage,
  });

  DeliveryListState copyWith({
    bool? isLoading,
    String? statusFilter,
    String? searchQuery,
    DeliveryDashboardData? data,
    String? errorMessage,
    bool clearError = false,
  }) {
    return DeliveryListState(
      isLoading: isLoading ?? this.isLoading,
      statusFilter: statusFilter ?? this.statusFilter,
      searchQuery: searchQuery ?? this.searchQuery,
      data: data ?? this.data,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class DeliveryController extends Notifier<DeliveryListState> {
  @override
  DeliveryListState build() {
    Future.microtask(load);
    return const DeliveryListState();
  }

  DriverDeliveryRepository get _repo => ref.read(deliveryRepositoryProvider);

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final res = await _repo.fetchDeliveries(
        status: state.statusFilter,
        search: state.searchQuery,
      );
      state = state.copyWith(isLoading: false, data: res);
    } on AppApiException catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<void> setFilter(String status) async {
    state = state.copyWith(statusFilter: status);
    await load();
  }

  Future<void> setSearch(String query) async {
    state = state.copyWith(searchQuery: query);
    await load();
  }

  Future<void> acknowledgeHandoff(String publicId) async {
    await _repo.acknowledgeHandoff(publicId);
    await load();
  }

  Future<String> submitDelivered({
    required DeliveryShipmentItem shipment,
    required String actualRecipientName,
    String? note,
    File? pinkReceiptPhoto,
  }) async {
    final syncedOnline = await _repo.completeDelivery(
      shipment: shipment,
      actualRecipientName: actualRecipientName,
      note: note,
      pinkReceiptPhoto: pinkReceiptPhoto,
    );

    await ref.read(gpsTrackerProvider.notifier).captureNow(shipmentId: shipment.id);

    if (syncedOnline) {
      await load();
      return 'Đã xác nhận giao thành công & ghi nhận công nợ COD.';
    } else {
      final updatedList = state.data.shipments.map((s) {
        if (s.publicId == shipment.publicId) {
          return s.copyWith(
            status: 'delivered',
            collectedAmount: s.amountToCollect,
            amountToCollect: 0,
            isPendingOfflineSync: true,
          );
        }
        return s;
      }).toList();
      state = state.copyWith(
        data: DeliveryDashboardData(
          summary: state.data.summary,
          handoffReceipts: state.data.handoffReceipts,
          shipments: updatedList,
        ),
      );
      return 'Mất mạng: Đã lưu kết quả giao hàng & ảnh biên lai vào hàng đợi đồng bộ.';
    }
  }

  Future<String> submitFailed({
    required DeliveryShipmentItem shipment,
    required String reason,
    String? note,
  }) async {
    final syncedOnline = await _repo.failDelivery(
      shipment: shipment,
      reason: reason,
      note: note,
    );

    await ref.read(gpsTrackerProvider.notifier).captureNow(shipmentId: shipment.id);

    if (syncedOnline) {
      await load();
      return 'Đã ghi nhận giao hàng thất bại.';
    } else {
      final updatedList = state.data.shipments.map((s) {
        if (s.publicId == shipment.publicId) {
          return s.copyWith(
            status: 'delivery_failed',
            isPendingOfflineSync: true,
          );
        }
        return s;
      }).toList();
      state = state.copyWith(
        data: DeliveryDashboardData(
          summary: state.data.summary,
          handoffReceipts: state.data.handoffReceipts,
          shipments: updatedList,
        ),
      );
      return 'Mất mạng: Đã lưu trạng thái giao thất bại vào hàng đợi đồng bộ.';
    }
  }
}

final deliveryControllerProvider =
    NotifierProvider<DeliveryController, DeliveryListState>(
  DeliveryController.new,
);