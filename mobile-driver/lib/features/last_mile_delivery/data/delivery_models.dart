typedef JsonMap = Map<String, dynamic>;

class DeliverySummary {
  final int pendingCount;
  final int deliveredCount;
  final int failedCount;
  final double expectedCollectAmount;
  final double holdingCodAmount;

  const DeliverySummary({
    this.pendingCount = 0,
    this.deliveredCount = 0,
    this.failedCount = 0,
    this.expectedCollectAmount = 0,
    this.holdingCodAmount = 0,
  });

  factory DeliverySummary.fromJson(JsonMap json) {
    return DeliverySummary(
      pendingCount: int.tryParse((json['pending_count'] ?? 0).toString()) ?? 0,
      deliveredCount:
          int.tryParse((json['delivered_count'] ?? 0).toString()) ?? 0,
      failedCount: int.tryParse((json['failed_count'] ?? 0).toString()) ?? 0,
      expectedCollectAmount:
          double.tryParse((json['expected_collect_amount'] ?? 0).toString()) ??
              0,
      holdingCodAmount:
          double.tryParse((json['holding_cod_amount'] ?? 0).toString()) ?? 0,
    );
  }
}

class DeliveryHandoffReceipt {
  final String publicId;
  final String receiptCode;
  final String warehouseCode;
  final String warehouseName;
  final int totalShipments;
  final String? confirmedAt;
  final bool acknowledged;

  const DeliveryHandoffReceipt({
    required this.publicId,
    required this.receiptCode,
    required this.warehouseCode,
    required this.warehouseName,
    required this.totalShipments,
    this.confirmedAt,
    required this.acknowledged,
  });

  factory DeliveryHandoffReceipt.fromJson(JsonMap json) {
    return DeliveryHandoffReceipt(
      publicId: (json['public_id'] ?? '').toString(),
      receiptCode: (json['receipt_code'] ?? '').toString(),
      warehouseCode: (json['warehouse_code'] ?? '').toString(),
      warehouseName: (json['warehouse_name'] ?? '').toString(),
      totalShipments:
          int.tryParse((json['total_shipments'] ?? 0).toString()) ?? 0,
      confirmedAt: json['confirmed_at']?.toString(),
      acknowledged: json['acknowledged'] == true,
    );
  }
}

class DeliveryShipmentItem {
  final int id;
  final String publicId;
  final String trackingCode;
  final String recipientName;
  final String? recipientPhone;
  final String recipientPhoneMasked;
  final String recipientAddress;
  final String fullRecipientAddress;
  final int parcelCount;
  final int chargeableWeightGram;
  final String paymentMethod;
  final double totalFreightAmount;
  final double codAmount;
  final double amountToCollect;
  final double collectedAmount;
  final bool isPriority;
  final String status;
  final int version;
  final bool isPendingOfflineSync;

  const DeliveryShipmentItem({
    required this.id,
    required this.publicId,
    required this.trackingCode,
    required this.recipientName,
    this.recipientPhone,
    required this.recipientPhoneMasked,
    required this.recipientAddress,
    required this.fullRecipientAddress,
    required this.parcelCount,
    required this.chargeableWeightGram,
    required this.paymentMethod,
    required this.totalFreightAmount,
    required this.codAmount,
    required this.amountToCollect,
    required this.collectedAmount,
    required this.isPriority,
    required this.status,
    required this.version,
    this.isPendingOfflineSync = false,
  });

  bool get isOutForDelivery => status == 'out_for_delivery';
  bool get isDelivered => status == 'delivered';
  bool get isFailed => status == 'delivery_failed';

  DeliveryShipmentItem copyWith({
    String? status,
    double? collectedAmount,
    double? amountToCollect,
    int? version,
    bool? isPendingOfflineSync,
  }) {
    return DeliveryShipmentItem(
      id: id,
      publicId: publicId,
      trackingCode: trackingCode,
      recipientName: recipientName,
      recipientPhone: recipientPhone,
      recipientPhoneMasked: recipientPhoneMasked,
      recipientAddress: recipientAddress,
      fullRecipientAddress: fullRecipientAddress,
      parcelCount: parcelCount,
      chargeableWeightGram: chargeableWeightGram,
      paymentMethod: paymentMethod,
      totalFreightAmount: totalFreightAmount,
      codAmount: codAmount,
      amountToCollect: amountToCollect ?? this.amountToCollect,
      collectedAmount: collectedAmount ?? this.collectedAmount,
      isPriority: isPriority,
      status: status ?? this.status,
      version: version ?? this.version,
      isPendingOfflineSync: isPendingOfflineSync ?? this.isPendingOfflineSync,
    );
  }

  factory DeliveryShipmentItem.fromJson(JsonMap json) {
    return DeliveryShipmentItem(
      id: int.tryParse((json['id'] ?? 0).toString()) ?? 0,
      publicId: (json['public_id'] ?? '').toString(),
      trackingCode: (json['tracking_code'] ?? '').toString(),
      recipientName: (json['recipient_name'] ?? '').toString(),
      recipientPhone: json['recipient_phone']?.toString(),
      recipientPhoneMasked: (json['recipient_phone_masked'] ?? '').toString(),
      recipientAddress: (json['recipient_address'] ?? '').toString(),
      fullRecipientAddress:
          (json['full_recipient_address'] ?? json['recipient_address'] ?? '')
              .toString(),
      parcelCount: int.tryParse((json['parcel_count'] ?? 1).toString()) ?? 1,
      chargeableWeightGram:
          int.tryParse((json['chargeable_weight_gram'] ?? 0).toString()) ?? 0,
      paymentMethod: (json['payment_method'] ?? 'ngtts').toString(),
      totalFreightAmount:
          double.tryParse((json['total_freight_amount'] ?? 0).toString()) ?? 0,
      codAmount: double.tryParse((json['cod_amount'] ?? 0).toString()) ?? 0,
      amountToCollect:
          double.tryParse((json['amount_to_collect'] ?? 0).toString()) ?? 0,
      collectedAmount:
          double.tryParse((json['collected_amount'] ?? 0).toString()) ?? 0,
      isPriority: json['is_priority'] == true,
      status: (json['status'] ?? 'out_for_delivery').toString(),
      version: int.tryParse((json['version'] ?? 1).toString()) ?? 1,
    );
  }
}

class DeliveryDashboardData {
  final DeliverySummary summary;
  final List<DeliveryHandoffReceipt> handoffReceipts;
  final List<DeliveryShipmentItem> shipments;

  const DeliveryDashboardData({
    this.summary = const DeliverySummary(),
    this.handoffReceipts = const [],
    this.shipments = const [],
  });

  factory DeliveryDashboardData.fromJson(JsonMap json) {
    final handoffs = json['handoff_receipts'] is List
        ? (json['handoff_receipts'] as List)
            .whereType<JsonMap>()
            .map(DeliveryHandoffReceipt.fromJson)
            .toList()
        : <DeliveryHandoffReceipt>[];
    final items = json['shipments'] is List
        ? (json['shipments'] as List)
            .whereType<JsonMap>()
            .map(DeliveryShipmentItem.fromJson)
            .toList()
        : <DeliveryShipmentItem>[];

    return DeliveryDashboardData(
      summary: DeliverySummary.fromJson(
        (json['summary'] as JsonMap?) ?? const {},
      ),
      handoffReceipts: handoffs,
      shipments: items,
    );
  }
}