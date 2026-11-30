import axios, {
  type AxiosError,
  type InternalAxiosRequestConfig,
} from "axios";
import { toast } from "sonner";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import {
  getApiErrorMessage,
  normalizeApiError,
} from "@/core/api/apiError";

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://localhost:8000" : undefined);

function redirectUnauthorized(): void {
  useAuthStore.getState().logout();

  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.assign("/login");
  }
}

function configureRequest(
  request: InternalAxiosRequestConfig,
): InternalAxiosRequestConfig {
  request.headers.set("Accept", "application/json");
  request.headers.set("X-Client-Type", "web_internal");

  const { token } = useAuthStore.getState();
  const { activeBranchId } = useBranchScopeStore.getState();

  if (token) {
    request.headers.set("Authorization", `Bearer ${token}`);
  } else {
    request.headers.delete("Authorization");
  }

  if (!request.headers.has("X-Branch-Id")) {
    if (activeBranchId !== null) {
      request.headers.set("X-Branch-Id", String(activeBranchId));
    } else {
      request.headers.delete("X-Branch-Id");
    }
  }

  const method = request.method?.toLowerCase();

  if (
    (method === "post" || method === "patch") &&
    !request.headers.has("Idempotency-Key")
  ) {
    request.headers.set("Idempotency-Key", crypto.randomUUID());
  }

  return request;
}

function handleApiError(error: unknown): Promise<never> {
  const isAxiosFailure = axios.isAxiosError<unknown>(error);
  const axiosError = isAxiosFailure ? (error as AxiosError<unknown>) : null;
  const apiError = normalizeApiError(
    error,
    axiosError?.response?.status,
    Boolean(isAxiosFailure && !axiosError?.response),
  );

  switch (apiError.error.code) {
    case "401_UNAUTHORIZED":
      toast.error(getApiErrorMessage(apiError, "Phiên đăng nhập đã hết hạn."));
      redirectUnauthorized();
      break;
    case "403_BRANCH_SCOPE":
      toast.error(getApiErrorMessage(apiError, "Bạn không có quyền truy cập phạm vi chi nhánh này."));
      break;
    case "403_FORBIDDEN":
      toast.error(getApiErrorMessage(apiError, "Bạn không có quyền thực hiện thao tác này."));
      break;
    case "409_VERSION_CONFLICT":
      toast.warning(
        "Dữ liệu vừa được người khác cập nhật, vui lòng tải lại.",
      );
      break;
    default:
      break;
  }

  return Promise.reject(apiError);
}

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    Accept: "application/json",
    "X-Client-Type": "web_internal",
  },
});

axiosClient.interceptors.request.use(configureRequest);
axiosClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => handleApiError(error),
);

export default axiosClient;
