import type { ApiErrorCode, ApiErrorResponse } from "@/types/api.types";

export interface ApiClientError extends ApiErrorResponse {
  status?: number;
  networkError?: boolean;
}

const ERROR_CODES: readonly ApiErrorCode[] = [
  "400_BAD_REQUEST",
  "401_UNAUTHORIZED",
  "403_FORBIDDEN",
  "403_BRANCH_SCOPE",
  "404_NOT_FOUND",
  "409_VERSION_CONFLICT",
  "409_IDEMPOTENCY_DUPLICATE",
  "422_VALIDATION_ERROR",
  "429_TOO_MANY_REQUESTS",
  "500_INTERNAL_ERROR",
];

const STATUS_ERROR_CODES: Record<number, ApiErrorCode> = {
  400: "400_BAD_REQUEST",
  401: "401_UNAUTHORIZED",
  403: "403_FORBIDDEN",
  404: "404_NOT_FOUND",
  409: "409_VERSION_CONFLICT",
  422: "422_VALIDATION_ERROR",
  429: "429_TOO_MANY_REQUESTS",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && ERROR_CODES.some((code) => code === value);
}

function normalizeDetails(value: unknown): Record<string, string[]> | undefined {
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value).flatMap(([field, messages]) => {
    const values = Array.isArray(messages) ? messages : [messages];
    const strings = values.filter(
      (message): message is string => typeof message === "string",
    );
    return strings.length > 0 ? [[field, strings] as const] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function defaultErrorMessage(code: ApiErrorCode): string {
  switch (code) {
    case "401_UNAUTHORIZED":
      return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
    case "403_BRANCH_SCOPE":
      return "Bạn không có quyền truy cập phạm vi chi nhánh/kho này.";
    case "403_FORBIDDEN":
      return "Bạn không có quyền thực hiện thao tác này.";
    case "422_VALIDATION_ERROR":
      return "Dữ liệu gửi lên không hợp lệ.";
    default:
      return "Đã xảy ra lỗi khi xử lý yêu cầu.";
  }
}

export function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (!isRecord(value) || value.success !== false || !isRecord(value.error)) {
    return false;
  }
  const { code, message, details, trace_id } = value.error;
  return (
    isApiErrorCode(code) &&
    typeof message === "string" &&
    (details === undefined || normalizeDetails(details) !== undefined) &&
    (trace_id === undefined || typeof trace_id === "string")
  );
}

export function normalizeApiError(
  error: unknown,
  status?: number,
  networkError = false,
): ApiClientError {
  const responseData = isRecord(error) && "response" in error
    ? (error.response as { data?: unknown; status?: number } | undefined)?.data
    : undefined;
  const responseStatus =
    status ??
    (isRecord(error) && "response" in error
      ? (error.response as { status?: number } | undefined)?.status
      : undefined);

  if (isApiErrorResponse(responseData)) {
    return {
      ...responseData,
      ...(responseStatus === undefined ? {} : { status: responseStatus }),
      ...(networkError ? { networkError: true } : {}),
    };
  }

  const body = isRecord(responseData) ? responseData : {};
  const nestedError = isRecord(body.error) ? body.error : {};
  const code = isApiErrorCode(nestedError.code)
    ? nestedError.code
    : responseStatus
      ? (STATUS_ERROR_CODES[responseStatus] ?? "500_INTERNAL_ERROR")
      : "500_INTERNAL_ERROR";
  const message =
    (typeof nestedError.message === "string" && nestedError.message) ||
    (typeof body.message === "string" && body.message) ||
    (networkError
      ? "Không thể kết nối đến máy chủ."
      : defaultErrorMessage(code));
  const details = normalizeDetails(
    nestedError.details ?? body.details ?? body.errors,
  );
  const traceId =
    typeof nestedError.trace_id === "string"
      ? nestedError.trace_id
      : typeof body.trace_id === "string"
        ? body.trace_id
        : undefined;

  return {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(traceId ? { trace_id: traceId } : {}),
    },
    ...(responseStatus === undefined ? {} : { status: responseStatus }),
    ...(networkError ? { networkError: true } : {}),
  };
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Đã xảy ra lỗi, vui lòng thử lại.",
): string {
  if (!isRecord(error) || !isRecord(error.error)) {
    return error instanceof Error ? error.message : fallback;
  }

  const message =
    typeof error.error.message === "string" ? error.error.message : fallback;
  const details = normalizeDetails(error.error.details);
  if (!details) return message;

  const detailMessage = Object.entries(details)
    .map(([field, messages]) => `${field}: ${messages.join(" ")}`)
    .join("; ");
  return detailMessage ? `${message} (${detailMessage})` : message;
}

export function isApiClientNetworkError(error: unknown): boolean {
  return isRecord(error) && error.networkError === true;
}
