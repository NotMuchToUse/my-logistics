import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import type {
  DemoPermission,
  DemoScopeId,
  DemoSessionContext,
  DemoSessionLifecycle,
} from "../types/system-logs-settings.types.ts";

export interface IsolatedDemoLifecycle extends DemoSessionLifecycle {
  setDemoScope: (scope: DemoScopeId) => void;
  hasPermission: (permission: DemoPermission) => boolean;
}

interface ObservedContext {
  hydrated: boolean;
  authenticated: boolean;
  ready: boolean;
  userPublicId: string | null;
  permissions: readonly string[];
  realScopeKey: string | null;
}

function isDemoScopeId(value: unknown): value is DemoScopeId {
  return value === "demo-scope-a" || value === "demo-scope-b";
}

function observeContext(): ObservedContext {
  const auth = useAuthStore.getState();
  const scope = useBranchScopeStore.getState().activeScope;
  const permissions = Array.isArray(auth.permissions) &&
    auth.permissions.every((permission) => typeof permission === "string")
    ? [...new Set(auth.permissions)].sort()
    : null;
  const userPublicId = typeof auth.user?.public_id === "string" &&
    auth.user.public_id.trim() !== ""
    ? auth.user.public_id
    : null;
  const hydrated = useAuthStore.persist?.hasHydrated() === true;
  const authenticated = auth.isAuthenticated === true;
  const ready =
    hydrated &&
    authenticated &&
    typeof auth.token === "string" &&
    auth.token.trim() !== "" &&
    userPublicId !== null &&
    permissions !== null;

  return {
    hydrated,
    authenticated,
    ready,
    userPublicId,
    permissions: permissions ?? [],
    realScopeKey: scope == null
      ? null
      : JSON.stringify([scope.scope_type, scope.branch_id, scope.warehouse_id]),
  };
}

function sameObservedContext(left: ObservedContext, right: ObservedContext): boolean {
  return left.hydrated === right.hydrated &&
    left.authenticated === right.authenticated &&
    left.ready === right.ready &&
    left.userPublicId === right.userPublicId &&
    left.realScopeKey === right.realScopeKey &&
    left.permissions.length === right.permissions.length &&
    left.permissions.every((permission, index) => permission === right.permissions[index]);
}

export function createDemoSessionLifecycle(
  initialScope: DemoScopeId = "demo-scope-a",
): IsolatedDemoLifecycle {
  if (!isDemoScopeId(initialScope)) {
    throw new RangeError("Phạm vi Demo không hợp lệ.");
  }

  const mockEnabled = import.meta.env.VITE_USE_MOCK === "true";
  let disposed = false;
  let lifecycleId = Symbol();
  let demoScopeId = initialScope;
  let observed = observeContext();
  const listeners = new Set<() => void>();
  const unsubscribeStores: Array<() => void> = [];

  function invalidate(): void {
    lifecycleId = Symbol();
    for (const listener of listeners) listener();
  }

  function refresh(force = false): void {
    if (disposed) return;
    const next = observeContext();
    if (force || !sameObservedContext(observed, next)) {
      observed = next;
      invalidate();
    }
  }

  if (mockEnabled) {
    unsubscribeStores.push(
      useAuthStore.subscribe((current, previous) => {
        refresh(current.token !== previous.token);
      }),
      useBranchScopeStore.subscribe(() => refresh()),
    );
    const persist = useAuthStore.persist;
    if (persist) {
      unsubscribeStores.push(
        persist.onHydrate(() => refresh()),
        persist.onFinishHydration(() => refresh()),
      );
    }
    refresh();
  }

  function getContext(): DemoSessionContext | null {
    if (disposed) return null;
    if (!mockEnabled || !observed.ready || observed.userPublicId === null) {
      return { status: "unavailable", lifecycleId };
    }
    return {
      status: "ready",
      isAuthenticated: true,
      userPublicId: observed.userPublicId,
      lifecycleId,
      demoScopeId,
      permissions: [...observed.permissions],
    };
  }

  return {
    getContext,
    hasPermission(permission) {
      const context = getContext();
      return context?.status === "ready" &&
        (context.permissions.includes("*") || context.permissions.includes(permission));
    },
    setDemoScope(scope) {
      if (!isDemoScopeId(scope)) {
        throw new RangeError("Phạm vi Demo không hợp lệ.");
      }
      if (getContext()?.status !== "ready") {
        throw new Error("Phiên làm việc không khả dụng.");
      }
      if (scope !== demoScopeId) {
        demoScopeId = scope;
        invalidate();
      }
    },
    subscribe(listener) {
      if (disposed) throw new Error("Phiên làm việc đã đóng.");
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const unsubscribe of unsubscribeStores) unsubscribe();
      const currentListeners = [...listeners];
      listeners.clear();
      for (const listener of currentListeners) listener();
    },
  };
}
