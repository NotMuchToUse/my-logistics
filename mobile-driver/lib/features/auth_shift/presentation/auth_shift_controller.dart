import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/providers/core_providers.dart';
import '../data/auth_shift_models.dart';
import '../data/auth_shift_repository.dart';

final authShiftRepositoryProvider = Provider<AuthShiftRepository>((ref) {
  return AuthShiftRepository(
    ref.watch(apiClientProvider),
    ref.watch(secureStorageProvider),
    ref.watch(sharedPreferencesProvider),
    ref.watch(deviceServiceProvider),
  );
});

class AuthState {
  final bool isInitializing;
  final bool isSubmitting;
  final AuthSession? session;
  final String? errorMessage;

  const AuthState({
    this.isInitializing = true,
    this.isSubmitting = false,
    this.session,
    this.errorMessage,
  });

  bool get isAuthenticated => session != null;

  AuthState copyWith({
    bool? isInitializing,
    bool? isSubmitting,
    AuthSession? session,
    bool clearSession = false,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AuthState(
      isInitializing: isInitializing ?? this.isInitializing,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      session: clearSession ? null : (session ?? this.session),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    ref.read(apiClientProvider).onUnauthorized = () {
      forceExpireSession();
    };
    Future.microtask(_bootstrap);
    return const AuthState(isInitializing: true);
  }

  AuthShiftRepository get _repo => ref.read(authShiftRepositoryProvider);

  Future<void> _bootstrap() async {
    final cached = await _repo.restoreCachedSession();
    if (cached == null) {
      state = const AuthState(isInitializing: false);
      return;
    }

    state = AuthState(isInitializing: false, session: cached);

    try {
      final fresh = await _repo.refreshMe(cached);
      state = state.copyWith(session: fresh);
    } on AppApiException catch (e) {
      if (e.statusCode == 401) {
        await _repo.clearLocalAuth();
        state = const AuthState(isInitializing: false);
      }
    } catch (_) {
      // Giữ phiên cache nếu đang mất mạng khi mở app
    }
  }

  Future<bool> login(String identifier, String password) async {
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final session = await _repo.login(
        identifier: identifier,
        password: password,
      );
      state = AuthState(isInitializing: false, session: session);
      return true;
    } on AppApiException catch (e) {
      state = state.copyWith(
        isSubmitting: false,
        errorMessage: e.message,
      );
      return false;
    } catch (e) {
      state = state.copyWith(
        isSubmitting: false,
        errorMessage: e.toString(),
      );
      return false;
    }
  }

  Future<void> logout() async {
    final userId = state.session?.user.publicId;
    if (userId != null) {
      await ref.read(shiftControllerProvider.notifier).endShiftOnLogout(userId);
    }
    await _repo.logout();
    state = const AuthState(isInitializing: false);
  }

  Future<void> forceExpireSession() async {
    await _repo.clearLocalAuth();
    state = const AuthState(
      isInitializing: false,
      errorMessage: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    );
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);

class ShiftController extends Notifier<DriverShiftState> {
  @override
  DriverShiftState build() {
    final auth = ref.watch(authControllerProvider);
    final session = auth.session;
    if (session == null) {
      return const DriverShiftState();
    }

    final repo = ref.read(authShiftRepositoryProvider);
    final saved = repo.loadShift(session.user.publicId);

    if ((saved.branchId == null || saved.branchId!.isEmpty) &&
        session.branchScopes.isNotEmpty) {
      final activeId = repo.getActiveBranchId();
      final matched = session.branchScopes.firstWhere(
        (b) => b.branchId == activeId,
        orElse: () => session.branchScopes.first,
      );
      return saved.copyWith(
        branchId: matched.branchId,
        branchName: matched.branchName,
      );
    }

    return saved;
  }

  AuthShiftRepository get _repo => ref.read(authShiftRepositoryProvider);

  Future<void> selectBranch(BranchScope scope) async {
    final userId = ref.read(authControllerProvider).session?.user.publicId;
    if (userId == null) return;

    final updated = state.copyWith(
      branchId: scope.branchId,
      branchName: scope.branchName,
    );
    state = updated;
    await _repo.saveShift(userId, updated);
  }

  Future<void> startShift({String? vehiclePlate}) async {
    final session = ref.read(authControllerProvider).session;
    if (session == null) return;

    final device = await ref.read(deviceServiceProvider).getMetadata();
    final updated = state.copyWith(
      status: ShiftStatus.onDuty,
      vehiclePlate: vehiclePlate?.trim().isEmpty == true
          ? null
          : vehiclePlate?.trim().toUpperCase(),
      deviceId: device.deviceId,
      startedAt: DateTime.now(),
    );
    state = updated;
    await _repo.saveShift(session.user.publicId, updated);
    await _repo.syncShiftStatus(updated);
  }

  Future<void> toggleBreak() async {
    final session = ref.read(authControllerProvider).session;
    if (session == null || !state.hasActiveShift) return;

    final nextStatus = state.status == ShiftStatus.onDuty
        ? ShiftStatus.onBreak
        : ShiftStatus.onDuty;
    final updated = state.copyWith(status: nextStatus);
    state = updated;
    await _repo.saveShift(session.user.publicId, updated);
    await _repo.syncShiftStatus(updated);
  }

  Future<void> endShift() async {
    final session = ref.read(authControllerProvider).session;
    if (session == null) return;

    final updated = state.copyWith(
      status: ShiftStatus.offDuty,
      lastEndedAt: DateTime.now(),
      clearStartedAt: true,
    );
    state = updated;
    await _repo.saveShift(session.user.publicId, updated);
    await _repo.syncShiftStatus(updated);
  }

  Future<void> endShiftOnLogout(String userId) async {
    if (!state.hasActiveShift) return;
    final updated = state.copyWith(
      status: ShiftStatus.offDuty,
      lastEndedAt: DateTime.now(),
      clearStartedAt: true,
    );
    await _repo.saveShift(userId, updated);
  }
}

final shiftControllerProvider =
    NotifierProvider<ShiftController, DriverShiftState>(
  ShiftController.new,
);