import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_config.dart';
import '../../../core/config/app_theme.dart';
import '../../../core/providers/core_providers.dart';
import 'auth_shift_controller.dart';

class DriverProfileScreen extends ConsumerWidget {
  const DriverProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authControllerProvider).session!;
    final deviceAsync = ref.watch(deviceMetadataProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Tài khoản & Thiết bị')),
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
                      const CircleAvatar(
                        radius: 24,
                        backgroundColor: AppTheme.primary,
                        child: Icon(LucideIcons.user, color: Colors.white),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              session.user.fullName,
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              session.user.email,
                              style: const TextStyle(
                                fontSize: 13,
                                color: Color(0xFF64748B),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 24),
                  Text(
                    'Số điện thoại: ${session.user.phoneMasked}',
                    style: const TextStyle(fontSize: 13),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Vai trò: ${session.roles.join(', ')}',
                    style: const TextStyle(fontSize: 13),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: deviceAsync.when(
                data: (meta) => Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(
                          LucideIcons.shieldCheck,
                          size: 18,
                          color: AppTheme.success,
                        ),
                        SizedBox(width: 8),
                        Text(
                          'Thiết bị đã định danh',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text('Tên máy: ${meta.deviceName}'),
                    const SizedBox(height: 4),
                    Text('Device ID: ${meta.deviceId}'),
                    const SizedBox(height: 4),
                    const Text(
                      'API Server: ${AppConfig.baseUrl}',
                      style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                    ),
                  ],
                ),
                loading: () => const Text('Đang tải thông tin thiết bị...'),
                error: (_, _) => const Text('Lỗi đọc thiết bị'),
              ),
            ),
          ),
          const SizedBox(height: 24),
          FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: AppTheme.danger),
            onPressed: () {
              ref.read(authControllerProvider.notifier).logout();
            },
            icon: const Icon(LucideIcons.logOut, size: 18),
            label: const Text('Đăng xuất khỏi thiết bị'),
          ),
        ],
      ),
    );
  }
}