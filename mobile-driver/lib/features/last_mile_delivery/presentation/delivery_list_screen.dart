import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/delivery_models.dart';
import 'delivery_controller.dart';
import 'delivery_detail_screen.dart';

class DeliveryListScreen extends ConsumerStatefulWidget {
  const DeliveryListScreen({super.key});

  @override
  ConsumerState<DeliveryListScreen> createState() => _DeliveryListScreenState();
}

class _DeliveryListScreenState extends ConsumerState<DeliveryListScreen> {
  final _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  String _formatVnd(double amount) {
    final intVal = amount.round();
    final str = intVal.toString();
    final buf = StringBuffer();
    for (int i = 0; i < str.length; i++) {
      final revIdx = str.length - i;
      buf.write(str[i]);
      if (revIdx > 1 && revIdx % 3 == 1) {
        buf.write('.');
      }
    }
    return '${buf.toString()}đ';
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(deliveryControllerProvider);
    final summary = state.data.summary;
    final handoffs = state.data.handoffReceipts;
    final shipments = state.data.shipments;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Giao hàng (Last-mile)'),
        actions: [
          IconButton(
            onPressed: () => ref.read(deliveryControllerProvider.notifier).load(),
            icon: const Icon(LucideIcons.refreshCw, size: 20),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.read(deliveryControllerProvider.notifier).load(),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Thẻ tổng hợp tiền COD đang giữ & đơn cần giao
            Card(
              color: AppTheme.primary,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'TIỀN COD & CƯỚC ĐANG GIỮ',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            'Cần giao: ${summary.pendingCount} đơn',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _formatVnd(summary.holdingCodAmount),
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Dự kiến thu thêm từ đơn đang giao: ${_formatVnd(summary.expectedCollectAmount)}',
                      style: const TextStyle(fontSize: 12, color: Color(0xFFCBD5E1)),
                    ),
                  ],
                ),
              ),
            ),

            // Phiếu bàn giao xuất kho giao hàng (nếu có phiếu mới chưa xác nhận)
            ...handoffs.where((h) => !h.acknowledged).map(
                  (h) => Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Card(
                      color: const Color(0xFFEFF6FF),
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Row(
                          children: [
                            const Icon(LucideIcons.packageCheck, color: AppTheme.accent),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Phiếu bàn giao ${h.receiptCode}',
                                    style: const TextStyle(fontWeight: FontWeight.w700),
                                  ),
                                  Text(
                                    '${h.warehouseName} • ${h.totalShipments} vận đơn',
                                    style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                                  ),
                                ],
                              ),
                            ),
                            FilledButton(
                              style: FilledButton.styleFrom(
                                minimumSize: const Size(96, 38),
                                backgroundColor: AppTheme.accent,
                              ),
                              onPressed: () async {
                                try {
                                  await ref
                                      .read(deliveryControllerProvider.notifier)
                                      .acknowledgeHandoff(h.publicId);
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text('Đã xác nhận nhận hàng bàn giao từ kho.'),
                                      ),
                                    );
                                  }
                                } catch (e) {
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text(e.toString())),
                                    );
                                  }
                                }
                              },
                              child: const Text('Nhận bàn giao'),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),

            const SizedBox(height: 14),
            TextField(
              controller: _searchCtrl,
              decoration: InputDecoration(
                hintText: 'Tìm mã vận đơn, tên hoặc SĐT người nhận...',
                prefixIcon: const Icon(LucideIcons.search, size: 18),
                suffixIcon: _searchCtrl.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(LucideIcons.x, size: 18),
                        onPressed: () {
                          _searchCtrl.clear();
                          ref.read(deliveryControllerProvider.notifier).setSearch('');
                        },
                      )
                    : null,
              ),
              onSubmitted: (v) =>
                  ref.read(deliveryControllerProvider.notifier).setSearch(v),
            ),
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _FilterChip(
                    label: 'Tất cả (${shipments.length})',
                    selected: state.statusFilter == 'all',
                    onTap: () => ref.read(deliveryControllerProvider.notifier).setFilter('all'),
                  ),
                  const SizedBox(width: 8),
                  _FilterChip(
                    label: 'Đang giao (${summary.pendingCount})',
                    selected: state.statusFilter == 'out_for_delivery',
                    onTap: () => ref
                        .read(deliveryControllerProvider.notifier)
                        .setFilter('out_for_delivery'),
                  ),
                  const SizedBox(width: 8),
                  _FilterChip(
                    label: 'Đã giao (${summary.deliveredCount})',
                    selected: state.statusFilter == 'delivered',
                    onTap: () => ref
                        .read(deliveryControllerProvider.notifier)
                        .setFilter('delivered'),
                  ),
                  const SizedBox(width: 8),
                  _FilterChip(
                    label: 'Thất bại (${summary.failedCount})',
                    selected: state.statusFilter == 'delivery_failed',
                    onTap: () => ref
                        .read(deliveryControllerProvider.notifier)
                        .setFilter('delivery_failed'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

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
            else if (shipments.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 40),
                child: Center(
                  child: Text(
                    'Chưa có vận đơn giao hàng nào được bàn giao.',
                    style: TextStyle(color: Color(0xFF64748B)),
                  ),
                ),
              )
            else
              ...shipments.map(
                (item) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: _DeliveryCard(
                    item: item,
                    formatVnd: _formatVnd,
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => DeliveryDetailScreen(shipment: item),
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

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
    );
  }
}

class _DeliveryCard extends StatelessWidget {
  final DeliveryShipmentItem item;
  final String Function(double) formatVnd;
  final VoidCallback onTap;

  const _DeliveryCard({
    required this.item,
    required this.formatVnd,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final (badgeText, badgeColor) = switch (item.status) {
      'delivered' => (
          item.isPendingOfflineSync ? 'ĐÃ GIAO (CHỜ SYNC)' : 'ĐÃ GIAO',
          AppTheme.success
        ),
      'delivery_failed' => (
          item.isPendingOfflineSync ? 'THẤT BẠI (CHỜ SYNC)' : 'GIAO THẤT BẠI',
          AppTheme.danger
        ),
      _ => ('ĐANG ĐI GIAO', AppTheme.accent),
    };

    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text(
                    item.trackingCode,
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
                      color: badgeColor.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      badgeText,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: badgeColor,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '${item.recipientName} • ${item.recipientPhone ?? item.recipientPhoneMasked}',
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 4),
              Text(
                item.fullRecipientAddress,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
              ),
              const Divider(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    '${item.parcelCount} kiện • ${item.chargeableWeightGram}g',
                    style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                  ),
                  Text(
                    item.status == 'delivered' && item.collectedAmount > 0
                        ? 'Đã thu: ${formatVnd(item.collectedAmount)}'
                        : item.amountToCollect > 0
                            ? 'Thu hộ: ${formatVnd(item.amountToCollect)}'
                            : 'Không thu tiền (0đ)',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: item.status == 'delivered' && item.collectedAmount > 0
                          ? AppTheme.success
                          : item.amountToCollect > 0
                              ? AppTheme.warning
                              : AppTheme.success,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}