import axiosClient from '@/core/api/axiosClient';
import { incidentSchema, filtersSchema } from '../schemas/shipmentIncidents.schema.ts';
import { INCIDENT_TYPES, SEVERITIES, STATUSES } from '../constants/shipmentIncidents.constants.ts';
import { z } from 'zod';
import type { IncidentService } from '../types/shipmentIncidents.types.ts';

const TYPE_ALIASES: Record<string, (typeof INCIDENT_TYPES)[number]> = {
  damaged: 'damaged',
  damage: 'damaged',
  broken: 'damaged',
  lost: 'lost',
  lost_package: 'lost',
  missing: 'lost',
  wet_contaminated: 'wet_contaminated',
  wet: 'wet_contaminated',
  contaminated: 'wet_contaminated',
  wrong_delivery: 'wrong_delivery',
  wrong_address: 'wrong_delivery',
  misdelivery: 'wrong_delivery',
  delay_critical: 'delay_critical',
  delay: 'delay_critical',
  delayed: 'delay_critical',
  late: 'delay_critical',
  other: 'other',
};

function normalizeIncidentType(raw: unknown): (typeof INCIDENT_TYPES)[number] {
  const key = String(raw ?? '').trim().toLowerCase();
  if (key in TYPE_ALIASES) return TYPE_ALIASES[key];
  if ((INCIDENT_TYPES as readonly string[]).includes(key)) {
    return key as (typeof INCIDENT_TYPES)[number];
  }
  return 'other';
}

function normalizeSeverity(raw: unknown): (typeof SEVERITIES)[number] {
  const key = String(raw ?? '').trim().toLowerCase();
  if ((SEVERITIES as readonly string[]).includes(key)) {
    return key as (typeof SEVERITIES)[number];
  }
  return 'medium';
}

function normalizeStatus(raw: unknown): (typeof STATUSES)[number] {
  const key = String(raw ?? '').trim().toLowerCase();
  if ((STATUSES as readonly string[]).includes(key)) {
    return key as (typeof STATUSES)[number];
  }
  return 'reported';
}

function normalizeIncidentRow(row: Record<string, unknown>) {
  return incidentSchema.parse({
    ...row,
    id: String(row.id ?? '1'),
    shipment_id: String(row.shipment_id ?? '1'),
    branch_id: String(row.branch_id ?? '1'),
    branch_name: row.branch_name ? String(row.branch_name) : null,
    incident_type: normalizeIncidentType(row.incident_type),
    severity: normalizeSeverity(row.severity),
    status: normalizeStatus(row.status),
    reported_by: String(row.reported_by ?? '1'),
    responsible_user_id:
      row.responsible_user_id === null || row.responsible_user_id === undefined
        ? null
        : String(row.responsible_user_id),
    assigned_handler_id:
      row.responsible_user_id === null || row.responsible_user_id === undefined
        ? null
        : String(row.responsible_user_id),
    evidence_urls: Array.isArray(row.evidence_urls) ? row.evidence_urls : [],
    version: Number(row.version ?? 1),
  });
}

export function selectIncidentService(mockMode: boolean, mock: IncidentService): IncidentService {
  if (mockMode) return mock;
  const live: IncidentService = {
    async list(_session, input) {
      const filters = filtersSchema.parse(input);
      const response = await axiosClient.get('/api/v1/shipment-incidents', {
        params: {
          status: filters.status || undefined,
          incident_type: filters.incident_type || undefined,
          severity: filters.severity || undefined,
          responsible_user_id: filters.responsible_user_id || undefined,
          tracking_code: filters.search || undefined,
          page: filters.page,
          per_page: filters.per_page,
        },
      });
      const body = response.data;
      const rows = Array.isArray(body?.data) ? body.data : [];
      return {
        ...body,
        data: z.array(incidentSchema).parse(rows.map((row: Record<string, unknown>) => normalizeIncidentRow(row))),
      };
    },
    async detail(_session, id) {
      const response = await axiosClient.get(`/api/v1/shipment-incidents/${encodeURIComponent(id)}`);
      return {
        ...response.data,
        data: normalizeIncidentRow(response.data.data as Record<string, unknown>),
      };
    },
    async options() {
      const response = await axiosClient.get('/api/v1/shipment-incidents/options');
      const raw = (response.data?.data ?? {}) as Record<string, unknown>;
      return {
        ...response.data,
        data: {
          branches: Array.isArray(raw.branches)
            ? raw.branches.map((b: Record<string, unknown>) => ({
                id: String(b.id),
                name: String(b.name ?? ''),
              }))
            : [],
          shipments: Array.isArray(raw.shipments)
            ? raw.shipments.map((s: Record<string, unknown>) => ({
                id: String(s.id),
                branch_id: String(s.branch_id ?? '1'),
                tracking_code: String(s.tracking_code ?? ''),
                parcel_summary: String(s.parcel_summary ?? ''),
              }))
            : [],
          staff: Array.isArray(raw.staff)
            ? raw.staff.map((u: Record<string, unknown>) => ({
                id: String(u.id),
                branch_id: String(u.branch_id ?? '1'),
                full_name: String(u.full_name ?? ''),
                employee_code: String(u.employee_code ?? ''),
                eligible: Boolean(u.eligible ?? true),
                user_type: String(u.user_type ?? 'staff'),
              }))
            : [],
        },
      };
    },
    async create(_session, input, key) {
      const response = await axiosClient.post(
        '/api/v1/shipment-incidents',
        {
          shipment_identifier: input.shipment_id,
          incident_type: input.incident_type,
          severity: input.severity,
          description: input.description,
          evidence_urls: input.evidence_urls,
        },
        { headers: { 'Idempotency-Key': key } },
      );
      return {
        ...response.data,
        data: normalizeIncidentRow(response.data.data as Record<string, unknown>),
      };
    },
    async assign(_session, id, input, key) {
      const response = await axiosClient.patch(
        `/api/v1/shipment-incidents/${encodeURIComponent(id)}`,
        {
          responsible_user_id: input.responsible_user_id,
          resolution_note: input.resolution_note,
          status: input.responsible_user_id ? 'investigating' : undefined,
        },
        { headers: { 'Idempotency-Key': key } },
      );
      return {
        ...response.data,
        data: normalizeIncidentRow(response.data.data as Record<string, unknown>),
      };
    },
    async handoff(_session, id, version, key) {
      const response = await axiosClient.patch(
        `/api/v1/shipment-incidents/${encodeURIComponent(id)}`,
        {
          status: 'investigating',
          resolution_note: `Đã tiếp nhận điều tra & chuyển đề xuất xử lý (phiên bản ${version}).`,
        },
        { headers: { 'Idempotency-Key': key } },
      );
      return {
        ...response.data,
        data: normalizeIncidentRow(response.data.data as Record<string, unknown>),
      };
    },
  };
  return live;
}