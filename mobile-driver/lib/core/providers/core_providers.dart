import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../network/api_client.dart';
import '../services/device_service.dart';

final sharedPreferencesProvider = Provider<SharedPreferences>((ref) {
  throw UnimplementedError('SharedPreferences must be overridden in main()');
});

final secureStorageProvider = Provider<FlutterSecureStorage>((ref) {
  return const FlutterSecureStorage();
});

final deviceServiceProvider = Provider<DeviceService>((ref) {
  return DeviceService(ref.watch(secureStorageProvider));
});

final deviceMetadataProvider = FutureProvider<DeviceMetadata>((ref) {
  return ref.watch(deviceServiceProvider).getMetadata();
});

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(
    ref.watch(secureStorageProvider),
    ref.watch(sharedPreferencesProvider),
    ref.watch(deviceServiceProvider),
  );
});