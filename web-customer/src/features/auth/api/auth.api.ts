import axiosClient from "@/core/api/axiosClient";
import type {
  AuthResponseData,
  CustomerLoginResponse,
  LoginCredentials,
  LoginPayload,
  RegisterPayload,
} from "@/features/auth/types/auth.types";
import type { ApiSuccessResponse } from "@/types/api.types";

export async function loginApi(
  credentials: LoginCredentials,
): Promise<CustomerLoginResponse> {
  const response = await axiosClient.post<CustomerLoginResponse>(
    "/api/v1/auth/login",
    {
      identifier: credentials.email,
      password: credentials.password,
    },
  );

  return response.data;
}

export async function loginCustomerApi(
  payload: LoginPayload,
): Promise<AuthResponseData> {
  const response = await loginApi({
    email: payload.email_or_phone,
    password: payload.password,
  });

  return response.data;
}

export async function registerCustomerApi(
  payload: RegisterPayload,
): Promise<AuthResponseData> {
  const response = await axiosClient.post<
    ApiSuccessResponse<AuthResponseData>
  >("/api/v1/auth/register", payload);

  return response.data.data;
}
