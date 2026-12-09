import { useMemo } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { USE_MOCK } from '@/core/api/axiosClient';
import { useAuthStore } from '@/core/stores/useAuthStore';
import { useBranchScopeStore } from '@/core/stores/useBranchScopeStore';
import { incidentService } from '../api/shipmentIncidents.api';
import { IncidentWorkspace } from '../components/IncidentWorkspace';
import type { IncidentSession } from '../types/shipmentIncidents.types.ts';

export function ShipmentIncidentsPage() {
  const auth = useAuthStore();
  const branch = useBranchScopeStore();
  const isSystemAdmin = auth.user?.user_type === 'system_dev' || auth.permissions.includes('*');
  const canRead = USE_MOCK || isSystemAdmin || auth.hasPermission('shipment.read') || auth.hasPermission('compensation.read');
  const canCreate = USE_MOCK
    ? canRead
    : (isSystemAdmin || auth.hasPermission('shipment.update_status') || auth.hasPermission('compensation.create'));
  const canUpdate = USE_MOCK
    ? canRead
    : (isSystemAdmin || auth.hasPermission('shipment.update_status') || auth.hasPermission('compensation.create') || auth.hasPermission('compensation.approve'));
  const mockBranchId = branch.activeScope && ['branch', 'post_office'].includes(branch.activeScope.scope_type)
    ? branch.activeScope.branch_id
    : branch.scopes.find(scope => ['branch', 'post_office'].includes(scope.scope_type))?.branch_id ?? null;
  const activeBranchId = USE_MOCK ? mockBranchId : branch.activeBranchId;
  const activeScopeType = USE_MOCK && activeBranchId !== branch.activeBranchId
    ? branch.scopes.find(scope => scope.branch_id === activeBranchId && ['branch', 'post_office'].includes(scope.scope_type))?.scope_type ?? ''
    : branch.activeScope?.scope_type ?? '';
  const session = useMemo<IncidentSession>(() => ({
    key: JSON.stringify([auth.user?.public_id, auth.token, auth.permissions, activeBranchId, activeScopeType, branch.scopes]),
    actorId: USE_MOCK ? (activeBranchId === 4 ? '23' : '21') : (auth.user?.public_id ?? null),
    authenticated: auth.isAuthenticated,
    branchId: activeBranchId === null ? null : String(activeBranchId),
    scopeType: activeScopeType,
    allowedBranchIds: branch.scopes.filter(s => s.branch_id !== null && ['branch', 'post_office'].includes(s.scope_type)).map(s => String(s.branch_id)),
    capabilities: {
      read: canRead,
      create: canCreate,
      assign: canUpdate,
      handoff: canUpdate,
    },
  }), [auth.user, auth.token, auth.permissions, auth.isAuthenticated, activeBranchId, activeScopeType, branch.scopes, canRead, canCreate, canUpdate]);
  if (!session.authenticated || !session.capabilities.read) {
    return <EmptyState title="Không có quyền xem sự cố" description="Tài khoản cần quyền xem hồ sơ sự cố trong phạm vi được cấp." />;
  }
  return <IncidentWorkspace key={session.key} service={incidentService} session={session} />;
}