import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../features/auth_shift/presentation/auth_shift_controller.dart';
import '../../features/auth_shift/presentation/driver_profile_screen.dart';
import '../../features/auth_shift/presentation/shift_dashboard_screen.dart';
import '../../features/first_mile_pickup/presentation/pickup_list_screen.dart';
import '../../features/last_mile_delivery/presentation/delivery_list_screen.dart';
import '../../features/linehaul_transit/presentation/linehaul_list_screen.dart';
import '../config/app_theme.dart';
import '../offline/offline_sync_service.dart';
import '../services/gps_tracker_service.dart';

class DriverShellScaffold extends ConsumerStatefulWidget {
  const DriverShellScaffold({super.key});

  @override
  ConsumerState<DriverShellScaffold> createState() =>
      _DriverShellScaffoldState();
}

class _DriverShellScaffoldState extends ConsumerState<DriverShellScaffold> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(authControllerProvider).session;
    final syncState = ref.watch(offlineSyncProvider);
    ref.watch(gpsTrackerProvider);

    if (session == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    final tabs = <_NavTab>[
      const _NavTab(
        label: 'Ca làm',
        icon: LucideIcons.clock,
        page: ShiftDashboardScreen(),
      ),
    ];

    if (session.isPickupDeliveryDriver) {
      tabs.add(
        _NavTab(
          label: 'Lấy hàng',
          icon: LucideIcons.packagePlus,
          page: ShiftRequiredGate(
            title: 'Lấy hàng (First-mile)',
            subtitle: 'Lấy hàng First-mile',
            onGoToShift: () => setState(() => _index = 0),
            child: const PickupListScreen(),
          ),
        ),
      );
      tabs.add(
        _NavTab(
          label: 'Giao hàng',
          icon: LucideIcons.packageCheck,
          page: ShiftRequiredGate(
            title: 'Giao hàng (Last-mile)',
            subtitle: 'Giao hàng Last-mile',
            onGoToShift: () => setState(() => _index = 0),
            child: const DeliveryListScreen(),
          ),
        ),
      );
    }

    if (session.isLinehaulDriver) {
      tabs.add(
        _NavTab(
          label: 'Trung chuyển',
          icon: LucideIcons.truck,
          page: ShiftRequiredGate(
            title: 'Trung chuyển (Line-haul)',
            subtitle: 'Trung chuyển Line-haul',
            onGoToShift: () => setState(() => _index = 0),
            child: const LinehaulListScreen(),
          ),
        ),
      );
    }

    tabs.add(
      const _NavTab(
        label: 'Tài khoản',
        icon: LucideIcons.user,
        page: DriverProfileScreen(),
      ),
    );

    final safeIndex = _index >= tabs.length ? 0 : _index;
    final showOfflineBanner = !syncState.isOnline || syncState.pendingActions > 0;

    return Scaffold(
      body: Column(
        children: [
          if (showOfflineBanner)
            Material(
              color: !syncState.isOnline ? AppTheme.danger : AppTheme.warning,
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  child: Row(
                    children: [
                      Icon(
                        !syncState.isOnline
                            ? LucideIcons.wifiOff
                            : LucideIcons.refreshCw,
                        size: 15,
                        color: Colors.white,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          !syncState.isOnline
                              ? 'Đang ngoại tuyến • ${syncState.pendingActions} thao tác chờ đồng bộ'
                              : 'Còn ${syncState.pendingActions} thao tác offline đang đồng bộ...',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      if (syncState.isOnline && !syncState.isSyncing)
                        TextButton(
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            minimumSize: const Size(60, 28),
                          ),
                          onPressed: () =>
                              ref.read(offlineSyncProvider.notifier).syncNow(),
                          child: const Text('Đồng bộ ngay'),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          Expanded(
            child: IndexedStack(
              index: safeIndex,
              children: tabs.map((t) => t.page).toList(),
            ),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: safeIndex,
        onDestinationSelected: (val) => setState(() => _index = val),
        destinations: tabs
            .map(
              (t) => NavigationDestination(
                icon: Icon(t.icon),
                label: t.label,
              ),
            )
            .toList(),
      ),
    );
  }
}

class ShiftRequiredGate extends ConsumerWidget {
  final String title;
  final String subtitle;
  final VoidCallback onGoToShift;
  final Widget? child;

  const ShiftRequiredGate({
    super.key,
    required this.title,
    required this.subtitle,
    required this.onGoToShift,
    this.child,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final shift = ref.watch(shiftControllerProvider);

    if (!shift.isWorking) {
      return Scaffold(
        appBar: AppBar(title: Text(title)),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppTheme.warning.withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    LucideIcons.alertTriangle,
                    size: 32,
                    color: AppTheme.warning,
                  ),
                ),
                const SizedBox(height: 16),
                const Text(
                  'Bạn chưa ở trạng thái Đang trực tuyến',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                Text(
                  'Vui lòng mở ca làm việc (hoặc tiếp tục ca sau giờ nghỉ) để thao tác nghiệp vụ $title.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 13,
                    color: Color(0xFF64748B),
                  ),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: onGoToShift,
                  child: const Text('Đi tới Quản lý ca làm việc'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    if (child != null) return child!;

    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: Color(0xFF475569)),
          ),
        ),
      ),
    );
  }
}

class _NavTab {
  final String label;
  final IconData icon;
  final Widget page;

  const _NavTab({
    required this.label,
    required this.icon,
    required this.page,
  });
}