import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../core/config/app_theme.dart';
import '../data/pickup_models.dart';
import 'pickup_controller.dart';

class QuickCreateShipmentScreen extends ConsumerStatefulWidget {
  final DriverPickupRequest pickup;

  const QuickCreateShipmentScreen({super.key, required this.pickup});

  @override
  ConsumerState<QuickCreateShipmentScreen> createState() =>
      _QuickCreateShipmentScreenState();
}

class _QuickCreateShipmentScreenState
    extends ConsumerState<QuickCreateShipmentScreen> {
  final _formKey = GlobalKey<FormState>();
  final _recipientNameCtrl = TextEditingController();
  final _recipientPhoneCtrl = TextEditingController();
  final _recipientAddressCtrl = TextEditingController();
  final _weightCtrl = TextEditingController();
  final _parcelCountCtrl = TextEditingController(text: '1');
  final _lengthCtrl = TextEditingController(text: '20');
  final _widthCtrl = TextEditingController(text: '15');
  final _heightCtrl = TextEditingController(text: '10');
  final _codCtrl = TextEditingController(text: '0');
  final _declaredCtrl = TextEditingController(text: '0');
  final _descCtrl = TextEditingController();

  QuickCreateBootstrap? _bootstrap;
  bool _loadingBootstrap = true;
  String? _bootstrapError;

  int? _selectedProvinceId;
  int? _selectedDistrictId;
  int? _selectedWardId;
  int? _selectedDestBranchId;
  int? _selectedServiceTypeId;
  int? _selectedCargoCategoryId;
  String _paymentMethod = 'ngttn';
  bool _completePickupAfter = true;

  List<LookupOption> _districts = const [];
  List<LookupOption> _wards = const [];
  bool _loadingGeo = false;

  File? _whiteReceiptFile;
  final ImagePicker _picker = ImagePicker();

  @override
  void initState() {
    super.initState();
    _weightCtrl.text = widget.pickup.estimatedWeightGram.toString();
    _parcelCountCtrl.text = widget.pickup.estimatedParcelCount.toString();
    _loadBootstrap();
  }

  @override
  void dispose() {
    _recipientNameCtrl.dispose();
    _recipientPhoneCtrl.dispose();
    _recipientAddressCtrl.dispose();
    _weightCtrl.dispose();
    _parcelCountCtrl.dispose();
    _lengthCtrl.dispose();
    _widthCtrl.dispose();
    _heightCtrl.dispose();
    _codCtrl.dispose();
    _declaredCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadBootstrap() async {
    setState(() {
      _loadingBootstrap = true;
      _bootstrapError = null;
    });
    try {
      final data = await ref
          .read(driverPickupRepositoryProvider)
          .fetchQuickCreateBootstrap();
      if (!mounted) return;
      setState(() {
        _bootstrap = data;
        _loadingBootstrap = false;
        if (data.serviceTypes.isNotEmpty) {
          _selectedServiceTypeId = data.serviceTypes.first.id;
        }
        if (data.cargoCategories.isNotEmpty) {
          _selectedCargoCategoryId = data.cargoCategories.first.id;
        }
        if (data.branches.isNotEmpty) {
          _selectedDestBranchId = data.branches.first.id;
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loadingBootstrap = false;
        _bootstrapError = e.toString();
      });
    }
  }

  Future<void> _onProvinceChanged(int? provinceId) async {
    if (provinceId == null) return;
    setState(() {
      _selectedProvinceId = provinceId;
      _selectedDistrictId = null;
      _selectedWardId = null;
      _districts = const [];
      _wards = const [];
      _loadingGeo = true;

      final branches = _bootstrap?.branches ?? const [];
      final matchedBranch = branches.where((b) => b.provinceId == provinceId);
      if (matchedBranch.isNotEmpty) {
        _selectedDestBranchId = matchedBranch.first.id;
      }
    });

    try {
      final list = await ref
          .read(driverPickupRepositoryProvider)
          .fetchDistricts(provinceId);
      if (!mounted) return;
      setState(() {
        _districts = list;
        _loadingGeo = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingGeo = false);
    }
  }

  Future<void> _onDistrictChanged(int? districtId) async {
    if (districtId == null) return;
    setState(() {
      _selectedDistrictId = districtId;
      _selectedWardId = null;
      _wards = const [];
      _loadingGeo = true;
    });

    try {
      final list = await ref
          .read(driverPickupRepositoryProvider)
          .fetchWards(districtId);
      if (!mounted) return;
      setState(() {
        _wards = list;
        _loadingGeo = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingGeo = false);
    }
  }

  Future<void> _pickWhiteReceipt(ImageSource source) async {
    final picked = await _picker.pickImage(
      source: source,
      maxWidth: 1600,
      imageQuality: 85,
    );
    if (picked != null && mounted) {
      setState(() {
        _whiteReceiptFile = File(picked.path);
      });
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_selectedProvinceId == null ||
        _selectedDistrictId == null ||
        _selectedWardId == null ||
        _selectedDestBranchId == null ||
        _selectedServiceTypeId == null ||
        _selectedCargoCategoryId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Vui lòng chọn đầy đủ địa giới hành chính, bưu cục đích và dịch vụ.'),
        ),
      );
      return;
    }

    final payload = QuickShipmentPayload(
      version: widget.pickup.version,
      recipientName: _recipientNameCtrl.text,
      recipientPhone: _recipientPhoneCtrl.text,
      recipientAddress: _recipientAddressCtrl.text,
      recipientProvinceId: _selectedProvinceId!,
      recipientDistrictId: _selectedDistrictId!,
      recipientWardId: _selectedWardId!,
      destinationBranchId: _selectedDestBranchId!,
      serviceTypeId: _selectedServiceTypeId!,
      cargoCategoryId: _selectedCargoCategoryId!,
      parcelCount: int.tryParse(_parcelCountCtrl.text.trim()) ?? 1,
      actualWeightGram: int.tryParse(_weightCtrl.text.trim()) ?? 500,
      lengthCm: double.tryParse(_lengthCtrl.text.trim()) ?? 20,
      widthCm: double.tryParse(_widthCtrl.text.trim()) ?? 15,
      heightCm: double.tryParse(_heightCtrl.text.trim()) ?? 10,
      paymentMethod: _paymentMethod,
      codAmount: double.tryParse(_codCtrl.text.trim()) ?? 0,
      declaredValue: double.tryParse(_declaredCtrl.text.trim()) ?? 0,
      parcelDescription: _descCtrl.text.trim().isEmpty ? null : _descCtrl.text.trim(),
      completePickup: _completePickupAfter,
    );

    final updated = await ref
        .read(pickupListControllerProvider.notifier)
        .submitQuickShipment(
          pickupPublicId: widget.pickup.publicId,
          payload: payload,
          receiptImage: _whiteReceiptFile,
        );

    if (!mounted) return;
    if (updated != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Tạo vận đơn nhanh thành công!'),
          backgroundColor: AppTheme.success,
        ),
      );
      Navigator.of(context).pop(updated);
    } else {
      final err = ref.read(pickupListControllerProvider).errorMessage;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(err ?? 'Không thể tạo vận đơn nhanh.'),
          backgroundColor: AppTheme.danger,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final isSubmitting = ref.watch(
      pickupListControllerProvider.select((s) => s.isActionSubmitting),
    );

    return Scaffold(
      appBar: AppBar(
        title: Text('Tạo đơn nhanh • ${widget.pickup.requestCode}'),
      ),
      body: _loadingBootstrap
          ? const Center(child: CircularProgressIndicator())
          : _bootstrapError != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_bootstrapError!, textAlign: TextAlign.center),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: _loadBootstrap,
                          child: const Text('Thử lại'),
                        ),
                      ],
                    ),
                  ),
                )
              : Form(
                  key: _formKey,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      // 1. Người gửi (tự điền từ lệnh lấy hàng)
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                '1. Thông tin người gửi (Khóa theo lệnh)',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.primary,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                '${widget.pickup.senderName} • ${widget.pickup.senderPhone ?? widget.pickup.senderPhoneMasked}',
                                style: const TextStyle(fontWeight: FontWeight.w600),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                widget.pickup.fullPickupAddress,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // 2. Người nhận
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                '2. Thông tin người nhận',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.primary,
                                ),
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _recipientNameCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Họ tên người nhận *',
                                ),
                                validator: (v) => v == null || v.trim().isEmpty
                                    ? 'Nhập tên người nhận'
                                    : null,
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _recipientPhoneCtrl,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'Số điện thoại người nhận *',
                                ),
                                validator: (v) => v == null || v.trim().length < 9
                                    ? 'Nhập SĐT hợp lệ'
                                    : null,
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<int>(
                                initialValue: _selectedProvinceId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Tỉnh / Thành phố nhận *',
                                ),
                                items: (_bootstrap?.provinces ?? const [])
                                    .map(
                                      (p) => DropdownMenuItem(
                                        value: p.id,
                                        child: Text(p.name),
                                      ),
                                    )
                                    .toList(),
                                onChanged: _onProvinceChanged,
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<int>(
                                initialValue: _selectedDistrictId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Quận / Huyện nhận *',
                                ),
                                items: _districts
                                    .map(
                                      (d) => DropdownMenuItem(
                                        value: d.id,
                                        child: Text(d.name),
                                      ),
                                    )
                                    .toList(),
                                onChanged: _loadingGeo ? null : _onDistrictChanged,
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<int>(
                                initialValue: _selectedWardId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Phường / Xã nhận *',
                                ),
                                items: _wards
                                    .map(
                                      (w) => DropdownMenuItem(
                                        value: w.id,
                                        child: Text(w.name),
                                      ),
                                    )
                                    .toList(),
                                onChanged: _loadingGeo
                                    ? null
                                    : (val) => setState(() => _selectedWardId = val),
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _recipientAddressCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Số nhà, tên đường nhận *',
                                ),
                                validator: (v) => v == null || v.trim().isEmpty
                                    ? 'Nhập địa chỉ nhận chi tiết'
                                    : null,
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // 3. Hàng hóa, cước & COD
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                '3. Dịch vụ, trọng lượng & Thu hộ COD',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.primary,
                                ),
                              ),
                              const SizedBox(height: 12),
                              DropdownButtonFormField<int>(
                                initialValue: _selectedDestBranchId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Bưu cục / Chi nhánh đích *',
                                ),
                                items: (_bootstrap?.branches ?? const [])
                                    .map(
                                      (b) => DropdownMenuItem(
                                        value: b.id,
                                        child: Text('${b.code} - ${b.name}'),
                                      ),
                                    )
                                    .toList(),
                                onChanged: (val) =>
                                    setState(() => _selectedDestBranchId = val),
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<int>(
                                initialValue: _selectedServiceTypeId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Dịch vụ vận chuyển *',
                                ),
                                items: (_bootstrap?.serviceTypes ?? const [])
                                    .map(
                                      (s) => DropdownMenuItem(
                                        value: s.id,
                                        child: Text(s.name),
                                      ),
                                    )
                                    .toList(),
                                onChanged: (val) =>
                                    setState(() => _selectedServiceTypeId = val),
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<int>(
                                initialValue: _selectedCargoCategoryId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Loại hàng hóa *',
                                ),
                                items: (_bootstrap?.cargoCategories ?? const [])
                                    .map(
                                      (c) => DropdownMenuItem(
                                        value: c.id,
                                        child: Text(c.name),
                                      ),
                                    )
                                    .toList(),
                                onChanged: (val) =>
                                    setState(() => _selectedCargoCategoryId = val),
                              ),
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  Expanded(
                                    child: TextFormField(
                                      controller: _weightCtrl,
                                      keyboardType: TextInputType.number,
                                      decoration: const InputDecoration(
                                        labelText: 'Trọng lượng (gram) *',
                                      ),
                                      validator: (v) {
                                        final n = int.tryParse(v ?? '');
                                        return n == null || n < 1
                                            ? 'Nhập gram > 0'
                                            : null;
                                      },
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: TextFormField(
                                      controller: _parcelCountCtrl,
                                      keyboardType: TextInputType.number,
                                      decoration: const InputDecoration(
                                        labelText: 'Số kiện',
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  Expanded(
                                    child: TextFormField(
                                      controller: _lengthCtrl,
                                      keyboardType: TextInputType.number,
                                      decoration: const InputDecoration(
                                        labelText: 'Dài (cm)',
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: TextFormField(
                                      controller: _widthCtrl,
                                      keyboardType: TextInputType.number,
                                      decoration: const InputDecoration(
                                        labelText: 'Rộng (cm)',
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: TextFormField(
                                      controller: _heightCtrl,
                                      keyboardType: TextInputType.number,
                                      decoration: const InputDecoration(
                                        labelText: 'Cao (cm)',
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<String>(
                                initialValue: _paymentMethod,
                                decoration: const InputDecoration(
                                  labelText: 'Hình thức thanh toán cước',
                                ),
                                items: const [
                                  DropdownMenuItem(
                                    value: 'ngttn',
                                    child: Text('NGTTN - Người nhận thanh toán'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'ngtts',
                                    child: Text('NGTTS - Người gửi thanh toán'),
                                  ),
                                ],
                                onChanged: (val) {
                                  if (val != null) {
                                    setState(() => _paymentMethod = val);
                                  }
                                },
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _codCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(
                                  labelText: 'Tiền thu hộ COD (VNĐ)',
                                ),
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _descCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Tên hàng / Ghi chú kiện hàng',
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // 4. Chụp biên lai trắng
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                '4. Chụp biên lai trắng (Xác nhận nhận hàng)',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.primary,
                                ),
                              ),
                              const SizedBox(height: 8),
                              if (_whiteReceiptFile != null) ...[
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(10),
                                  child: Image.file(
                                    _whiteReceiptFile!,
                                    height: 180,
                                    width: double.infinity,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                                const SizedBox(height: 10),
                              ],
                              Row(
                                children: [
                                  Expanded(
                                    child: OutlinedButton.icon(
                                      onPressed: isSubmitting
                                          ? null
                                          : () => _pickWhiteReceipt(
                                              ImageSource.camera),
                                      icon: const Icon(LucideIcons.camera,
                                          size: 18),
                                      label: const Text('Chụp ảnh'),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: OutlinedButton.icon(
                                      onPressed: isSubmitting
                                          ? null
                                          : () => _pickWhiteReceipt(
                                              ImageSource.gallery),
                                      icon: const Icon(LucideIcons.image,
                                          size: 18),
                                      label: const Text('Thư viện'),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              CheckboxListTile(
                                contentPadding: EdgeInsets.zero,
                                value: _completePickupAfter,
                                onChanged: (val) => setState(
                                    () => _completePickupAfter = val ?? true),
                                title: const Text(
                                  'Chốt hoàn tất lệnh lấy hàng ngay sau khi tạo đơn',
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                subtitle: const Text(
                                  'Bỏ chọn nếu khách gửi nhiều vận đơn khác nhau trong cùng 1 lần lấy.',
                                  style: TextStyle(fontSize: 12),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: AppTheme.success,
                        ),
                        onPressed: isSubmitting ? null : _submit,
                        icon: isSubmitting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(LucideIcons.checkCircle2, size: 18),
                        label: Text(
                          isSubmitting
                              ? 'Đang tạo đơn & tải biên lai...'
                              : 'Xác nhận tạo vận đơn nhanh',
                        ),
                      ),
                      const SizedBox(height: 24),
                    ],
                  ),
                ),
    );
  }
}