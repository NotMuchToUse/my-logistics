import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import { getBranches, getWarehouses } from "@/features/network-org/api/network-org.api";
import { pricingCatalogApi } from "@/features/pricing-catalog/api/pricing-catalog.api";
import mockFixture from "@/mocks/ops-config.mock.json";
import {
  createOpsConfigMockService,
  parseOpsConfigMockSeed,
  type OpsConfigMockService,
} from "./ops-config.mock";
export { OpsConfigApiBlockedError } from "./ops-config-api-mode";
import type {
  BranchRoutingRule,
  OpsConfigListParams,
  OpsConfigLookups,
} from "../types/ops-config.types";

let mockService: OpsConfigMockService;

async function getLiveOrMockLookups(): Promise<OpsConfigLookups> {
  const [serviceResponse, branches, warehouses] = await Promise.all([
    pricingCatalogApi.serviceTypes.list({ page: 1, per_page: 100 }),
    getBranches(),
    getWarehouses(),
  ]);
  return {
    service_types: serviceResponse.data.map((service) => ({
      id: service.id,
      code: service.code,
      name: service.name,
      is_active: service.is_active,
    })),
    branches: branches.map(({ id, code, name, is_active }) => ({
      id,
      code,
      name,
      is_active,
    })),
    warehouses: warehouses.map(({ id, branch_id, code, name, is_active }) => ({
      id,
      branch_id,
      code,
      name,
      is_active,
    })),
    partners: mockService.getPartnerLookups(),
    drivers: mockService.getDriverLookups(),
  };
}

const mockSeed = parseOpsConfigMockSeed(mockFixture.data);
mockService = createOpsConfigMockService(mockSeed, getLiveOrMockLookups);

export async function getOpsConfigLookups(): Promise<OpsConfigLookups> {
  return getLiveOrMockLookups();
}

function listParams(params?: Partial<OpsConfigListParams>) {
  return {
    page: params?.page ?? 1,
    per_page: params?.per_page ?? 20,
    ...(params?.search ? { search: params.search } : {}),
    ...(params?.filters ? { filters: params.filters } : {}),
    ...(params?.signal ? { signal: params.signal } : {}),
  };
}

export const opsConfigApi = {
  slaDeadlines: {
    list: (params?: Partial<OpsConfigListParams>) => {
      return mockService.listSlaDeadlines(listParams(params));
    },
    create: (payload: unknown) => {
      return mockService.createSlaDeadline(payload);
    },
    update: (id: string | number, payload: unknown) => {
      return mockService.updateSlaDeadline(id, payload);
    },
  },
  routingRules: {
    list: async (params?: Partial<OpsConfigListParams>) => {
      if (!USE_MOCK) {
        try {
          const response = await axiosClient.get<{ data: Array<Record<string, unknown>> }>(
            "/api/v1/warehouse/routing-rules",
            { signal: params?.signal },
          );
          const rows = response.data?.data ?? [];
          if (rows.length > 0) {
            const mapped: BranchRoutingRule[] = rows.map((row, idx) => ({
              id: Number(row.id ?? idx + 1),
              origin_warehouse_id: Number(row.origin_warehouse_id ?? 1),
              destination_branch_id: Number(row.destination_branch_id ?? 1),
              next_hop_warehouse_id: Number(row.next_hop_warehouse_id ?? 1),
              transport_mode: (row.transport_mode as BranchRoutingRule["transport_mode"]) ?? "truck",
              estimated_transit_hours: Number(row.estimated_transit_hours ?? 12),
              is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
              created_at: String(row.created_at ?? new Date().toISOString()),
              updated_at: String(row.updated_at ?? new Date().toISOString()),
            }));
            const page = params?.page ?? 1;
            const perPage = params?.per_page ?? 20;
            const start = (page - 1) * perPage;
            return {
              success: true as const,
              message: "Lấy danh sách quy tắc định tuyến thành công.",
              data: mapped.slice(start, start + perPage),
              meta: {
                timestamp: new Date().toISOString(),
                pagination: {
                  page,
                  per_page: perPage,
                  total: mapped.length,
                  total_pages: Math.max(1, Math.ceil(mapped.length / perPage)),
                },
              },
            };
          }
        } catch {
          // Fallback to local seed if backend has no rules yet
        }
      }
      return mockService.listRoutingRules(listParams(params));
    },
    create: (payload: unknown) => {
      return mockService.createRoutingRule(payload);
    },
    update: (id: string | number, payload: unknown) => {
      return mockService.updateRoutingRule(id, payload);
    },
  },
  partners: {
    list: (params?: Partial<OpsConfigListParams>) => {
      return mockService.listPartners(listParams(params));
    },
    create: (payload: unknown) => {
      return mockService.createPartner(payload);
    },
    update: (id: string | number, payload: unknown) => {
      return mockService.updatePartner(id, payload);
    },
  },
  vehicles: {
    list: (params?: Partial<OpsConfigListParams>) => {
      return mockService.listVehicles(listParams(params));
    },
    create: (payload: unknown) => {
      return mockService.createVehicle(payload);
    },
    update: (id: string | number, payload: unknown) => {
      return mockService.updateVehicle(id, payload);
    },
  },
};