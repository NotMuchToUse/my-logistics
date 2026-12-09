import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import axiosClient from "@/core/api/axiosClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchOptions } from "@/features/shipment-create/api/shipment-create.api";
import {
  SHIPMENT_STATUSES,
  SHIPMENT_STATUS_LABELS,
} from "../constants/shipment-list.constants.ts";
import type { ShipmentFilterValues } from "../types/shipment-list.types";
import type { useShipmentList } from "../hooks/useShipmentList";
import { getShipmentErrorMessage } from "../utils/shipment-list-display";
type ShipmentListState = ReturnType<typeof useShipmentList>;
type ShipmentOption = { id: number; name: string };
interface ShipmentListFiltersProps {
  list: ShipmentListState;
}
function filterErrorMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "issues" in error &&
    Array.isArray(error.issues)
  ) {
    const firstIssue = error.issues[0];
    if (
      typeof firstIssue === "object" &&
      firstIssue !== null &&
      "message" in firstIssue &&
      typeof firstIssue.message === "string"
    ) {
      return firstIssue.message;
    }
  }
  return getShipmentErrorMessage(
    error,
    "Hãy kiểm tra lại các điều kiện lọc.",
  );
}
export function ShipmentListFilters({ list }: ShipmentListFiltersProps) {
  const [serviceOptions, setServiceOptions] = useState<ShipmentOption[]>([]);
  const [branchOptions, setBranchOptions] = useState<ShipmentOption[]>([]);
  const [serviceLoading, setServiceLoading] = useState(true);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  useEffect(() => {
    if (!list.canRead) {
      setServiceOptions([]);
      setBranchOptions([]);
      setServiceLoading(false);
      setServiceError(null);
      return;
    }
    const controller = new AbortController();
    setServiceLoading(true);
    setServiceError(null);
    void fetchOptions("service-types", null, controller.signal)
      .then((options) => {
        if (controller.signal.aborted) return;
        setServiceOptions(options.map(({ id, name }) => ({ id, name })));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setServiceError(
          getShipmentErrorMessage(
            error,
            "Không tải được danh mục dịch vụ.",
          ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setServiceLoading(false);
      });
    void axiosClient
      .get<{ data?: Array<{ id: number; code?: string; name: string }> }>(
        "/api/v1/public/branches",
        { signal: controller.signal },
      )
      .then((response) => {
        if (controller.signal.aborted) return;
        const rows = Array.isArray(response.data?.data) ? response.data.data : [];
        setBranchOptions(
          rows.map((b) => ({
            id: b.id,
            name: b.code ? `${b.code} - ${b.name}` : b.name,
          })),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setBranchOptions([]);
      });
    return () => controller.abort();
  }, [list.canRead]);
  const setFilter = <K extends keyof ShipmentFilterValues>(
    key: K,
    value: ShipmentFilterValues[K],
  ) => list.updateDraftFilter(key, value);
  const advancedCount =
    (list.draftFilters.origin_branch_id ? 1 : 0) +
    (list.draftFilters.destination_branch_id ? 1 : 0) +
    (list.draftFilters.from_date ? 1 : 0) +
    (list.draftFilters.to_date ? 1 : 0) +
    (list.draftFilters.is_priority !== "all" ? 1 : 0);
  const appliedFilterCount =
    Object.entries(list.appliedFilters).filter(
      ([key, value]) => key !== "is_priority" && value !== "",
    ).length + (list.appliedFilters.is_priority === "all" ? 0 : 1);
  return (
    <form
      className="space-y-3 rounded-lg border bg-card p-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        list.applyFilters();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="shipment-filter-tracking-code" className="text-xs">
            Mã vận đơn
          </Label>
          <Input
            id="shipment-filter-tracking-code"
            className="h-9 text-sm"
            value={list.draftFilters.tracking_code}
            maxLength={35}
            placeholder="Nhập mã vận đơn"
            onChange={(event) =>
              setFilter("tracking_code", event.target.value)
            }
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="shipment-filter-phone" className="text-xs">
            SĐT người gửi/nhận
          </Label>
          <Input
            id="shipment-filter-phone"
            className="h-9 text-sm"
            inputMode="tel"
            value={list.draftFilters.phone}
            maxLength={20}
            placeholder="Nhập số điện thoại"
            onChange={(event) => setFilter("phone", event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label
            id="shipment-filter-status-label"
            htmlFor="shipment-filter-status"
            className="text-xs"
          >
            Trạng thái
          </Label>
          <Select
            value={list.draftFilters.status || "all"}
            onValueChange={(value) => {
              if (value === "all") {
                setFilter("status", "");
                return;
              }
              const status = SHIPMENT_STATUSES.find(
                (candidate) => candidate === value,
              );
              if (status) setFilter("status", status);
            }}
            disabled={!list.canRead}
          >
            <SelectTrigger
              id="shipment-filter-status"
              className="h-9"
              aria-labelledby="shipment-filter-status-label"
            >
              <SelectValue placeholder="Tất cả trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              {SHIPMENT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {SHIPMENT_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label
            id="shipment-filter-service-label"
            htmlFor="shipment-filter-service"
            className="text-xs"
          >
            Dịch vụ
          </Label>
          <Select
            value={list.draftFilters.service_type_id || "all"}
            onValueChange={(value) =>
              setFilter("service_type_id", value === "all" ? "" : value)
            }
            disabled={!list.canRead || serviceLoading || serviceError !== null}
          >
            <SelectTrigger
              id="shipment-filter-service"
              className="h-9"
              aria-labelledby="shipment-filter-service-label"
            >
              <SelectValue
                placeholder={
                  serviceLoading ? "Đang tải dịch vụ..." : "Tất cả dịch vụ"
                }
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả dịch vụ</SelectItem>
              {serviceOptions.map((service) => (
                <SelectItem key={service.id} value={String(service.id)}>
                  {service.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {showAdvanced ? (
        <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label
              id="shipment-filter-origin-branch-label"
              htmlFor="shipment-filter-origin-branch"
              className="text-xs"
            >
              Bưu cục gửi
            </Label>
            <Select
              value={list.draftFilters.origin_branch_id || "all"}
              onValueChange={(value) =>
                setFilter("origin_branch_id", value === "all" ? "" : value)
              }
              disabled={!list.canRead}
            >
              <SelectTrigger
                id="shipment-filter-origin-branch"
                className="h-9"
                aria-labelledby="shipment-filter-origin-branch-label"
              >
                <SelectValue placeholder="Tất cả bưu cục gửi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả bưu cục gửi</SelectItem>
                {branchOptions.map((branch) => (
                  <SelectItem key={branch.id} value={String(branch.id)}>
                    {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label
              id="shipment-filter-destination-branch-label"
              htmlFor="shipment-filter-destination-branch"
              className="text-xs"
            >
              Bưu cục nhận
            </Label>
            <Select
              value={list.draftFilters.destination_branch_id || "all"}
              onValueChange={(value) =>
                setFilter(
                  "destination_branch_id",
                  value === "all" ? "" : value,
                )
              }
              disabled={!list.canRead}
            >
              <SelectTrigger
                id="shipment-filter-destination-branch"
                className="h-9"
                aria-labelledby="shipment-filter-destination-branch-label"
              >
                <SelectValue placeholder="Tất cả bưu cục nhận" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả bưu cục nhận</SelectItem>
                {branchOptions.map((branch) => (
                  <SelectItem key={branch.id} value={String(branch.id)}>
                    {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="shipment-filter-from-date" className="text-xs">
              Từ ngày
            </Label>
            <Input
              id="shipment-filter-from-date"
              className="h-9 text-sm"
              type="date"
              value={list.draftFilters.from_date}
              onChange={(event) => setFilter("from_date", event.target.value)}
              disabled={!list.canRead}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="shipment-filter-to-date" className="text-xs">
              Đến ngày
            </Label>
            <Input
              id="shipment-filter-to-date"
              className="h-9 text-sm"
              type="date"
              value={list.draftFilters.to_date}
              onChange={(event) => setFilter("to_date", event.target.value)}
              disabled={!list.canRead}
            />
          </div>
          <div className="space-y-1">
            <Label
              id="shipment-filter-priority-label"
              htmlFor="shipment-filter-priority"
              className="text-xs"
            >
              Ưu tiên
            </Label>
            <Select
              value={list.draftFilters.is_priority}
              onValueChange={(value) => {
                if (value === "all" || value === "1" || value === "0") {
                  setFilter("is_priority", value);
                }
              }}
              disabled={!list.canRead}
            >
              <SelectTrigger
                id="shipment-filter-priority"
                className="h-9"
                aria-labelledby="shipment-filter-priority-label"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả</SelectItem>
                <SelectItem value="1">Ưu tiên</SelectItem>
                <SelectItem value="0">Không ưu tiên</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => setShowAdvanced((prev) => !prev)}
          >
            <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
            Lọc nâng cao
            {advancedCount > 0 ? (
              <Badge variant="secondary" className="ml-1.5 px-1.5 py-0 text-[11px]">
                {advancedCount}
              </Badge>
            ) : null}
            {showAdvanced ? (
              <ChevronUp className="ml-1 h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="ml-1 h-3.5 w-3.5" />
            )}
          </Button>
          <span aria-live="polite">
            {appliedFilterCount === 0
              ? "Chưa áp dụng điều kiện lọc bổ sung."
              : `Đang lọc theo ${appliedFilterCount} điều kiện.`}
          </span>
          {serviceError ? (
            <span className="text-destructive" role="alert">
              {serviceError}
            </span>
          ) : null}
          {list.filterError ? (
            <span className="text-destructive" role="alert">
              {filterErrorMessage(list.filterError)}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!list.canRead}
            onClick={list.resetFilters}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Xóa bộ lọc
          </Button>
          <Button type="submit" size="sm" disabled={!list.canRead}>
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Áp dụng bộ lọc
          </Button>
        </div>
      </div>
    </form>
  );
}