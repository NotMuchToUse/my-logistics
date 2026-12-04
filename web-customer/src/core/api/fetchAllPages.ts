import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse } from "@/types/api.types";

export async function fetchAllPages<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await axiosClient.get<ApiPaginationResponse<T>>(path, {
      params: { ...params, page, per_page: 100 },
    });
    items.push(...response.data.data);
    totalPages = response.data.meta.pagination.total_pages;
    page += 1;
  } while (page <= totalPages);

  return items;
}
