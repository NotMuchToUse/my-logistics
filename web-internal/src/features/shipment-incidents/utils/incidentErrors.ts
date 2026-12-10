export class IncidentError extends Error {
  code: string;
  details: Record<string, string[]>;
  constructor(code: string, message: string, details: Record<string, string[]> = {}) {
    super(message); this.code = code; this.details = details;
  }
  get envelope() { return { success: false as const, error: { code: this.code, message: this.message, details: this.details, trace_id: 'ERR-INCIDENT' } }; }
}
const MESSAGES: Record<string, string> = {
  '401_UNAUTHORIZED': 'Phiên đăng nhập đã hết hạn.',
  '403_FORBIDDEN': 'Bạn không có quyền thực hiện thao tác này.',
  '403_BRANCH_SCOPE': 'Phạm vi chi nhánh không hợp lệ hoặc không thuộc quyền truy cập.',
  '404_NOT_FOUND': 'Không tìm thấy hồ sơ.',
  '409_VERSION_CONFLICT': 'Dữ liệu vừa được người khác cập nhật. Tải lại hồ sơ trước khi lưu.',
  '409_IDEMPOTENCY_DUPLICATE': 'Lượt gửi đang xử lý hoặc khóa gửi bị trùng. Chỉ thử lại lượt cũ.',
  '429_TOO_MANY_REQUESTS': 'Thao tác quá nhanh. Vui lòng chờ trước khi thử lại.',
  '500_INTERNAL_ERROR': 'Lỗi máy chủ khi xử lý dữ liệu sự cố. Vui lòng thử lại.',
};
function extractErrorPayload(error: unknown): Record<string, unknown> | null {
  if (typeof error !== 'object' || error === null) return null;
  if ('response' in error && typeof error.response === 'object' && error.response !== null && 'data' in error.response) {
    const data = error.response.data;
    if (typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'object' && data.error !== null) {
      return data.error as Record<string, unknown>;
    }
  }
  if ('error' in error && typeof error.error === 'object' && error.error !== null) {
    return error.error as Record<string, unknown>;
  }
  return null;
}
export function incidentError(error: unknown): IncidentError {
  if (error instanceof IncidentError) return error;
  const value = extractErrorPayload(error);
  if (value && 'code' in value && typeof value.code === 'string') {
    const details: Record<string, string[]> = {};
    if ('details' in value && typeof value.details === 'object' && value.details) {
      for (const [field, messages] of Object.entries(value.details)) {
        if (Array.isArray(messages) && messages.every(v => typeof v === 'string')) details[field] = messages;
      }
    }
    const serverMsg = typeof value.message === 'string' && value.message.trim() ? value.message.trim() : null;
    return new IncidentError(value.code, serverMsg ?? MESSAGES[value.code] ?? 'Không thể thực hiện thao tác. Kiểm tra dữ liệu và thử lại.', details);
  }
  if (error instanceof Error && error.message) {
    return new IncidentError('REQUEST_ERROR', error.message);
  }
  return new IncidentError('OUTCOME_UNKNOWN', 'Mất kết nối hoặc chưa xác định kết quả. Thử lại cùng lượt gửi.');
}