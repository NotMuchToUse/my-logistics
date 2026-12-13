typedef JsonMap = Map<String, dynamic>;

class PickupShipmentItem {
  final String publicId;
  final String trackingCode;
  final String recipientName;
  final String recipientPhoneMasked;
  final String recipientAddress;
  final int parcelCount;
  final int chargeableWeightGram;
  final double totalFreightAmount;
  final double codAmount;
  final String paymentMethod;
  final String status;

  const PickupShipmentItem({
    required this.publicId,
    required this.trackingCode,
    required this.recipientName,
    required this.recipientPhoneMasked,
    required this.recipientAddress,
    required this.parcelCount,
    required this.chargeableWeightGram,
    required this.totalFreightAmount,
    required this.codAmount,
    required this.paymentMethod,
    required this.status,
  });

  factory PickupShipmentItem.fromJson(JsonMap json) {
    return PickupShipmentItem(
      publicId: (json['public_id'] ?? '').toString(),
      trackingCode: (json['tracking_code'] ?? '').toString(),
      recipientName: (json['recipient_name'] ?? '').toString(),
      recipientPhoneMasked: (json['recipient_phone_masked'] ?? '').toString(),
      recipientAddress: (json['recipient_address'] ?? '').toString(),
      parcelCount: int.tryParse((json['parcel_count'] ?? 1).toString()) ?? 1,
      chargeableWeightGram:
          int.tryParse((json['chargeable_weight_gram'] ?? 0).toString()) ?? 0,
      totalFreightAmount:
          double.tryParse((json['total_freight_amount'] ?? 0).toString()) ?? 0,
      codAmount: double.tryParse((json['cod_amount'] ?? 0).toString()) ?? 0,
      paymentMethod: (json['payment_method'] ?? 'ngttn').toString(),
      status: (json['status'] ?? 'picked_up').toString(),
    );
  }
}

class DriverPickupRequest {
  final String publicId;
  final String requestCode;
  final int branchId;
  final String? branchCode;
  final String? branchName;
  final String pickupMode;
  final String senderName;
  final String? senderPhone;
  final String senderPhoneMasked;
  final int provinceId;
  final int? districtId;
  final int wardId;
  final String pickupAddress;
  final String fullPickupAddress;
  final int estimatedParcelCount;
  final int estimatedWeightGram;
  final String? note;
  final String status;
  final String? slaDeadlineAt;
  final int minutesRemaining;
  final bool isSlaBreached;
  final bool isSlaWarning;
  final String? failureReason;
  final int shipmentCount;
  final List<PickupShipmentItem> shipments;
  final int version;

  const DriverPickupRequest({
    required this.publicId,
    required this.requestCode,
    required this.branchId,
    this.branchCode,
    this.branchName,
    required this.pickupMode,
    required this.senderName,
    this.senderPhone,
    required this.senderPhoneMasked,
    required this.provinceId,
    this.districtId,
    required this.wardId,
    required this.pickupAddress,
    required this.fullPickupAddress,
    required this.estimatedParcelCount,
    required this.estimatedWeightGram,
    this.note,
    required this.status,
    this.slaDeadlineAt,
    required this.minutesRemaining,
    required this.isSlaBreached,
    required this.isSlaWarning,
    this.failureReason,
    required this.shipmentCount,
    required this.shipments,
    required this.version,
  });

  bool get isAssigned => status == 'assigned';
  bool get isAccepted => status == 'accepted';
  bool get isPickedUp => status == 'picked_up';
  bool get isFailed => status == 'pickup_failed';

  factory DriverPickupRequest.fromJson(JsonMap json) {
    final rawShipments = json['shipments'] is List
        ? (json['shipments'] as List)
            .whereType<JsonMap>()
            .map(PickupShipmentItem.fromJson)
            .toList()
        : <PickupShipmentItem>[];

    return DriverPickupRequest(
      publicId: (json['public_id'] ?? '').toString(),
      requestCode: (json['request_code'] ?? '').toString(),
      branchId: int.tryParse((json['branch_id'] ?? 0).toString()) ?? 0,
      branchCode: json['branch_code']?.toString(),
      branchName: json['branch_name']?.toString(),
      pickupMode: (json['pickup_mode'] ?? 'driver_pickup').toString(),
      senderName: (json['sender_name'] ?? '').toString(),
      senderPhone: json['sender_phone']?.toString(),
      senderPhoneMasked: (json['sender_phone_masked'] ?? '').toString(),
      provinceId: int.tryParse((json['province_id'] ?? 0).toString()) ?? 0,
      districtId: json['district_id'] != null
          ? int.tryParse(json['district_id'].toString())
          : null,
      wardId: int.tryParse((json['ward_id'] ?? 0).toString()) ?? 0,
      pickupAddress: (json['pickup_address'] ?? '').toString(),
      fullPickupAddress:
          (json['full_pickup_address'] ?? json['pickup_address'] ?? '')
              .toString(),
      estimatedParcelCount:
          int.tryParse((json['estimated_parcel_count'] ?? 1).toString()) ?? 1,
      estimatedWeightGram:
          int.tryParse((json['estimated_weight_gram'] ?? 500).toString()) ??
              500,
      note: json['note']?.toString(),
      status: (json['status'] ?? 'assigned').toString(),
      slaDeadlineAt: json['sla_deadline_at']?.toString(),
      minutesRemaining:
          int.tryParse((json['minutes_remaining'] ?? 0).toString()) ?? 0,
      isSlaBreached: json['is_sla_breached'] == true,
      isSlaWarning: json['is_sla_warning'] == true,
      failureReason: json['failure_reason']?.toString(),
      shipmentCount: int.tryParse(
              (json['shipment_count'] ?? rawShipments.length).toString()) ??
          rawShipments.length,
      shipments: rawShipments,
      version: int.tryParse((json['version'] ?? 1).toString()) ?? 1,
    );
  }
}

class LookupOption {
  final int id;
  final String code;
  final String name;
  final int? provinceId;

  const LookupOption({
    required this.id,
    required this.code,
    required this.name,
    this.provinceId,
  });

  factory LookupOption.fromJson(JsonMap json) {
    return LookupOption(
      id: int.tryParse((json['id'] ?? 0).toString()) ?? 0,
      code: (json['code'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      provinceId: json['province_id'] != null
          ? int.tryParse(json['province_id'].toString())
          : null,
    );
  }
}

class QuickCreateBootstrap {
  final List<LookupOption> branches;
  final List<LookupOption> serviceTypes;
  final List<LookupOption> cargoCategories;
  final List<LookupOption> provinces;

  const QuickCreateBootstrap({
    required this.branches,
    required this.serviceTypes,
    required this.cargoCategories,
    required this.provinces,
  });

  factory QuickCreateBootstrap.fromJson(JsonMap json) {
    List<LookupOption> parseList(String key) {
      final raw = json[key];
      if (raw is! List) return const [];
      return raw.whereType<JsonMap>().map(LookupOption.fromJson).toList();
    }

    return QuickCreateBootstrap(
      branches: parseList('branches'),
      serviceTypes: parseList('service_types'),
      cargoCategories: parseList('cargo_categories'),
      provinces: parseList('provinces'),
    );
  }
}

class QuickShipmentPayload {
  final int version;
  final String recipientName;
  final String recipientPhone;
  final String recipientAddress;
  final int recipientProvinceId;
  final int? recipientDistrictId;
  final int recipientWardId;
  final int destinationBranchId;
  final int serviceTypeId;
  final int cargoCategoryId;
  final int parcelCount;
  final int actualWeightGram;
  final double lengthCm;
  final double widthCm;
  final double heightCm;
  final String paymentMethod;
  final double codAmount;
  final double declaredValue;
  final String? parcelDescription;
  final String? whiteReceiptUrl;
  final bool completePickup;

  const QuickShipmentPayload({
    required this.version,
    required this.recipientName,
    required this.recipientPhone,
    required this.recipientAddress,
    required this.recipientProvinceId,
    this.recipientDistrictId,
    required this.recipientWardId,
    required this.destinationBranchId,
    required this.serviceTypeId,
    required this.cargoCategoryId,
    this.parcelCount = 1,
    required this.actualWeightGram,
    this.lengthCm = 20,
    this.widthCm = 15,
    this.heightCm = 10,
    this.paymentMethod = 'ngttn',
    this.codAmount = 0,
    this.declaredValue = 0,
    this.parcelDescription,
    this.whiteReceiptUrl,
    this.completePickup = true,
  });

  JsonMap toJson() => {
        'version': version,
        'recipient_name': recipientName.trim(),
        'recipient_phone': recipientPhone.trim(),
        'recipient_address': recipientAddress.trim(),
        'recipient_province_id': recipientProvinceId,
        'recipient_district_id': recipientDistrictId,
        'recipient_ward_id': recipientWardId,
        'destination_branch_id': destinationBranchId,
        'service_type_id': serviceTypeId,
        'cargo_category_id': cargoCategoryId,
        'parcel_count': parcelCount,
        'actual_weight_gram': actualWeightGram,
        'length_cm': lengthCm,
        'width_cm': widthCm,
        'height_cm': heightCm,
        'payment_method': paymentMethod,
        'cod_amount': codAmount,
        'declared_value': declaredValue,
        'parcel_description': parcelDescription,
        'white_receipt_url': whiteReceiptUrl,
        'complete_pickup': completePickup,
      };
}