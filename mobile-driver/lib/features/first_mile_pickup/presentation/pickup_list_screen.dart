import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/pickup_models.dart';
import 'pickup_controller.dart';
import 'pickup_detail_screen.dart';

class PickupListScreen extends ConsumerStatefulWidget {
  const PickupListScreen({super.key});

  @override
  ConsumerState<PickupListScreen> createState() => _PickupListScreenState();
}

class _PickupListScreenState extends ConsumerState<PickupListScreen> {
  final _searchCtrl = TextEditingController();

  static const _filters = <(String, String)>[
    ('all', 'Tất cả'),
    ('assigned', 'Chờ nhận'),
    ('accepted', 'Đang lấy'),
    ('picked_up', 'Đã lấy'),
  ];

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _openDetail(DriverPickupRequest item) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => PickupDetailScreen(initialPickup: item),
      ),
    );
    if (mounted) {
      ref.read(pickupListControllerProvider.notifier).loadPickups();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(pickupListControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Lấy hàng (First-mile)',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
        ),
        actions: [
          IconButton(
            onPressed: state.isLoading
                ? null
                : () => ref
                    .read(pickupListControllerProvider.notifier)
                    .loadPickups(),
            icon: const Icon(LucideIcons.refreshCw, size: 18),
          ),
        ],
      ),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Column(
              children: [
                TextField(
                  controller: _searchCtrl,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (val) => ref
                      .read(pickupListControllerProvider.notifier)
                      .loadPickups(searchQuery: val),
                  decoration: InputDecoration(
                    hintText: 'Tìm mã yêu cầu, tên/SĐT người gửi, địa chỉ...',
                    prefixIcon: const Icon(LucideIcons.search, size: 18),
                    suffixIcon: _searchCtrl.text.isNotEmpty
                        ? IconButton(
                            onPressed: () {
                              _searchCtrl.clear();
                              ref
                                  .read(pickupListControllerProvider.notifier)
                                  .loadPickups(searchQuery: '');
                            },
                            icon: const Icon(LucideIcons.xCircle, size: 18),
                          )
                        : null,
                  ),
                ),
                const SizedBox(height: 10),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: _filters.map((f) {
                      final selected = state.statusFilter == f.$1;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(f.$2),
                          selected: selected,
                          onSelected: (_) => ref
                              .read(pickupListControllerProvider.notifier)
                              .loadPickups(statusFilter: f.$1),
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref
                  .read(pickupListControllerProvider.notifier)
                  .loadPickups(),
              child: state.isLoading && state.items.isEmpty
                  ? const Center(child: CircularProgressIndicator())
                  : state.errorMessage != null && state.items.isEmpty
                      ? ListView(
                          padding: const EdgeInsets.all(24),
                          children: [
                            Text(
                              state.errorMessage!,
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: AppTheme.danger),
                            ),
                            const SizedBox(height: 12),
                            FilledButton(
                              onPressed: () => ref
                                  .read(pickupListControllerProvider.notifier)
                                  .loadPickups(),
                              child: const Text('Tải lại'),
                            ),
                          ],
                        )
                      : state.items.isEmpty
                          ? ListView(
                              padding: const EdgeInsets.all(32),
                              children: const [
                                Icon(
                                  LucideIcons.packagePlus,
                                  size: 40,
                                  color: Color(0xFF94A3B8),
                                ),
                                SizedBox(height: 12),
                                Text(
                                  'Chưa có lệnh lấy hàng nào được giao',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            )
                          : ListView.separated(
                              padding: const EdgeInsets.all(16),
                              itemCount: state.items.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 10),
                              itemBuilder: (_, index) {
                                final item = state.items[index];
                                return _PickupCard(
                                  item: item,
                                  isSubmitting: state.isActionSubmitting,
                                  onTap: () => _openDetail(item),
                                  onAccept: () => ref
                                      .read(
                                          pickupListControllerProvider.notifier)
                                      .acceptPickup(item),
                                );
                              },
                            ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PickupCard extends StatelessWidget {
  final DriverPickupRequest item;
  final bool isSubmitting;
  final VoidCallback onTap;
  final VoidCallback onAccept;

  const _PickupCard({
    required this.item,
    required this.isSubmitting,
    required this.onTap,
    required this.onAccept,
  });

  @override
  Widget build(BuildContext context) {
    final (statusLabel, statusColor) = switch (item.status) {
      'assigned' => ('Chờ nhận', AppTheme.warning),
      'accepted' => ('Đang lấy', AppTheme.accent),
      'picked_up' => ('Đã lấy', AppTheme.success),
      'pickup_failed' => ('Thất bại', AppTheme.danger),
      _ => (item.status, const Color(0xFF64748B)),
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
                    item.requestCode,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.primary,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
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
                  const Spacer(),
                  if (item.isSlaBreached)
                    const Text(
                      'QUÁ HẠN SLA',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.danger,
                      ),
                    )
                  else if (item.isSlaWarning)
                    Text(
                      'Còn ${item.minutesRemaining}p',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.warning,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '${item.senderName} • ${item.senderPhone ?? item.senderPhoneMasked}',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 4),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(LucideIcons.mapPin,
                      size: 14, color: Color(0xFF64748B)),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      item.fullPickupAddress,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: Color(0xFF475569),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Text(
                    '~${item.estimatedParcelCount} kiện • ${item.estimatedWeightGram}g',
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xFF64748B),
                    ),
                  ),
                  const Spacer(),
                  if (item.isAssigned)
                    SizedBox(
                      height: 34,
                      child: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: AppTheme.success,
                          minimumSize: const Size(100, 34),
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                        ),
                        onPressed: isSubmitting ? null : onAccept,
                        child: const Text(
                          'Nhận lệnh',
                          style: TextStyle(fontSize: 12),
                        ),
                      ),
                    )
                  else
                    const Icon(
                      LucideIcons.chevronRight,
                      size: 18,
                      color: Color(0xFF94A3B8),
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