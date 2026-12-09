import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import type {
  ApiPaginationResponse,
  ApiSuccessResponse,
} from "@/types/api.types";
import type { EmployeeBranchScope, InternalRoleCode } from "../types/user-management.types";
import type {
  Customer,
  CustomerInput,
  EmployeeInput,
  EmployeeUser,
  UserStatus,
} from "../types/user-management.types";

const mockUsers: EmployeeUser[] = [
  {
    public_id: "01JDC9X8K2M4N6P8Q0R2S4T6W0",
    employee_code: "VST0001",
    full_name: "Nguyễn Minh Anh",
    email: "minhanh@Vietcargo.vn",
    phone_masked: "090****123",
    status: "active",
    is_active: 1,
    user_has_roles: ["system_admin"],
    user_branch_scopes: [
      {
        branch_id: 1,
        warehouse_id: null,
        scope_type: "hq_all",
        can_view: true,
        can_operate: true,
        can_approve: true,
      },
    ],
  },
  {
    public_id: "01JDC9X8K2M4N6P8Q0R2S4T6W1",
    employee_code: "VST0002",
    full_name: "Trần Quốc Bảo",
    email: "quocbao@Vietcargo.vn",
    phone_masked: "091****456",
    status: "active",
    is_active: 1,
    user_has_roles: ["branch_manager", "coordinator"],
    user_branch_scopes: [
      {
        branch_id: 3,
        warehouse_id: null,
        scope_type: "branch",
        can_view: true,
        can_operate: true,
        can_approve: true,
      },
    ],
  },
  {
    public_id: "01JDC9X8K2M4N6P8Q0R2S4T6W2",
    employee_code: "VST0003",
    full_name: "Lê Thu Hà",
    email: "thuha@Vietcargo.vn",
    phone_masked: "098****789",
    status: "suspended",
    is_active: 0,
    user_has_roles: ["warehouse_staff"],
    user_branch_scopes: [
      {
        branch_id: 2,
        warehouse_id: 1,
        scope_type: "warehouse",
        can_view: true,
        can_operate: true,
        can_approve: false,
      },
    ],
  },
];

const mockCustomers: Customer[] = [
  {
    public_id: "01JDC9X8K2M4N6P8Q0R2S4T6X0",
    customer_code: "CUS00001",
    customer_type: "individual",
    full_name: "Phạm Ngọc Mai",
    company_name: null,
    tax_code: null,
    credit_limit: null,
    email: "ngocmai@example.com",
    phone_masked: "093****010",
    status: "active",
  },
  {
    public_id: "01JDC9X8K2M4N6P8Q0R2S4T6X1",
    customer_code: "CUS00002",
    customer_type: "corporate_postpaid",
    full_name: "Đỗ Hoàng Nam",
    company_name: "Công ty TNHH Giao thương Á Châu",
    tax_code: "0312345678",
    credit_limit: 100_000_000,
    email: "nam@asia-trade.vn",
    phone_masked: "090****345",
    status: "active",
  },
  {
    public_id: "01JDC9X8K2M4N6P8Q0R2S4T6X2",
    customer_code: "CUS00003",
    customer_type: "corporate_postpaid",
    full_name: "Vũ Thanh Tâm",
    company_name: "Công ty Cổ phần Thực phẩm Xanh",
    tax_code: "0109876543",
    credit_limit: 250_000_000,
    email: "tam@thucphamxanh.vn",
    phone_masked: "097****678",
    status: "active",
  },
];

let nextMockUserId = 4;
let nextMockCustomerId = 4;

async function runWithMockOrApi<T>(
  _entity: string,
  mockOperation: () => T,
  apiOperation: () => Promise<T>,
): Promise<T> {
  if (USE_MOCK) {
    return mockOperation();
  }
  return apiOperation();
}

function cloneEmployee(employee: EmployeeUser): EmployeeUser {
  return {
    ...employee,
    user_has_roles: [...(employee.user_has_roles ?? [])],
    user_branch_scopes: (employee.user_branch_scopes ?? []).map((scope) => ({
      ...scope,
    })),
  };
}

function normalizeEmployee(raw: EmployeeUser & Record<string, unknown>): EmployeeUser {
  const rawRoles = Array.isArray(raw.user_has_roles)
    ? raw.user_has_roles
    : Array.isArray(raw.roles)
      ? raw.roles
      : [];
  const roles = rawRoles
    .map((item) =>
      typeof item === "string"
        ? item
        : item && typeof item === "object" && "code" in item
          ? String((item as { code: unknown }).code)
          : item && typeof item === "object" && "role_code" in item
            ? String((item as { role_code: unknown }).role_code)
            : "",
    )
    .filter(Boolean) as InternalRoleCode[];

  const rawScopes = Array.isArray(raw.user_branch_scopes) ? raw.user_branch_scopes : Array.isArray(raw.branch_scopes) ? raw.branch_scopes : [];
  const scopes: EmployeeBranchScope[] = rawScopes.map((item) => {
    const s = (item ?? {}) as Record<string, unknown>;
    return {
      branch_id: s.branch_id === null || s.branch_id === undefined ? null : Number(s.branch_id),
      warehouse_id: s.warehouse_id === null || s.warehouse_id === undefined ? null : Number(s.warehouse_id),
      scope_type: (s.scope_type as EmployeeBranchScope["scope_type"]) ?? "branch",
      can_view: Boolean(s.can_view ?? true),
      can_operate: Boolean(s.can_operate ?? false),
      can_approve: Boolean(s.can_approve ?? false),
    };
  });

  return {
    ...raw,
    public_id: String(raw.public_id ?? ""),
    employee_code: String(raw.employee_code ?? ""),
    full_name: String(raw.full_name ?? ""),
    email: String(raw.email ?? ""),
    phone_masked: String(raw.phone_masked ?? raw.phone ?? ""),
    status:
      raw.status ??
      (raw.is_active === false || raw.is_active === 0
        ? "inactive"
        : "active"),
    is_active: raw.is_active ?? (raw.status === "active" ? 1 : 0),
    user_has_roles: roles,
    user_branch_scopes: scopes,
  };
}

function cloneCustomer(customer: Customer): Customer {
  return { ...customer };
}

export function getUsers(): Promise<EmployeeUser[]> {
  return runWithMockOrApi(
    "nhân viên",
    () => mockUsers.map(cloneEmployee),
    async () => {
      const response = await axiosClient.get<ApiPaginationResponse<EmployeeUser & Record<string, unknown>>>(
        "/api/v1/users",
        { params: { user_type: "staff", page: 1, per_page: 100 } },
      );
      return (response.data.data ?? []).map(normalizeEmployee);
    },
  );
}

export function createUser(input: EmployeeInput): Promise<EmployeeUser> {
  return runWithMockOrApi(
    "nhân viên",
    () => {
      const user: EmployeeUser = {
        ...input,
        public_id: `MOCK-USER-${nextMockUserId++}`,
        phone_masked: input.phone,
        status: "active",
        is_active: 1,
      };
      mockUsers.push(user);
      return cloneEmployee(user);
    },
    async () => {
      const response = await axiosClient.post<ApiSuccessResponse<EmployeeUser & Record<string, unknown>>>(
        "/api/v1/users",
        {
          ...input,
          roles: input.user_has_roles,
          branch_scopes: input.user_branch_scopes,
        },
      );
      return normalizeEmployee(response.data.data);
    },
  );
}

export function updateUser(
  publicId: string,
  input: Partial<EmployeeInput> & {
    status?: UserStatus;
    is_active?: boolean | 0 | 1;
  },
): Promise<EmployeeUser> {
  return runWithMockOrApi(
    "nhân viên",
    () => {
      const index = mockUsers.findIndex((user) => user.public_id === publicId);
      if (index < 0) {
        throw new Error(`Không tìm thấy nhân viên ${publicId}.`);
      }
      const user = mockUsers[index];
      if (!user) {
        throw new Error(`Không tìm thấy nhân viên ${publicId}.`);
      }
      mockUsers[index] = {
        ...user,
        ...input,
        phone_masked: input.phone ?? user.phone_masked,
        is_active:
          input.is_active ??
          (input.status === "active"
            ? 1
            : input.status
              ? 0
              : user.is_active),
      };
      return cloneEmployee(mockUsers[index]!);
    },
    async () => {
      const response = await axiosClient.patch<ApiSuccessResponse<EmployeeUser & Record<string, unknown>>>(
        `/api/v1/users/${encodeURIComponent(publicId)}`,
        input,
      );
      if (input.user_has_roles) {
        await axiosClient.put(
          `/api/v1/users/${encodeURIComponent(publicId)}/roles`,
          { role_codes: input.user_has_roles, roles: input.user_has_roles },
        ).catch(() => undefined);
      }
      if (input.user_branch_scopes) {
        await axiosClient.put(
          `/api/v1/users/${encodeURIComponent(publicId)}/branch-scopes`,
          { scopes: input.user_branch_scopes, branch_scopes: input.user_branch_scopes },
        ).catch(() => undefined);
      }
      return normalizeEmployee(response.data.data);
    },
  );
}

export function deleteUser(publicId: string): Promise<void> {
  return runWithMockOrApi(
    "nhân viên",
    () => {
      const index = mockUsers.findIndex((user) => user.public_id === publicId);
      if (index < 0) {
        throw new Error(`Không tìm thấy nhân viên ${publicId}.`);
      }
      mockUsers.splice(index, 1);
    },
    async () => {
      await axiosClient.patch<ApiSuccessResponse<EmployeeUser>>(
        `/api/v1/users/${encodeURIComponent(publicId)}`,
        { is_active: 0 },
      );
    },
  );
}

export function getCustomers(): Promise<Customer[]> {
  return runWithMockOrApi(
    "khách hàng",
    () => mockCustomers.map(cloneCustomer),
    async () => [],
  );
}

export function createCustomer(input: CustomerInput): Promise<Customer> {
  return runWithMockOrApi(
    "khách hàng",
    () => {
      const customer: Customer = {
        ...input,
        public_id: `MOCK-CUSTOMER-${nextMockCustomerId++}`,
      };
      mockCustomers.push(customer);
      return cloneCustomer(customer);
    },
    async () => {
      const response = await axiosClient.post<ApiSuccessResponse<Customer>>(
        "/api/v1/admin/customers",
        input,
      );
      return response.data.data;
    },
  );
}

export function updateCustomer(
  publicId: string,
  input: Partial<CustomerInput>,
): Promise<Customer> {
  return runWithMockOrApi(
    "khách hàng",
    () => {
      const index = mockCustomers.findIndex(
        (customer) => customer.public_id === publicId,
      );
      if (index < 0) {
        throw new Error(`Không tìm thấy khách hàng ${publicId}.`);
      }
      const customer = mockCustomers[index];
      if (!customer) {
        throw new Error(`Không tìm thấy khách hàng ${publicId}.`);
      }
      mockCustomers[index] = { ...customer, ...input };
      return cloneCustomer(mockCustomers[index]!);
    },
    async () => {
      const response = await axiosClient.patch<ApiSuccessResponse<Customer>>(
        `/api/v1/admin/customers/${encodeURIComponent(publicId)}`,
        input,
      );
      return response.data.data;
    },
  );
}