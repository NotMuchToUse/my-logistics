import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/linehaul_models.dart';
import 'linehaul_controller.dart';

class LinehaulDetailScreen extends ConsumerStatefulWidget {
  final LinehaulTrip trip;

  const LinehaulDetailScreen({super.key, required this.trip});

  @override
  ConsumerState<LinehaulDetailScreen> createState() =>
      _LinehaulDetailScreenState();
}

class _LinehaulDetailScreenState extends ConsumerState<LinehaulDetailScreen> {
  final _noteCtrl = TextEditingController();
  final _picker = ImagePicker();
  bool _isSubmitting = false;

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleDepart() async {
    setState(() => _isSubmitting = true);
    try {
      final msg = await ref
          .read(linehaulControllerProvider.notifier)
          .confirmDepart(widget.trip.publicId, note: _noteCtrl.text);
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

  Future<void> _handleArrive() async {
    setState(() => _isSubmitting = true);
    try {
      final msg = await ref
          .read(linehaulControllerProvider.notifier)
          .confirmArrive(widget.trip.publicId, note: _noteCtrl.text);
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

  Future<void> _openIncidentSheet() async {
    String incidentType = 'damaged';
    String severity = 'medium';
    final trackingCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    File? evidenceFile;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Báo cáo sự cố dọc đường / Kiện hàng',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: incidentType,
                  decoration: const InputDecoration(labelText: 'Loại sự cố'),
                  items: const [
                    DropdownMenuItem(value: 'damaged', child: Text('Hàng hóa móp méo / hư hỏng')),
                    DropdownMenuItem(value: 'wet_contaminated', child: Text('Hàng bị ướt / nhiễm bẩn')),
                    DropdownMenuItem(value: 'lost', child: Text('Thất lạc / thiếu kiện / rách seal')),
                    DropdownMenuItem(value: 'delayed', child: Text('Sự cố xe / kẹt xe trễ tuyến')),
                    DropdownMenuItem(value: 'other', child: Text('Sự cố vận hành khác')),
                  ],
                  onChanged: (v) {
                    if (v != null) setSheetState(() => incidentType = v);
                  },
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: severity,
                  decoration: const InputDecoration(labelText: 'Mức độ nghiêm trọng'),
                  items: const [
                    DropdownMenuItem(value: 'low', child: Text('Thấp (Low)')),
                    DropdownMenuItem(value: 'medium', child: Text('Trung bình (Medium)')),
                    DropdownMenuItem(value: 'high', child: Text('Cao (High)')),
                    DropdownMenuItem(value: 'critical', child: Text('Nghiêm trọng (Critical)')),
                  ],
                  onChanged: (v) {
                    if (v != null) setSheetState(() => severity = v);
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: trackingCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Mã vận đơn ảnh hưởng (để trống nếu sự cố chung)',
                    hintText: 'Ví dụ: VN2612...',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: descCtrl,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Mô tả chi tiết hiện trường *',
                    hintText: 'Nhập rõ tình trạng hàng hóa / phương tiện...',
                  ),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: () async {
                    final picked = await _picker.pickImage(
                      source: ImageSource.camera,
                      imageQuality: 85,
                    );
                    if (picked != null) {
                      setSheetState(() => evidenceFile = File(picked.path));
                    }
                  },
                  icon: const Icon(LucideIcons.camera, size: 18),
                  label: Text(
                    evidenceFile == null
                        ? 'Chụp ảnh hiện trường / niêm phong'
                        : 'Đã đính kèm 1 ảnh chụp',
                  ),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: AppTheme.danger),
                  onPressed: () async {
                    if (descCtrl.text.trim().length < 5) {
                      ScaffoldMessenger.of(ctx).showSnackBar(
                        const SnackBar(
                          content: Text('Vui lòng mô tả sự cố tối thiểu 5 ký tự.'),
                        ),
                      );
                      return;
                    }
                    Navigator.of(ctx).pop();
                    setState(() => _isSubmitting = true);
                    try {
                      final msg = await ref
                          .read(linehaulControllerProvider.notifier)
                          .submitIncident(
                            receiptPublicId: widget.trip.publicId,
                            trackingCode: trackingCtrl.text,
                            incidentType: incidentType,
                            severity: severity,
                            description: descCtrl.text,
                            evidencePhoto: evidenceFile,
                          );
                      if (!mounted) return;
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(msg),
                          backgroundColor: AppTheme.warning,
                        ),
                      );
                    } catch (e) {
                      if (!mounted) return;
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(e.toString()),
                          backgroundColor: AppTheme.danger,
                        ),
                      );
                    } finally {
                      if (mounted) setState(() => _isSubmitting = false);
                    }
                  },
                  child: const Text('Gửi báo cáo sự cố'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.trip;
    final weightKg = (t.totalWeightGram / 1000).toStringAsFixed(2);

    return Scaffold(
      appBar: AppBar(
        title: Text(t.receiptCode),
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
                      const Icon(LucideIcons.truck, color: AppTheme.accent),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '${t.originWarehouseName} → ${t.targetWarehouseName}',
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text('Biển số xe: ${t.vehiclePlate ?? 'Chưa gán biển số'}'),
                  const SizedBox(height: 4),
                  Text(
                    'Tải trọng chuyến: ${t.totalBags} túi Seal • ${t.totalShipments} vận đơn • $weightKg kg',
                  ),
                  if (t.departedAt != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Xuất bến lúc: ${t.departedAt}',
                      style: const TextStyle(color: AppTheme.accent, fontSize: 12.5),
                    ),
                  ],
                  if (t.arrivedAt != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Cập bến kho đích: ${t.arrivedAt}',
                      style: const TextStyle(color: AppTheme.success, fontSize: 12.5),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Danh sách túi Seal & Vận đơn trên chuyến',
            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          ...t.items.map(
            (item) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: ListTile(
                  leading: Icon(
                    item.isBag ? LucideIcons.package : LucideIcons.fileBox,
                    color: item.isBag ? AppTheme.primary : AppTheme.accent,
                  ),
                  title: Text(
                    item.code,
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  subtitle: Text(item.subtitle),
                  trailing: Text(
                    '${(item.weightGram / 1000).toStringAsFixed(1)} kg',
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: _noteCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Ghi chú bàn giao / niêm phong xe (tùy chọn)',
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (t.isReadyToDepart)
                    FilledButton.icon(
                      onPressed: _isSubmitting ? null : _handleDepart,
                      icon: const Icon(LucideIcons.navigation, size: 18),
                      label: const Text('Xác nhận nhận hàng & Xuất bến'),
                    )
                  else if (t.isInTransit)
                    FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: AppTheme.success),
                      onPressed: _isSubmitting ? null : _handleArrive,
                      icon: const Icon(LucideIcons.checkCircle2, size: 18),
                      label: const Text('Cập bến & Bàn giao kho đích'),
                    ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.danger,
                      side: const BorderSide(color: AppTheme.danger),
                      minimumSize: const Size.fromHeight(46),
                    ),
                    onPressed: _isSubmitting ? null : _openIncidentSheet,
                    icon: const Icon(LucideIcons.shieldAlert, size: 18),
                    label: const Text('Báo cáo sự cố dọc đường'),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}