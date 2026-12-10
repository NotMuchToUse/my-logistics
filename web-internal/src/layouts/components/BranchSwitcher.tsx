import { useEffect, useRef } from "react";
import { Building2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/core/stores/useAuthStore";
import {
  getScopeKey,
  useBranchScopeStore,
} from "@/core/stores/useBranchScopeStore";
import type { UserBranchScope } from "@/types/rbac.types";

function getScopeLabel(scope: UserBranchScope): string {
  if (scope.scope_type === "hq_all") {
    return "Toàn hệ thống";
  }
  const branchLabel =
    scope.branch_name ??
    (scope.scope_type === "post_office"
      ? `Bưu cục #${scope.branch_id}`
      : scope.scope_type === "region_center"
        ? `Trung tâm vùng #${scope.branch_id}`
        : `Chi nhánh #${scope.branch_id}`);
  if (scope.warehouse_id !== null) {
    const warehouseLabel =
      scope.warehouse_name ?? `Kho #${scope.warehouse_id}`;
    return `${branchLabel} · ${warehouseLabel}`;
  }
  return branchLabel;
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (typeof payload !== "object" || payload === null || !("data" in payload)) {
    return [];
  }
  const data = (payload as { data?: unknown }).data;
  if (Array.isArray(data)) {
    return data as Record<string, unknown>[];
  }
  if (
    typeof data === "object" &&
    data !== null &&
    "items" in data &&
    Array.isArray((data as { items?: unknown }).items)
  ) {
    return (data as { items: Record<string, unknown>[] }).items;
  }
  return [];
}

export function BranchSwitcher() {
  const token = useAuthStore((state) => state.token);
  const scopes = useBranchScopeStore((state) => state.scopes);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const switchScope = useBranchScopeStore((state) => state.switchScope);
  const hasHqAll = scopes.some((scope) => scope.scope_type === "hq_all");
  const loadedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasHqAll || !token || loadedTokenRef.current === token) {
      return;
    }
    let cancelled = false;
    const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "X-Client-Type": "web_internal",
    };

    async function fetchFirstAvailable(
      endpoints: readonly string[],
    ): Promise<Record<string, unknown>[]> {
      for (const endpoint of endpoints) {
        try {
          const res = await fetch(`${baseUrl}${endpoint}`, { headers });
          if (!res.ok) continue;
          const payload: unknown = await res.json();
          const rows = extractRows(payload);
          if (rows.length > 0) return rows;
        } catch {
          // Thử endpoint tiếp theo
        }
      }
      return [];
    }

    async function loadAllBranchesAndWarehouses() {
      const [branchRows, warehouseRows] = await Promise.all([
        fetchFirstAvailable([
          "/api/v1/branches?per_page=100",
          "/api/v1/public/branches",
        ]),
        fetchFirstAvailable([
          "/api/v1/warehouse/warehouses",
          "/api/v1/warehouses?per_page=100",
        ]),
      ]);

      if (cancelled || branchRows.length === 0) return;
      loadedTokenRef.current = token;

      const warehousesByBranch = new Map<number, Record<string, unknown>[]>();
      for (const wh of warehouseRows) {
        const branchId = Number(wh.branch_id ?? 0);
        if (!branchId) continue;
        const list = warehousesByBranch.get(branchId) ?? [];
        list.push(wh);
        warehousesByBranch.set(branchId, list);
      }

      const hqEntry: UserBranchScope = {
        scope_type: "hq_all",
        branch_id: null,
        warehouse_id: null,
        is_primary: true,
        branch_name: "Toàn hệ thống",
      };

      const branchEntries: UserBranchScope[] = branchRows.flatMap((row): UserBranchScope[] => {
        const branchId = Number(row.id);
        const code = String(row.code ?? "").trim();
        const name = String(row.name ?? "").trim();
        const branchLabel =
          code && name
            ? `${code} · ${name}`
            : name || code || `Chi nhánh #${branchId}`;
        const scopeType: UserBranchScope["scope_type"] =
          row.branch_type === "region_center" ||
          row.branch_type === "regional_hub"
            ? "region_center"
            : row.branch_type === "post_office"
              ? "post_office"
              : "branch";

        const branchWarehouses = warehousesByBranch.get(branchId) ?? [];
        if (branchWarehouses.length === 0) {
          return [
            {
              scope_type: scopeType,
              branch_id: branchId,
              warehouse_id: null,
              is_primary: false,
              branch_name: branchLabel,
            },
          ];
        }

        return branchWarehouses.map((wh) => {
          const whCode = String(wh.code ?? "").trim();
          const whName = String(wh.name ?? "").trim();
          const whLabel =
            whCode && whName
              ? `${whCode} · ${whName}`
              : whName || whCode || `Kho #${wh.id}`;
          return {
            scope_type: scopeType,
            branch_id: branchId,
            warehouse_id: Number(wh.id),
            is_primary: false,
            branch_name: branchLabel,
            warehouse_name: whLabel,
          };
        });
      });

      const nextScopes = [hqEntry, ...branchEntries];
      const current = useBranchScopeStore.getState().activeScope;
      const resolvedActive = current
        ? (nextScopes.find(
            (scope) => getScopeKey(scope) === getScopeKey(current),
          ) ??
          nextScopes.find(
            (scope) =>
              scope.branch_id === current.branch_id &&
              scope.warehouse_id === current.warehouse_id,
          ) ??
          (current.branch_id !== null
            ? nextScopes.find(
                (scope) => scope.branch_id === current.branch_id,
              )
            : undefined) ??
          hqEntry)
        : hqEntry;

      useBranchScopeStore.setState({
        scopes: nextScopes,
        activeScope: resolvedActive,
        activeBranchId: resolvedActive.branch_id,
        activeWarehouseId: resolvedActive.warehouse_id,
      });
    }

    void loadAllBranchesAndWarehouses();
    return () => {
      cancelled = true;
    };
  }, [hasHqAll, token]);

  const isSingleLockedScope = !hasHqAll && scopes.length <= 1;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Label
        htmlFor="active-branch"
        className="hidden whitespace-nowrap text-xs text-muted-foreground sm:inline"
      >
        Phạm vi
      </Label>
      {isSingleLockedScope ? (
        <div
          id="active-branch"
          className="flex h-9 max-w-[180px] items-center gap-1.5 rounded-md border bg-muted/50 px-3 text-xs font-medium text-foreground sm:max-w-[270px]"
          title={activeScope ? getScopeLabel(activeScope) : "Chưa có phạm vi"}
        >
          <Building2
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="truncate">
            {activeScope ? getScopeLabel(activeScope) : "Chưa có phạm vi"}
          </span>
        </div>
      ) : (
        <Select
          value={activeScope ? getScopeKey(activeScope) : ""}
          onValueChange={switchScope}
          disabled={scopes.length === 0}
        >
          <SelectTrigger
            id="active-branch"
            className="h-9 max-w-[170px] truncate sm:max-w-[320px] [&>span]:truncate"
            aria-label="Chi nhánh, bưu cục hoặc kho đang thao tác"
          >
            <SelectValue placeholder="Chưa có phạm vi" />
          </SelectTrigger>
          <SelectContent>
            {scopes.map((scope) => (
              <SelectItem
                key={getScopeKey(scope)}
                value={getScopeKey(scope)}
              >
                {getScopeLabel(scope)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

