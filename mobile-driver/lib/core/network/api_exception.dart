import 'package:dio/dio.dart';

class AppApiException implements Exception {
  final String code;
  final String message;
  final int? statusCode;
  final Map<String, dynamic> details;

  const AppApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.details = const {},
  });

  factory AppApiException.fromDio(DioException error) {
    final status = error.response?.statusCode;
    final data = error.response?.data;

    if (data is Map<String, dynamic>) {
      final err = data['error'];
      if (err is Map<String, dynamic>) {
        final details = err['details'] is Map<String, dynamic>
            ? err['details'] as Map<String, dynamic>
            : <String, dynamic>{};

        String message = (err['message'] ?? 'Yêu cầu thất bại.').toString();
        if (details.isNotEmpty) {
          final firstField = details.values.first;
          if (firstField is List && firstField.isNotEmpty) {
            message = firstField.first.toString();
          }
        }

        return AppApiException(
          code: (err['code'] ?? 'API_ERROR').toString(),
          message: message,
          statusCode: status,
          details: details,
        );
      }
    }

    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.connectionError) {
      return const AppApiException(
        code: 'NETWORK_UNAVAILABLE',
        message: 'Không thể kết nối máy chủ. Kiểm tra mạng 4G/Wi-Fi.',
      );
    }

    return AppApiException(
      code: 'HTTP_${status ?? 500}',
      message: 'Lỗi hệ thống (${status ?? 'không xác định'}).',
      statusCode: status,
    );
  }

  @override
  String toString() => message;
}