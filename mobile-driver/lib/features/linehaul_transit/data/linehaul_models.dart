typedef JsonMap = Map<String, dynamic>;

class LinehaulCargoItem {
  final int id;
  final String itemType;
  final int? shipmentId;
  final int? bagId;
  final String code;
  final String subtitle;
  final int weightGram;
  final String status;

  const LinehaulCargoItem({
    required this.id,
    required this.itemType,
    this.shipmentId,
    this.bagId,
    required this.code,
    required this.subtitle,
    required this.weightGram,
    required this.status,
  });

  bool get isBag => itemType == 'bag';

  factory LinehaulCargoItem.fromJson(JsonMap json) {
    return LinehaulCargoItem(
      id: int.tryParse((json['id'] ?? 0).toString()) ?? 0,
      itemType: (json['item_type'] ?? 'shipment').toString(),
      shipmentId: json['shipment_id'] != null
          ? int.tryParse(json['shipment_id'].toString())
          : null,
      bagId:
          json['bag_id'] != null ? int.tryParse(json['bag_id'].toString()) : null,
      code: (json['code'] ?? '').toString(),
      subtitle: (json['subtitle'] ?? '').toString(),
      weightGram: int.tryParse((json['weight_gram'] ?? 0).toString()) ?? 0,
      status: (json['status'] ?? 'in_transit').toString(),
    );
  }
}

class LinehaulTrip {
  final String publicId;
  final String receiptCode;
  final int originWarehouseId;
  final String? originWarehouseCode;
  final String originWarehouseName;
  final int? targetWarehouseId;
  final String? targetWarehouseCode;
  final String targetWarehouseName;
  final String? vehiclePlate;
  final String? vehicleType;
  final String? partnerName;
  final int totalShipments;
  final int totalBags;
  final int totalWeightGram;
  final String? note;
  final String? confirmedAt;
  final String transitStatus;
  final String? departedAt;
  final String? arrivedAt;
  final int version;
  final List<LinehaulCargoItem> items;

  const LinehaulTrip({
    required this.publicId,
    required this.receiptCode,
    required this.originWarehouseId,
    this.originWarehouseCode,
    required this.originWarehouseName,
    this.targetWarehouseId,
    this.targetWarehouseCode,
    required this.targetWarehouseName,
    this.vehiclePlate,
    this.vehicleType,
    this.partnerName,
    required this.totalShipments,
    required this.totalBags,
    required this.totalWeightGram,
    this.note,
    this.confirmedAt,
    required this.transitStatus,
    this.departedAt,
    this.arrivedAt,
    required this.version,
    required this.items,
  });

  bool get isReadyToDepart => transitStatus == 'ready_to_depart';
  bool get isInTransit => transitStatus == 'in_transit';
  bool get isArrived => transitStatus == 'arrived';

  factory LinehaulTrip.fromJson(JsonMap json) {
    final rawItems = json['items'] is List
        ? (json['items'] as List)
            .whereType<JsonMap>()
            .map(LinehaulCargoItem.fromJson)
            .toList()
        : <LinehaulCargoItem>[];

    return LinehaulTrip(
      publicId: (json['public_id'] ?? '').toString(),
      receiptCode: (json['receipt_code'] ?? '').toString(),
      originWarehouseId:
          int.tryParse((json['origin_warehouse_id'] ?? 0).toString()) ?? 0,
      originWarehouseCode: json['origin_warehouse_code']?.toString(),
      originWarehouseName:
          (json['origin_warehouse_name'] ?? 'Kho xuất').toString(),
      targetWarehouseId: json['target_warehouse_id'] != null
          ? int.tryParse(json['target_warehouse_id'].toString())
          : null,
      targetWarehouseCode: json['target_warehouse_code']?.toString(),
      targetWarehouseName:
          (json['target_warehouse_name'] ?? 'Kho đích').toString(),
      vehiclePlate: json['vehicle_plate']?.toString(),
      vehicleType: json['vehicle_type']?.toString(),
      partnerName: json['partner_name']?.toString(),
      totalShipments:
          int.tryParse((json['total_shipments'] ?? 0).toString()) ?? 0,
      totalBags: int.tryParse((json['total_bags'] ?? 0).toString()) ?? 0,
      totalWeightGram:
          int.tryParse((json['total_weight_gram'] ?? 0).toString()) ?? 0,
      note: json['note']?.toString(),
      confirmedAt: json['confirmed_at']?.toString(),
      transitStatus: (json['transit_status'] ?? 'ready_to_depart').toString(),
      departedAt: json['departed_at']?.toString(),
      arrivedAt: json['arrived_at']?.toString(),
      version: int.tryParse((json['version'] ?? 1).toString()) ?? 1,
      items: rawItems,
    );
  }
}