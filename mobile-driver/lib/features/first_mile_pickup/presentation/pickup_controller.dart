import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/providers/core_providers.dart';
import '../../auth_shift/presentation/auth_shift_controller.dart';
import '../data/pickup_models.dart';
import '../data/pickup_repository.dart';

final driverPickupRepositoryProvider = Provider<DriverPickupRepository>((ref) {
  return DriverPickupRepository(ref.watch(apiClientProvider));
});

class PickupListState {
  final bool isLoading;
  final bool isActionSubmitting;
  final String statusFilter;
  final String searchQuery;
  final List<DriverPickupRequest> items;
  final String? errorMessage;

  const PickupListState({
    this.isLoading = false,
    this.isActionSubmitting = false,
    this.statusFilter = 'all',
    this.searchQuery = '',
    this.items = const [],
    this.errorMessage,
  });

  PickupListState copyWith({
    bool? isLoading,
    bool? isActionSubmitting,
    String? statusFilter,
    String? searchQuery,
    List<DriverPickupRequest>? items,
    String? errorMessage,
    bool clearError = false,
  }) {
    return PickupListState(
      isLoading: isLoading ?? this.isLoading,
      isActionSubmitting: isActionSubmitting ?? this.isActionSubmitting,
      statusFilter: statusFilter ?? this.statusFilter,
      searchQuery: searchQuery ?? this.searchQuery,
      items: items ?? this.items,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class PickupListController extends Notifier<PickupListState> {
  @override
  PickupListState build() {
    ref.watch(shiftControllerProvider.select((s) => s.branchId));
    Future.microtask(() => loadPickups());
    return const PickupListState(isLoading: true);
  }

  DriverPickupRepository get _repo => ref.read(driverPickupRepositoryProvider);

  Future<void> loadPickups({String? statusFilter, String? searchQuery}) async {
    final nextStatus = statusFilter ?? state.statusFilter;
    final nextSearch = searchQuery ?? state.searchQuery;
    state = state.copyWith(
      isLoading: true,
      statusFilter: nextStatus,
      searchQuery: nextSearch,
      clearError: true,
    );

    try {
      final list = await _repo.fetchAssignedPickups(
        status: nextStatus,
        search: nextSearch,
      );
      state = state.copyWith(isLoading: false, items: list);
    } on AppApiException catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<DriverPickupRequest?> acceptPickup(DriverPickupRequest item) async {
    state = state.copyWith(isActionSubmitting: true, clearError: true);
    try {
      final updated = await _repo.acceptPickup(item.publicId, item.version);
      state = state.copyWith(isActionSubmitting: false);
      await loadPickups();
      return updated;
    } on AppApiException catch (e) {
      state = state.copyWith(isActionSubmitting: false, errorMessage: e.message);
      return null;
    }
  }

  Future<bool> rejectOrFailPickup({
    required DriverPickupRequest item,
    required String reason,
  }) async {
    state = state.copyWith(isActionSubmitting: true, clearError: true);
    try {
      await _repo.rejectOrFailPickup(
        publicId: item.publicId,
        version: item.version,
        reason: reason,
      );
      state = state.copyWith(isActionSubmitting: false);
      await loadPickups();
      return true;
    } on AppApiException catch (e) {
      state = state.copyWith(isActionSubmitting: false, errorMessage: e.message);
      return false;
    }
  }

  Future<DriverPickupRequest?> submitQuickShipment({
    required String pickupPublicId,
    required QuickShipmentPayload payload,
    File? receiptImage,
  }) async {
    state = state.copyWith(isActionSubmitting: true, clearError: true);
    try {
      String? receiptUrl = payload.whiteReceiptUrl;
      if (receiptImage != null) {
        receiptUrl = await _repo.uploadWhiteReceipt(pickupPublicId, receiptImage);
      }

      final finalPayload = QuickShipmentPayload(
        version: payload.version,
        recipientName: payload.recipientName,
        recipientPhone: payload.recipientPhone,
        recipientAddress: payload.recipientAddress,
        recipientProvinceId: payload.recipientProvinceId,
        recipientDistrictId: payload.recipientDistrictId,
        recipientWardId: payload.recipientWardId,
        destinationBranchId: payload.destinationBranchId,
        serviceTypeId: payload.serviceTypeId,
        cargoCategoryId: payload.cargoCategoryId,
        parcelCount: payload.parcelCount,
        actualWeightGram: payload.actualWeightGram,
        lengthCm: payload.lengthCm,
        widthCm: payload.widthCm,
        heightCm: payload.heightCm,
        paymentMethod: payload.paymentMethod,
        codAmount: payload.codAmount,
        declaredValue: payload.declaredValue,
        parcelDescription: payload.parcelDescription,
        whiteReceiptUrl: receiptUrl,
        completePickup: payload.completePickup,
      );

      final updatedPickup = await _repo.createQuickShipment(
        pickupPublicId: pickupPublicId,
        payload: finalPayload,
      );
      state = state.copyWith(isActionSubmitting: false);
      await loadPickups();
      return updatedPickup;
    } on AppApiException catch (e) {
      state = state.copyWith(isActionSubmitting: false, errorMessage: e.message);
      return null;
    }
  }

  Future<DriverPickupRequest?> completePickupWithReceipt({
    required DriverPickupRequest item,
    File? receiptImage,
    String? note,
  }) async {
    state = state.copyWith(isActionSubmitting: true, clearError: true);
    try {
      String? receiptUrl;
      if (receiptImage != null) {
        receiptUrl = await _repo.uploadWhiteReceipt(item.publicId, receiptImage);
      }
      final updated = await _repo.completePickup(
        publicId: item.publicId,
        version: item.version,
        whiteReceiptUrl: receiptUrl,
        note: note,
      );
      state = state.copyWith(isActionSubmitting: false);
      await loadPickups();
      return updated;
    } on AppApiException catch (e) {
      state = state.copyWith(isActionSubmitting: false, errorMessage: e.message);
      return null;
    }
  }
}

final pickupListControllerProvider =
    NotifierProvider<PickupListController, PickupListState>(
  PickupListController.new,
);