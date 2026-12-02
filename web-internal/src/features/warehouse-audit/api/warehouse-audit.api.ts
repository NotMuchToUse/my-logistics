import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import type { ApiPaginationResponse, ApiSuccessResponse } from "@/types/api.types";
import { warehouseAuditMock } from "./warehouse-audit.mock";
import type {
  CreateWarehouseStockAuditInput,
  UpdateWarehouseStockAuditInput,
  WarehouseStockAudit,
} from "../types/warehouse-audit.types";

const ENDPOINT = "/api/v1/warehouse/stock-audits";

async function runWithMockOrApi<T>(
  operation: () => T,
  request: () => Promise<T>,
): Promise<T> {
  if (USE_MOCK) return operation();
  return request();
}

export const warehouseAuditApi = {
  list(): Promise<WarehouseStockAudit[]> {
    return runWithMockOrApi(
      () => warehouseAuditMock.list(),
      async () => {
        const response = await axiosClient.get<
          ApiPaginationResponse<WarehouseStockAudit> | ApiSuccessResponse<WarehouseStockAudit[]>
        >(ENDPOINT, { params: { page: 1, per_page: 100 } });
        return response.data.data;
      },
    );
  },

  detail(id: number): Promise<WarehouseStockAudit> {
    return runWithMockOrApi(
      () => warehouseAuditMock.detail(id),
      async () => {
        const response = await axiosClient.get<ApiSuccessResponse<WarehouseStockAudit>>(
          `${ENDPOINT}/${id}`,
        );
        return response.data.data;
      },
    );
  },

  create(input: CreateWarehouseStockAuditInput): Promise<WarehouseStockAudit> {
    return runWithMockOrApi(
      () => warehouseAuditMock.create(input),
      async () => {
        const response = await axiosClient.post<ApiSuccessResponse<WarehouseStockAudit>>(
          ENDPOINT,
          input,
        );
        return response.data.data;
      },
    );
  },

  update(
    id: number,
    input: UpdateWarehouseStockAuditInput,
  ): Promise<WarehouseStockAudit> {
    return runWithMockOrApi(
      () => warehouseAuditMock.update(id, input),
      async () => {
        const response = await axiosClient.patch<ApiSuccessResponse<WarehouseStockAudit>>(
          `${ENDPOINT}/${id}`,
          input,
        );
        return response.data.data;
      },
    );
  },

  remove(id: number): Promise<void> {
    return runWithMockOrApi(
      () => warehouseAuditMock.remove(id),
      async () => {
        await axiosClient.delete<ApiSuccessResponse<null>>(`${ENDPOINT}/${id}`);
      },
    );
  },
};
