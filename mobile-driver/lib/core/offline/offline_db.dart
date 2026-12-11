import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

class OfflineMutationItem {
  final String id;
  final String actionType;
  final String endpoint;
  final Map<String, dynamic> payload;
  final String? localFilePath;
  final String? uploadEndpoint;
  final String? uploadFieldName;
  final String? payloadUrlKey;
  final String status;
  final int retryCount;
  final String? lastError;
  final String createdAt;

  const OfflineMutationItem({
    required this.id,
    required this.actionType,
    required this.endpoint,
    required this.payload,
    this.localFilePath,
    this.uploadEndpoint,
    this.uploadFieldName,
    this.payloadUrlKey,
    this.status = 'pending',
    this.retryCount = 0,
    this.lastError,
    required this.createdAt,
  });
}

class GpsPointRecord {
  final int? id;
  final double latitude;
  final double longitude;
  final double? accuracy;
  final double? speed;
  final double? heading;
  final int? shipmentId;
  final String recordedAt;

  const GpsPointRecord({
    this.id,
    required this.latitude,
    required this.longitude,
    this.accuracy,
    this.speed,
    this.heading,
    this.shipmentId,
    required this.recordedAt,
  });

  Map<String, dynamic> toApiJson() => {
        'latitude': latitude,
        'longitude': longitude,
        if (accuracy != null) 'accuracy': accuracy,
        if (speed != null) 'speed': speed,
        if (heading != null) 'heading': heading,
        if (shipmentId != null) 'shipment_id': shipmentId,
        'recorded_at': recordedAt,
      };
}

class OfflineDatabase {
  static Database? _db;

  static Future<Database> instance() async {
    if (_db != null) return _db!;
    final dbPath = await getDatabasesPath();
    final fullPath = p.join(dbPath, 'my_logistics_driver_v1.db');

    _db = await openDatabase(
      fullPath,
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE offline_sync_queue (
            id TEXT PRIMARY KEY,
            action_type TEXT NOT NULL,
            endpoint TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            local_file_path TEXT,
            upload_endpoint TEXT,
            upload_field_name TEXT,
            payload_url_key TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            retry_count INTEGER NOT NULL DEFAULT 0,
            last_error TEXT,
            created_at TEXT NOT NULL
          )
        ''');

        await db.execute('''
          CREATE TABLE gps_buffer (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            accuracy REAL,
            speed REAL,
            heading REAL,
            shipment_id INTEGER,
            recorded_at TEXT NOT NULL
          )
        ''');
      },
    );

    return _db!;
  }
}