import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/pickup_models.dart';
import 'pickup_controller.dart';
import 'quick_create_shipment_screen.dart';

class PickupDetailScreen extends ConsumerStatefulWidget {
  final DriverPickupRequest initialPickup;

  const PickupDetailScreen({super.key, required this.initialPickup});

  @override
  ConsumerState<PickupDetailScreen> createState() => _PickupDetailScreenState();
}

class _PickupDetailScreenState extends ConsumerState<PickupDetailScreen> {
  late DriverPickupRequest _pickup;
  bool _loadingDetail = false;
  final ImagePicker _picker = ImagePicker();

  @override
  void initState() {
    super.initState();
    _pickup = widget.initialPickup;
    _refreshDetail();
  }

  Future<void> _refreshDetail() async {
    setState(() => _loadingDetail = true);
    try {
      final fresh = await ref
          .read(driverPickupRepositoryProvider)
          .fetchPickupDetail(_pickup.publicId);
      if (!mounted) return;
      setState(() {
        _pickup = fresh;
        _loadingDetail = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingDetail = false);
    }
  }

  Future<void> _handleAccept() async {
    final updated = await ref
        .read(pickupListControllerProvider.notifier)
        .acceptPickup(_pickup);
    if (!mounted) return;
    if (updated != null) {
      setState(() => _pickup = updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đã nhận lệnh lấy hàng. Di chuyển đến điểm gửi!'),
          backgroundColor: AppTheme.success,
        ),
      );
    }
  }

  Future<void> _handleRejectOrFail() async {
    final reasonCtrl = TextEditingController();
    final isAssigned = _pickup.isAssigned;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(isAssigned ? 'Từ chối lệnh lấy hàng?' : 'Báo lấy hàng thất bại?'),
        content: TextField(
          controller: reasonCtrl,
          maxLines: 3,
          decoration: const InputDecoration(
            hintText: 'Nhập lý do chi tiết (tối thiểu 5 ký tự)...',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Hủy'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppTheme.danger,
              minimumSize: const Size(110, 40),
            ),
            onPressed: () {
              if (reasonCtrl.text.trim().length < 5) return;
              Navigator.of(ctx).pop(true);
            },
            child: const Text('Xác nhận'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      final ok = await ref
          .read(pickupListControllerProvider.notifier)
          .rejectOrFailPickup(
            item: _pickup,
            reason: reasonCtrl.text.trim(),
          );
      if (!mounted) return;
      if (ok) {
        Navigator.of(context).pop();
      }
    }
    reasonCtrl.dispose();
  }

  Future<void> _openQuickCreate() async {
    final updated = await Navigator.of(context).push<DriverPickupRequest>(
      MaterialPageRoute(
        builder: (_) => QuickCreateShipmentScreen(pickup: _pickup),
      ),
    );
    if (updated != null && mounted) {
      setState(() => _pickup = updated);
    }
  }

  Future<void> _handleCompleteWithWhiteReceipt() async {
    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      maxWidth: 1600,
      imageQuality: 85,
    );
    if (picked == null || !mounted) return;

    final updated = await ref
        .read(pickupListControllerProvider.notifier)
        .completePickupWithReceipt(
          item: _pickup,
          receiptImage: File(picked.path),
        );
    if (!mounted) return;
    if (updated != null) {
      setState(() => _pickup = updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đã lưu biên lai trắng và hoàn tất lấy hàng!'),
          backgroundColor: AppTheme.success,
        ),
      );
    } else {
      final err = ref.read(pickupListControllerProvider).errorMessage;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(err ?? 'Không thể hoàn tất lấy hàng.'),
          backgroundColor: AppTheme.danger,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final isSubmitting = ref.watch(
      pickupListControllerProvider.select((s) => s.isActionSubmitting),
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(_pickup.requestCode),
        actions: [
          IconButton(
            onPressed: _loadingDetail ? null : _refreshDetail,
            icon: const Icon(LucideIcons.refreshCw, size: 18),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      _StatusChip(status: _pickup.status),
                      const Spacer(),
                      if (_pickup.slaDeadlineAt != null)
                        Text(
                          'Hạn SLA: ${_pickup.slaDeadlineAt}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: _pickup.isSlaBreached
                                ? AppTheme.danger
                                : const Color(0xFF475569),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Text(
                    _pickup.senderName,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  InkWell(
                    onTap: () {
                      final phone =
                          _pickup.senderPhone ?? _pickup.senderPhoneMasked;
                      Clipboard.setData(ClipboardData(text: phone));
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text('Đã sao chép SĐT: $phone')),
                      );
                    },
                    child: Row(
                      children: [
                        const Icon(LucideIcons.phone,
                            size: 15, color: AppTheme.accent),
                        const SizedBox(width: 6),
                        Text(
                          _pickup.senderPhone ?? _pickup.senderPhoneMasked,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.accent,
                          ),
                        ),
                        const SizedBox(width: 6),
                        const Text(
                          '(Chạm để sao chép)',
                          style: TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(LucideIcons.mapPin,
                          size: 16, color: Color(0xFF64748B)),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          _pickup.fullPickupAddress,
                          style: const TextStyle(fontSize: 14),
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 24),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Dự kiến: ${_pickup.estimatedParcelCount} kiện',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                      Expanded(
                        child: Text(
                          'Khối lượng: ${_pickup.estimatedWeightGram} g',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                  if (_pickup.note != null && _pickup.note!.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        'Ghi chú: ${_pickup.note}',
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          // Danh sách vận đơn đã tạo thuộc lệnh lấy hàng này
          Text(
            'Vận đơn thuộc lệnh (${_pickup.shipments.length})',
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          if (_pickup.shipments.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Text(
                  'Chưa có vận đơn nào gắn với yêu cầu lấy hàng này. Bấm "Tạo đơn nhanh" để lập phiếu gửi tại chỗ.',
                  style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                ),
              ),
            )
          else
            ..._pickup.shipments.map(
              (s) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    leading: const Icon(LucideIcons.packageCheck,
                        color: AppTheme.success),
                    title: Text(
                      s.trackingCode,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      '${s.recipientName} (${s.recipientPhoneMasked})\n'
                      '${s.chargeableWeightGram}g • Cước: ${s.totalFreightAmount.toStringAsFixed(0)}đ • COD: ${s.codAmount.toStringAsFixed(0)}đ',
                    ),
                    isThreeLine: true,
                  ),
                ),
              ),
            ),

          const SizedBox(height: 18),

          // Khu vực nút hành động theo State Machine
          if (_pickup.isAssigned) ...[
            FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: AppTheme.success),
              onPressed: isSubmitting ? null : _handleAccept,
              icon: const Icon(LucideIcons.checkCircle2, size: 18),
              label: const Text('Nhận lệnh lấy hàng'),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.danger,
                minimumSize: const Size.fromHeight(48),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              onPressed: isSubmitting ? null : _handleRejectOrFail,
              icon: const Icon(LucideIcons.xCircle, size: 18),
              label: const Text('Từ chối lệnh'),
            ),
          ] else if (_pickup.isAccepted) ...[
            FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: AppTheme.accent),
              onPressed: isSubmitting ? null : _openQuickCreate,
              icon: const Icon(LucideIcons.plus, size: 18),
              label: const Text('Tạo đơn nhanh & Chụp biên lai trắng'),
            ),
            if (_pickup.shipments.isNotEmpty) ...[
              const SizedBox(height: 10),
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: AppTheme.success),
                onPressed:
                    isSubmitting ? null : _handleCompleteWithWhiteReceipt,
                icon: const Icon(LucideIcons.camera, size: 18),
                label: const Text('Chụp biên lai trắng & Hoàn tất lấy hàng'),
              ),
            ],
            const SizedBox(height: 10),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.danger,
                minimumSize: const Size.fromHeight(48),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              onPressed: isSubmitting ? null : _handleRejectOrFail,
              icon: const Icon(LucideIcons.alertTriangle, size: 18),
              label: const Text('Báo lấy hàng thất bại'),
            ),
          ],
          const SizedBox(height: 24),
        ],
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  final String status;
  const _StatusChip({required this.status});

  @override
  Widget build(BuildContext context) {
    final (label, color) = switch (status) {
      'assigned' => ('Chờ nhận lệnh', AppTheme.warning),
      'accepted' => ('Đang đi lấy', AppTheme.accent),
      'picked_up' => ('Đã lấy hàng', AppTheme.success),
      'pickup_failed' => ('Lấy thất bại', AppTheme.danger),
      _ => (status, const Color(0xFF64748B)),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}