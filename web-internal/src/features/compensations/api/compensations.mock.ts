import {
  createDemoCompensationApprovalSchema,
  demoCompensationProposalSchema,
} from "../schemas/compensations.schema.ts";
import type {
  DemoBranchScope,
  DemoCompensation,
  DemoCompensationProposal,
  DemoIncident,
  DemoResponsibleStaff,
} from "../types/compensations.types.ts";

export interface DemoCompensationAuthContext {
  isMockMode: boolean;
  isAuthenticated: boolean;
  actorId: string | null;
  token: string | null;
  permissions: readonly string[];
  scopes: readonly DemoBranchScope[];
  activeScope: DemoBranchScope | null;
  activeBranchId: number | null;
  activeWarehouseId: number | null;
}

export type DemoCompensationErrorCode =
  | "MOCK_DISABLED"
  | "PERMISSION_DENIED"
  | "INVALID_SCOPE"
  | "SESSION_CHANGED"
  | "NOT_AVAILABLE"
  | "DUPLICATE_PROPOSAL"
  | "VALIDATION_FAILED"
  | "INVALID_STATUS"
  | "INVALID_RESPONSIBLE_STAFF";

export type DemoCompensationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: DemoCompensationErrorCode;
      message: string;
      issues?: { field: string; message: string }[];
    };

export interface DemoCompensationService {
  list(): DemoCompensationResult<DemoCompensation[]>;
  detail(id: string): DemoCompensationResult<DemoCompensation>;
  listEligibleIncidents(): DemoCompensationResult<DemoIncident[]>;
  listResponsibleStaff(): DemoCompensationResult<DemoResponsibleStaff[]>;
  createProposal(input: unknown): DemoCompensationResult<DemoCompensation>;
  approve(id: string, input: unknown): DemoCompensationResult<DemoCompensation>;
}

type DemoAccess = { scope: DemoBranchScope; actorId: string };
type ScopedIncident = { scope: DemoBranchScope; incident: DemoIncident };
type ScopedStaff = { scope: DemoBranchScope; staff: DemoResponsibleStaff };

function sameScope(left: DemoBranchScope, right: DemoBranchScope): boolean {
  return left.scope_type === right.scope_type &&
    left.branch_id === right.branch_id &&
    left.warehouse_id === right.warehouse_id;
}

function failure<T>(
  code: DemoCompensationErrorCode,
  message: string,
): DemoCompensationResult<T> {
  return { ok: false, code, message };
}

function success<T>(data: T): DemoCompensationResult<T> {
  return { ok: true, data: structuredClone(data) };
}

const proposalInputSchema = demoCompensationProposalSchema.pick({
  incident_id: true,
  claimed_amount: true,
  evidence_urls: true,
});

// The provider must read current application auth and scope stores on every call.
export function createDemoCompensationService(
  getContext: () => DemoCompensationAuthContext,
): DemoCompensationService {
  const initial = getContext();
  const initialActorId = initial.actorId;
  const initialToken = initial.token;
  const initialScope = initial.activeScope ? { ...initial.activeScope } : null;
  let invalidated = !initial.isMockMode || !initial.isAuthenticated ||
    !initialActorId?.trim() || !initialToken || !initialScope;

  const branch: DemoBranchScope = { scope_type: "branch", branch_id: 3, warehouse_id: null };
  const postOffice: DemoBranchScope = { scope_type: "post_office", branch_id: 4, warehouse_id: null };
  const incidents: ScopedIncident[] = [
    { scope: branch, incident: { id: "1", incident_code: "INC-DEMO-001", shipment_id: "101", branch_id: "3", responsible_user_id: null } },
    { scope: branch, incident: { id: "2", incident_code: "INC-DEMO-002", shipment_id: "102", branch_id: "3", responsible_user_id: "201" } },
    { scope: branch, incident: { id: "3", incident_code: "INC-DEMO-003", shipment_id: "103", branch_id: "3", responsible_user_id: null } },
    { scope: postOffice, incident: { id: "4", incident_code: "INC-DEMO-004", shipment_id: "104", branch_id: "4", responsible_user_id: null } },
    { scope: postOffice, incident: { id: "5", incident_code: "INC-DEMO-005", shipment_id: "105", branch_id: "4", responsible_user_id: "203" } },
    { scope: postOffice, incident: { id: "6", incident_code: "INC-DEMO-006", shipment_id: "106", branch_id: "4", responsible_user_id: null } },
  ];
  const staff: ScopedStaff[] = [
    { scope: branch, staff: { id: "201", branch_id: "3", full_name: "Nhân viên Demo 1", employee_code: "STAFF-DEMO-001" } },
    { scope: branch, staff: { id: "202", branch_id: "3", full_name: "Nhân viên Demo 2", employee_code: "STAFF-DEMO-002" } },
    { scope: postOffice, staff: { id: "203", branch_id: "4", full_name: "Nhân viên Demo 3", employee_code: "STAFF-DEMO-003" } },
  ];

  function fixtureProposal(incident: DemoIncident, scope: DemoBranchScope): DemoCompensationProposal {
    return demoCompensationProposalSchema.parse({
      incident_id: incident.id,
      shipment_id: incident.shipment_id,
      scope,
      claimed_amount: 100000,
      evidence_urls: [`https://incident.mock.invalid/evidence/demo-${incident.id}`],
    });
  }

  const first = fixtureProposal(incidents[0].incident, branch);
  const second = fixtureProposal(incidents[1].incident, branch);
  const third = fixtureProposal(incidents[3].incident, postOffice);
  const fourth = fixtureProposal(incidents[4].incident, postOffice);
  const approved = createDemoCompensationApprovalSchema(fourth).parse({
    compensation_method: "bank_transfer",
    approved_amount: 100000,
    allocation_method: "staff_100",
    company_liability_amount: 0,
    staff_liability_amount: 100000,
    responsible_user_id: "203",
  });
  const records: DemoCompensation[] = [
    { ...first, id: "COMP-DEMO-001", status: "proposed" },
    { ...second, id: "COMP-DEMO-002", status: "proposed" },
    { ...third, id: "COMP-DEMO-003", status: "proposed" },
    { ...fourth, ...approved, id: "COMP-DEMO-004", status: "approved", approved_by: "APPROVER-DEMO" },
  ];
  let nextId = 5;

  function access(permission: "compensation.read" | "compensation.create" | "compensation.approve"): DemoCompensationResult<DemoAccess> {
    const current = getContext();
    if (!current.isMockMode) {
      invalidated = true;
      return failure("MOCK_DISABLED", "Chế độ Mock đang tắt.");
    }
    if (!current.isAuthenticated || !current.actorId?.trim() || !current.token) {
      invalidated = true;
      return failure("PERMISSION_DENIED", "Vui lòng đăng nhập để sử dụng dữ liệu Demo.");
    }
    const active = current.activeScope;
    if (
      !active ||
      !["branch", "post_office"].includes(active.scope_type) ||
      active.branch_id === null ||
      !Number.isSafeInteger(active.branch_id) ||
      active.branch_id <= 0 ||
      active.warehouse_id !== null ||
      current.activeBranchId !== active.branch_id ||
      current.activeWarehouseId !== active.warehouse_id ||
      !current.scopes.some((scope) => sameScope(scope, active)) ||
      ![branch, postOffice].some((scope) => sameScope(scope, active))
    ) {
      invalidated = true;
      return failure("INVALID_SCOPE", "Phạm vi Demo không hợp lệ hoặc chưa được cấp.");
    }
    if (
      invalidated ||
      initialActorId !== current.actorId ||
      initialToken !== current.token ||
      !initialScope ||
      !sameScope(initialScope, active)
    ) {
      invalidated = true;
      return failure("SESSION_CHANGED", "Phiên hoặc phạm vi đã thay đổi; hãy khởi tạo lại Demo.");
    }
    const hasPermission = (code: string) =>
      current.permissions.includes("*") || current.permissions.includes(code);
    if (!hasPermission("compensation.read") || !hasPermission(permission)) {
      return failure("PERMISSION_DENIED", "Bạn không có quyền thực hiện thao tác Demo này.");
    }
    return success({
      scope: {
        scope_type: active.scope_type,
        branch_id: active.branch_id,
        warehouse_id: active.warehouse_id,
      },
      actorId: current.actorId,
    });
  }

  function scopedRecord(id: string, scope: DemoBranchScope): DemoCompensation | undefined {
    return records.find((record) => record.id === id && sameScope(record.scope, scope));
  }

  return {
    list() {
      const current = access("compensation.read");
      if (!current.ok) return current;
      return success(records.filter((record) => sameScope(record.scope, current.data.scope)));
    },
    detail(id) {
      const current = access("compensation.read");
      if (!current.ok) return current;
      const record = scopedRecord(id, current.data.scope);
      return record ? success(record) : failure("NOT_AVAILABLE", "Hồ sơ không khả dụng trong phạm vi hiện tại.");
    },
    listEligibleIncidents() {
      const current = access("compensation.read");
      if (!current.ok) return current;
      return success(incidents
        .filter(({ scope, incident }) =>
          sameScope(scope, current.data.scope) &&
          !records.some((record) => record.incident_id === incident.id))
        .map(({ incident }) => incident));
    },
    listResponsibleStaff() {
      const current = access("compensation.read");
      if (!current.ok) return current;
      return success(staff
        .filter((item) => sameScope(item.scope, current.data.scope))
        .map((item) => item.staff));
    },
    createProposal(input) {
      const current = access("compensation.create");
      if (!current.ok) return current;
      const parsed = proposalInputSchema.safeParse(input);
      if (!parsed.success) {
        return {
          ok: false,
          code: "VALIDATION_FAILED",
          message: "Dữ liệu đề xuất không hợp lệ.",
          issues: parsed.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
        };
      }
      const match = incidents.find(({ incident, scope }) =>
        incident.id === parsed.data.incident_id && sameScope(scope, current.data.scope));
      if (!match) return failure("NOT_AVAILABLE", "Hồ sơ không khả dụng trong phạm vi hiện tại.");
      if (records.some((record) => record.incident_id === match.incident.id)) {
        return failure("DUPLICATE_PROPOSAL", "Sự cố này đã có đề xuất Demo.");
      }
      const validated = demoCompensationProposalSchema.safeParse({
        ...parsed.data,
        shipment_id: match.incident.shipment_id,
        scope: current.data.scope,
      });
      if (!validated.success) {
        return {
          ok: false,
          code: "VALIDATION_FAILED",
          message: "Dữ liệu đề xuất không hợp lệ.",
          issues: validated.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
        };
      }
      const record: DemoCompensation = {
        ...validated.data,
        evidence_urls: [...validated.data.evidence_urls],
        scope: { ...validated.data.scope },
        id: `COMP-DEMO-${String(nextId).padStart(3, "0")}`,
        status: "proposed",
      };
      nextId += 1;
      records.push(record);
      return success(record);
    },
    approve(id, input) {
      const current = access("compensation.approve");
      if (!current.ok) return current;
      const index = records.findIndex((record) => record.id === id && sameScope(record.scope, current.data.scope));
      if (index < 0) return failure("NOT_AVAILABLE", "Hồ sơ không khả dụng trong phạm vi hiện tại.");
      const record = records[index];
      if (record.status !== "proposed") return failure("INVALID_STATUS", "Chỉ có thể phê duyệt đề xuất Demo chưa được duyệt.");
      const validated = createDemoCompensationApprovalSchema(record).safeParse(input);
      if (!validated.success) {
        return {
          ok: false,
          code: "VALIDATION_FAILED",
          message: "Dữ liệu phê duyệt không hợp lệ.",
          issues: validated.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
        };
      }
      if (
        validated.data.staff_liability_amount > 0 &&
        !staff.some((item) =>
          sameScope(item.scope, current.data.scope) &&
          item.staff.id === validated.data.responsible_user_id)
      ) {
        return failure("INVALID_RESPONSIBLE_STAFF", "Nhân viên chịu trách nhiệm không hợp lệ trong phạm vi hiện tại.");
      }
      const updated: DemoCompensation = {
        ...record,
        ...validated.data,
        status: "approved",
        approved_by: current.data.actorId,
      };
      records[index] = updated;
      return success(updated);
    },
  };
}
