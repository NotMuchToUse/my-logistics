import { useEffect } from "react";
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

export function BranchSwitcher() {
  const token = useAuthStore((state) => state.token);
  const scopes = useBranchScopeStore((state) => state.scopes);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const switchScope = useBranchScopeStore((state) => state.switchScope);
  const hasHqAll = scopes.some((scope) => scope.scope_type === "hq_all");

  useEffect(() => {
    if (!hasHqAll || scopes.length > 1 || !token) {
      return;
    }
    let cancelled = false;
    const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "X-Client-Type": "web_internal",
    };

    async function loadAllBranches() {
      for (const endpoint of ["/api/v1/branches?per_page=100", "/api/v1/public/branches"]) {
        try {
          const res = await fetch(`${baseUrl}${endpoint}`, { headers });
          if (!res.ok) continue;
          const payload = await res.json();
          const rows = Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload?.data?.items)
              ? payload.data.items
              : [];
          if (rows.length === 0) continue;
          if (cancelled) return;

          const hqEntry: UserBranchScope = {
            scope_type: "hq_all",
            branch_id: null,
            warehouse_id: null,
            is_primary: true,
            branch_name: "Toàn hệ thống",
          };
          const branchEntries: UserBranchScope[] = rows.map(
            (row: Record<string, unknown>) => {
              const code = String(row.code ?? "").trim();
              const name = String(row.name ?? "").trim();
              return {
                scope_type:
                  row.branch_type === "region_center" || row.branch_type === "regional_hub"
                    ? "region_center"
                    : row.branch_type === "post_office"
                      ? "post_office"
                      : "branch",
                branch_id: Number(row.id),
                warehouse_id: null,
                is_primary: false,
                branch_name: code && name ? `${code} · ${name}` : (name || code || `Chi nhánh #${row.id}`),
              };
            },
          );
          useBranchScopeStore.setState({
            scopes: [hqEntry, ...branchEntries],
          });
          return;
        } catch {
          // Thu endpoint tiep theo
        }
      }
    }

    void loadAllBranches();
    return () => {
      cancelled = true;
    };
  }, [hasHqAll, scopes.length, token]);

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
          <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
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
            className="h-9 max-w-[170px] truncate sm:max-w-[270px] [&>span]:truncate"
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