import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import authMock from "@/mocks/auth.mock.json";
import {
  MOCK_CUSTOMER_TEST_CREDENTIALS,
  MOCK_LOGIN_CREDENTIALS,
} from "@/features/auth/constants/auth.constants";
import type {
  AuthResponseData,
  CustomerLoginResponse,
  LoginCredentials,
  LoginPayload,
  RegisterPayload,
} from "@/features/auth/types/auth.types";
import type { CustomerProfile } from "@/core/stores/useCustomerAuthStore";
import type { ApiSuccessResponse } from "@/types/api.types";

const mockLoginData = authMock.success_response.data;
const mockRegisteredAccounts = new Map<
  string,
  { password: string; data: AuthResponseData }
>();

export async function loginApi(
  credentials: LoginCredentials,
): Promise<CustomerLoginResponse> {
  if (USE_MOCK) {
    await new Promise((resolve) => window.setTimeout(resolve, 200));

    if (
      credentials.email.trim().toLowerCase() ===
        MOCK_CUSTOMER_TEST_CREDENTIALS.email &&
      credentials.password === MOCK_CUSTOMER_TEST_CREDENTIALS.password
    ) {
      return {
        success: true,
        message: authMock.success_response.message,
        data: {
          ...authMock.success_response.data,
          access_token: "mock-customer-e2e-token",
          user: {
            ...mockLoginData.user,
            public_id: "mock:customer-e2e-user",
            full_name: "Khách hàng Kiểm thử",
            email: MOCK_CUSTOMER_TEST_CREDENTIALS.email,
            user_type: "customer",
          },
          customer: {
            ...mockLoginData.customer,
            customer_type: "individual" as const,
            public_id: "mock:customer-e2e-profile",
            email: MOCK_CUSTOMER_TEST_CREDENTIALS.email,
          } satisfies CustomerProfile,
          roles: ["customer_individual"],
          permissions: [],
        },
        meta: authMock.success_response.meta,
      };
    }

    const registeredAccount = mockRegisteredAccounts.get(
      credentials.email.trim().toLowerCase(),
    );
    if (registeredAccount) {
      if (credentials.password !== registeredAccount.password) {
        throw new Error("Email hoặc mật khẩu không chính xác.");
      }

      return {
        success: true,
        message: authMock.success_response.message,
        data: {
          ...registeredAccount.data,
          access_token: `mock-customer-login:${crypto.randomUUID()}`,
          roles: registeredAccount.data.roles ?? mockLoginData.roles,
          permissions:
            registeredAccount.data.permissions ?? mockLoginData.permissions,
        },
        meta: authMock.success_response.meta,
      };
    }

    if (
      credentials.email.trim().toLowerCase() !==
        MOCK_LOGIN_CREDENTIALS.email ||
      credentials.password !== MOCK_LOGIN_CREDENTIALS.password
    ) {
      throw new Error("Email hoặc mật khẩu không chính xác.");
    }

    return {
      success: true,
      message: authMock.success_response.message,
      data: {
        access_token: mockLoginData.access_token,
        token_type: "Bearer",
        expires_at: mockLoginData.expires_at,
        user: {
          ...mockLoginData.user,
          user_type: "customer",
        },
        customer: {
          ...mockLoginData.customer,
          customer_type: "individual",
        },
        roles: mockLoginData.roles,
        permissions: mockLoginData.permissions,
      },
      meta: authMock.success_response.meta,
    };
  }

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
  if (USE_MOCK) {
    await new Promise((resolve) => window.setTimeout(resolve, 250));
    const email = payload.email.trim().toLowerCase();
    if (
      email === MOCK_LOGIN_CREDENTIALS.email ||
      email === MOCK_CUSTOMER_TEST_CREDENTIALS.email
    ) {
      throw new Error(
        "Email này đã thuộc tài khoản dùng thử. Hãy dùng thông tin khác để đăng ký.",
      );
    }
    if (mockRegisteredAccounts.has(email)) {
      throw new Error("Email này đã đăng ký trong phiên Mock hiện tại.");
    }
    const mockData = authMock.register_success_response.data;
    const registeredData: AuthResponseData = {
      ...mockData,
      access_token: `mock-customer-register:${crypto.randomUUID()}`,
      roles: mockLoginData.roles,
      permissions: mockLoginData.permissions,
      user: {
        ...mockData.user,
        public_id: `mock:customer:${crypto.randomUUID()}`,
        email,
        user_type: "customer",
      },
      customer: {
        ...mockData.customer,
        public_id: `mock:customer-profile:${crypto.randomUUID()}`,
        email,
        full_name: payload.full_name.trim(),
        customer_type: "individual",
      },
    };
    mockRegisteredAccounts.set(email, {
      password: payload.password,
      data: registeredData,
    });
    return registeredData;
  }

  const response = await axiosClient.post<
    ApiSuccessResponse<AuthResponseData>
  >("/api/v1/auth/register", payload);

  return response.data.data;
}
