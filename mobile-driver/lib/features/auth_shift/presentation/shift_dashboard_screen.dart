import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/auth_shift_models.dart';
import 'auth_shift_controller.dart';

class ShiftDashboardScreen extends ConsumerStatefulWidget {
  const ShiftDashboardScreen({super.key});

  @override
  ConsumerState<ShiftDashboardScreen> createState() =>
      _ShiftDashboardScreenState();
}

class _ShiftDashboardScreenState extends ConsumerState<ShiftDashboardScreen> {
  final _plateCtrl = TextEditingController();
  Timer? _ticker;
  Duration _elapsed = Duration.zero;

  @override
  void initState() {
    super.initState();
    _syncElapsed();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _syncElapsed());
  }

  void _syncElapsed() {
    if (!mounted) return;
    final shift = ref.read(shiftControllerProvider);
    setState(() {
      if (shift.hasActiveShift && shift.startedAt != null) {
        _elapsed = DateTime.now().difference(shift.startedAt!);
      } else {
        _elapsed = Duration.zero;
      }
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _plateCtrl.dispose();
    super.dispose();
  }

  String _formatDuration(Duration d) {
    final hours = d.inHours.toString().padLeft(2, '0');
    final minutes = (d.inMinutes % 60).toString().padLeft(2, '0');
    final seconds = (d.inSeconds % 60).toString().padLeft(2, '0');
    return '$hours:$minutes:$seconds';
  }

  Future<void> _confirmEndShift() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Kết thúc ca làm việc?'),
        content: Text(
          'Thời gian hoạt động ca hiện tại: ${_formatDuration(_elapsed)}. '
          'Sau khi kết thúc ca, bạn sẽ ngừng nhận lệnh điều phối mới.',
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
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Chốt ca'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      await ref.read(shiftControllerProvider.notifier).endShift();
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    final shift = ref.watch(shiftControllerProvider);
    final session = auth.session!;

    if (_plateCtrl.text.isEmpty && shift.vehiclePlate != null) {
      _plateCtrl.text = shift.vehiclePlate!;
    }

    final statusColor = switch (shift.status) {
      ShiftStatus.onDuty => AppTheme.success,
      ShiftStatus.onBreak => AppTheme.warning,
      ShiftStatus.offDuty => const Color(0xFF64748B),
    };

    final statusLabel = switch (shift.status) {
      ShiftStatus.onDuty => 'ĐANG TRỰC TUYẾN • SẴN SÀNG NHẬN LỆNH',
      ShiftStatus.onBreak => 'TẠM NGHỈ GIỮA CA',
      ShiftStatus.offDuty => 'CHƯA VÀO CA LÀM VIỆC',
    };

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              session.user.fullName,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
            ),
            Text(
              session.isLinehaulDriver
                  ? 'Tài xế Trung chuyển (Line-haul)'
                  : 'Tài xế Lấy / Giao hàng',
              style: const TextStyle(
                fontSize: 12,
                color: Color(0xFF64748B),
                fontWeight: FontWeight.w400,
              ),
            ),
          ],
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: statusColor.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          LucideIcons.radio,
                          size: 14,
                          color: statusColor,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          statusLabel,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: statusColor,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      const Icon(
                        LucideIcons.clock,
                        size: 20,
                        color: AppTheme.primary,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _formatDuration(_elapsed),
                        style: const TextStyle(
                          fontSize: 30,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1,
                          color: AppTheme.primary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  if (session.branchScopes.isNotEmpty) ...[
                    const Text(
                      'Chi nhánh / Bưu cục hoạt động',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF475569),
                      ),
                    ),
                    const SizedBox(height: 6),
                    DropdownButtonFormField<String>(
                      initialValue: session.branchScopes
                              .any((b) => b.branchId == shift.branchId)
                          ? shift.branchId
                          : session.branchScopes.first.branchId,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        prefixIcon: Icon(LucideIcons.building2, size: 18),
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 14,
                        ),
                      ),
                      selectedItemBuilder: (context) => session.branchScopes
                          .map(
                            (b) => Align(
                              alignment: Alignment.centerLeft,
                              child: Text(
                                '${b.branchCode} - ${b.branchName}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w500,
                                  color: AppTheme.primary,
                                ),
                              ),
                            ),
                          )
                          .toList(),
                      items: session.branchScopes
                          .map(
                            (b) => DropdownMenuItem<String>(
                              value: b.branchId,
                              child: Text(
                                '${b.branchCode} - ${b.branchName}',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 13.5),
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: shift.hasActiveShift
                          ? null
                          : (val) {
                              if (val == null) return;
                              final picked = session.branchScopes.firstWhere(
                                (b) => b.branchId == val,
                              );
                              ref
                                  .read(shiftControllerProvider.notifier)
                                  .selectBranch(picked);
                            },
                    ),
                    const SizedBox(height: 14),
                  ],
                  TextFormField(
                    controller: _plateCtrl,
                    enabled: !shift.hasActiveShift,
                    textCapitalization: TextCapitalization.characters,
                    decoration: const InputDecoration(
                      labelText: 'Biển số xe (tùy chọn)',
                      hintText: 'VD: 65B1-123.45 hoặc 65C-098.12',
                      prefixIcon: Icon(LucideIcons.truck, size: 18),
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (!shift.hasActiveShift)
                    FilledButton.icon(
                      style: FilledButton.styleFrom(
                        backgroundColor: AppTheme.success,
                      ),
                      onPressed: () {
                        ref
                            .read(shiftControllerProvider.notifier)
                            .startShift(vehiclePlate: _plateCtrl.text);
                      },
                      icon: const Icon(LucideIcons.play, size: 18),
                      label: const Text('Bắt đầu ca làm việc'),
                    )
                  else
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size.fromHeight(48),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            onPressed: () {
                              ref
                                  .read(shiftControllerProvider.notifier)
                                  .toggleBreak();
                            },
                            icon: Icon(
                              shift.status == ShiftStatus.onDuty
                                  ? LucideIcons.pause
                                  : LucideIcons.play,
                              size: 18,
                            ),
                            label: Text(
                              shift.status == ShiftStatus.onDuty
                                  ? 'Tạm nghỉ'
                                  : 'Tiếp tục ca',
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: FilledButton.icon(
                            style: FilledButton.styleFrom(
                              backgroundColor: AppTheme.danger,
                            ),
                            onPressed: _confirmEndShift,
                            icon: const Icon(LucideIcons.square, size: 18),
                            label: const Text('Kết thúc ca'),
                          ),
                        ),
                      ],
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Thông tin phiên điều phối',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.primary,
                    ),
                  ),
                  const SizedBox(height: 12),
                  _InfoRow(
                    label: 'Mã nhân viên',
                    value: session.user.employeeCode ?? session.user.publicId,
                  ),
                  _InfoRow(
                    label: 'Chi nhánh hiệu lực',
                    value: shift.branchName ?? 'Mặc định theo tài khoản',
                  ),
                  _InfoRow(
                    label: 'Phương tiện',
                    value: shift.vehiclePlate ?? 'Chưa khai báo',
                  ),
                  _InfoRow(
                    label: 'Quyền hệ thống',
                    value: '${session.permissions.length} quyền được cấp',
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

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;

  const _InfoRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)),
          ),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppTheme.primary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}