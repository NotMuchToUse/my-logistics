import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../../auth_shift/presentation/auth_shift_controller.dart';
import '../data/linehaul_models.dart';
import 'linehaul_controller.dart';
import 'linehaul_detail_screen.dart';

class LinehaulListScreen extends ConsumerWidget {
  const LinehaulListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(linehaulControllerProvider);
    final shift = ref.watch(shiftControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Trung chuyển (Line-haul)', style: TextStyle(fontSize: 16)),
            Text(
              shift.vehiclePlate != null
                  ? 'Xe trực ca: ${shift.vehiclePlate}'
                  : 'Tất cả chuyến trung chuyển chi nhánh',
              style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: () => ref.read(linehaulControllerProvider.notifier).load(),
            icon: const Icon(LucideIcons.refreshCw, size: 20),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.read(linehaulControllerProvider.notifier).load(),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (state.isLoading)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (state.errorMessage != null)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    state.errorMessage!,
                    style: const TextStyle(color: AppTheme.danger),
                  ),
                ),
              )
            else if (state.trips.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(
                  child: Text(
                    'Chưa có lệnh xuất kho trung chuyển nào phù hợp.',
                    style: TextStyle(color: Color(0xFF64748B)),
                  ),
                ),
              )
            else
              ...state.trips.map(
                (trip) => Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _TripCard(
                    trip: trip,
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => LinehaulDetailScreen(trip: trip),
                        ),
                      );
                    },
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _TripCard extends StatelessWidget {
  final LinehaulTrip trip;
  final VoidCallback onTap;

  const _TripCard({required this.trip, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final (statusLabel, statusColor) = switch (trip.transitStatus) {
      'arrived' => ('ĐÃ CẬP BẾN', AppTheme.success),
      'in_transit' => ('ĐANG TRUNG CHUYỂN', AppTheme.accent),
      _ => ('CHỜ XUẤT BẾN', AppTheme.warning),
    };

    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text(
                    trip.receiptCode,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.primary,
                    ),
                  ),
                  const Spacer(),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: statusColor.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      statusLabel,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: statusColor,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  const Icon(LucideIcons.mapPin, size: 15, color: Color(0xFF64748B)),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      '${trip.originWarehouseName} → ${trip.targetWarehouseName}',
                      style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                'Xe: ${trip.vehiclePlate ?? 'N/A'} • ${trip.totalBags} túi Seal • ${trip.totalShipments} đơn • ${(trip.totalWeightGram / 1000).toStringAsFixed(1)} kg',
                style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}