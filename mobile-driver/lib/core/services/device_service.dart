import 'dart:io';
import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

class DeviceMetadata {
  final String deviceId;
  final String deviceName;
  final String platform;

  const DeviceMetadata({
    required this.deviceId,
    required this.deviceName,
    required this.platform,
  });
}

class DeviceService {
  static const _deviceIdKey = 'driver_persistent_device_id';
  final FlutterSecureStorage _storage;
  final DeviceInfoPlugin _deviceInfo;

  DeviceService(this._storage, [DeviceInfoPlugin? deviceInfo])
      : _deviceInfo = deviceInfo ?? DeviceInfoPlugin();

  Future<DeviceMetadata> getMetadata() async {
    String? storedId = await _storage.read(key: _deviceIdKey);
    if (storedId == null || storedId.isEmpty) {
      storedId = const Uuid().v4();
      await _storage.write(key: _deviceIdKey, value: storedId);
    }

    if (Platform.isAndroid) {
      final info = await _deviceInfo.androidInfo;
      return DeviceMetadata(
        deviceId: storedId,
        deviceName: '${info.brand} ${info.model}',
        platform: 'android',
      );
    }

    return DeviceMetadata(
      deviceId: storedId,
      deviceName: 'Unknown Device',
      platform: Platform.operatingSystem,
    );
  }
}