import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/delivery_models.dart';
import 'delivery_controller.dart';

class DeliveryDetailScreen extends ConsumerStatefulWidget {
  final DeliveryShipmentItem shipment;

  const DeliveryDetailScreen({super.key, required this.shipment});

  @override
  ConsumerState<DeliveryDetailScreen> createState() =>
      _DeliveryDetailScreenState();
}

class _DeliveryDetailScreenState extends ConsumerState<DeliveryDetailScreen> {
  final _receiverCtrl = TextEditingController();
  final _noteCtrl = TextEditingController();
  final _picker = ImagePicker();
  File? _pinkReceiptFile;
  bool _isSubmitting = false;

  static const List<String> _failReasons = [
    'Người nhận không nghe máy / thuê bao',
    'Khách hẹn giao lại vào khung giờ khác',
    'Sai hoặc thiếu địa chỉ giao hàng',
    'Người nhận từ chối nhận hàng / không đặt hàng',
    'Không liên hệ được người nhận sau nhiều lần gọi',
  ];

  @override
  void initState() {
    super.initState();
    _receiverCtrl.text = widget.shipment.recipientName;
  }

  @override
  void dispose() {
    _receiverCtrl.dispose();
    _noteCtrl.dispose();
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

  Future<void> _pickPinkReceipt(ImageSource source) async {
    final picked = await _picker.pickImage(source: source, imageQuality: 85);
    if (picked != null && mounted) {
      setState(() {
        _pinkReceiptFile = File(picked.path);
      });
    }
  }

  Future<void> _handleConfirmDelivered() async {
    if (_receiverCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vui lòng nhập tên người nhận thực tế.')),
      );
      return;
    }

    setState(() => _isSubmitting = true);
    try {
      final msg = await ref.read(deliveryControllerProvider.notifier).submitDelivered(
            shipment: widget.shipment,
            actualRecipientName: _receiverCtrl.text,
            note: _noteCtrl.text,
            pinkReceiptPhoto: _pinkReceiptFile,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(msg), backgroundColor: AppTheme.success),
      );
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString()), backgroundColor: AppTheme.danger),
      );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _openFailDialog() async {
    String selectedReason = _failReasons.first;
    final customNoteCtrl = TextEditingController();

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          title: const Text('Báo giao hàng thất bại'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Chọn lý do không giao được hàng:',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                ..._failReasons.map(
                  (r) => RadioListTile<String>(
                    value: r,
                    groupValue: selectedReason,
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    title: Text(r, style: const TextStyle(fontSize: 13)),
                    onChanged: (val) {
                      if (val != null) {
                        setModalState(() => selectedReason = val);
                      }
                    },
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: customNoteCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: 'Ghi chú hiện trường (tùy chọn)',
                    hintText: 'Ví dụ: Đã gọi 3 cuộc lúc 14h20...',
                  ),
                ),
              ],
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
                minimumSize: const Size(120, 42),
              ),
              onPressed: () => Navigator.of(ctx).pop(true),
              child: const Text('Xác nhận thất bại'),
            ),
          ],
        ),
      ),
    );

    if (confirmed == true) {
      setState(() => _isSubmitting = true);
      try {
        final msg = await ref.read(deliveryControllerProvider.notifier).submitFailed(
              shipment: widget.shipment,
              reason: selectedReason,
              note: customNoteCtrl.text,
            );
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(msg), backgroundColor: AppTheme.warning),
        );
        Navigator.of(context).pop();
      } catch (e) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString()), backgroundColor: AppTheme.danger),
        );
      } finally {
        if (mounted) setState(() => _isSubmitting = false);
      }
    }
    customNoteCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.shipment;
    final phoneDisplay = s.recipientPhone ?? s.recipientPhoneMasked;

    return Scaffold(
      appBar: AppBar(
        title: Text(s.trackingCode),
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
                      const Icon(LucideIcons.userCheck, size: 18, color: AppTheme.accent),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          s.recipientName,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      if (s.isPriority)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: AppTheme.danger.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: const Text(
                            'ƯU TIÊN',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.danger,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  InkWell(
                    onTap: () {
                      Clipboard.setData(ClipboardData(text: phoneDisplay));
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text('Đã sao chép SĐT: $phoneDisplay')),
                      );
                    },
                    child: Row(
                      children: [
                        const Icon(LucideIcons.phone, size: 16, color: AppTheme.success),
                        const SizedBox(width: 8),
                        Text(
                          phoneDisplay,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.accent,
                          ),
                        ),
                        const SizedBox(width: 6),
                        const Text(
                          '(Chạm để sao chép)',
                          style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(LucideIcons.mapPin, size: 16, color: Color(0xFF64748B)),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          s.fullRecipientAddress,
                          style: const TextStyle(fontSize: 13.5, height: 1.4),
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 24),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('Số kiện: ${s.parcelCount} kiện'),
                      Text('Khối lượng: ${s.chargeableWeightGram}g'),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            color: s.amountToCollect > 0
                ? const Color(0xFFFFFBEB)
                : const Color(0xFFF0FDF4),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Icon(
                    LucideIcons.banknote,
                    size: 26,
                    color: s.amountToCollect > 0 ? AppTheme.warning : AppTheme.success,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'TỔNG TIỀN CẦN THU KHI GIAO',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF64748B),
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          _formatVnd(s.isDelivered ? s.collectedAmount : s.amountToCollect),
                          style: TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: s.amountToCollect > 0
                                ? AppTheme.warning
                                : AppTheme.success,
                          ),
                        ),
                        Text(
                          'COD: ${_formatVnd(s.codAmount)} • Cước (${s.paymentMethod.toUpperCase()}): ${_formatVnd(s.totalFreightAmount)}',
                          style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (s.isOutForDelivery) ...[
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Xác nhận giao hàng & Biên lai hồng',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _receiverCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Tên người nhận thực tế *',
                        prefixIcon: Icon(LucideIcons.user, size: 18),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _noteCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Ghi chú giao hàng (tùy chọn)',
                        hintText: 'Ví dụ: Giao tại bảo vệ, đã thu đủ tiền mặt...',
                      ),
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'Ảnh chụp biên lai hồng / chữ ký nhận hàng:',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    if (_pinkReceiptFile != null)
                      Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(12),
                            child: Image.file(
                              _pinkReceiptFile!,
                              height: 180,
                              width: double.infinity,
                              fit: BoxFit.cover,
                            ),
                          ),
                          Positioned(
                            top: 8,
                            right: 8,
                            child: IconButton.filled(
                              style: IconButton.styleFrom(backgroundColor: Colors.black54),
                              onPressed: () => setState(() => _pinkReceiptFile = null),
                              icon: const Icon(LucideIcons.x, size: 18),
                            ),
                          ),
                        ],
                      )
                    else
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () => _pickPinkReceipt(ImageSource.camera),
                              icon: const Icon(LucideIcons.camera, size: 18),
                              label: const Text('Chụp biên lai'),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () => _pickPinkReceipt(ImageSource.gallery),
                              icon: const Icon(LucideIcons.image, size: 18),
                              label: const Text('Chọn từ máy'),
                            ),
                          ),
                        ],
                      ),
                    const SizedBox(height: 20),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: AppTheme.success),
                      onPressed: _isSubmitting ? null : _handleConfirmDelivered,
                      icon: _isSubmitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(LucideIcons.checkCircle2, size: 18),
                      label: const Text('Hoàn tất giao hàng & Thu tiền'),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppTheme.danger,
                        side: const BorderSide(color: AppTheme.danger),
                        minimumSize: const Size.fromHeight(46),
                      ),
                      onPressed: _isSubmitting ? null : _openFailDialog,
                      icon: const Icon(LucideIcons.xCircle, size: 18),
                      label: const Text('Báo giao thất bại'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}