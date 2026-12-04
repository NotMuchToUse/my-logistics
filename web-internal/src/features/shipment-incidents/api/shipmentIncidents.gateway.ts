import axiosClient from '@/core/api/axiosClient';
import { incidentSchema, filtersSchema } from '../schemas/shipmentIncidents.schema.ts';
import { z } from 'zod';
import type { IncidentService } from '../types/shipmentIncidents.types.ts';

export function selectIncidentService(mockMode: boolean, mock: IncidentService): IncidentService {
  if (mockMode) return mock;
  const live: IncidentService = {
    async list(_session, input) {
      const filters = filtersSchema.parse(input);
      const response = await axiosClient.get('/api/v1/shipment-incidents', {
        params: { status: filters.status || undefined, incident_type: filters.incident_type || undefined, severity: filters.severity || undefined, tracking_code: filters.search || undefined, page: filters.page, per_page: filters.per_page },
      });
      const body = response.data;
      return { ...body, data: z.array(incidentSchema).parse(body.data.map((row: Record<string, unknown>) => ({
        ...row,
        id: String(row.id ?? row.shipment_id ?? 1),
        shipment_id: String(row.shipment_public_id ?? row.shipment_id ?? 1),
        assigned_handler_id: row.responsible_user_id ?? null,
        evidence_urls: Array.isArray(row.evidence_urls) ? row.evidence_urls : [],
        version: Number(row.version ?? 1),
      }))) };
    },
    async detail(_session, id) {
      const response = await axiosClient.get(`/api/v1/shipment-incidents/${encodeURIComponent(id)}`);
      return { ...response.data, data: incidentSchema.parse({ ...response.data.data, id: String(response.data.data.id ?? 1), shipment_id: String(response.data.data.shipment_public_id ?? 1), assigned_handler_id: response.data.data.responsible_user_id ?? null, evidence_urls: response.data.data.evidence_urls ?? [], version: Number(response.data.data.version ?? 1) }) };
    },
    async options() {
      const response = await axiosClient.get('/api/v1/shipment-incidents/options');
      return response.data;
    },
    async create(_session, input, key) {
      const response = await axiosClient.post('/api/v1/shipment-incidents', {
        shipment_identifier: input.shipment_id,
        incident_type: input.incident_type,
        severity: input.severity,
        description: input.description,
        evidence_urls: input.evidence_urls,
      }, { headers: { 'Idempotency-Key': key } });
      return { ...response.data, data: incidentSchema.parse({ ...response.data.data, id: String(response.data.data.id ?? 1), shipment_id: String(response.data.data.shipment_public_id ?? 1), assigned_handler_id: response.data.data.responsible_user_id ?? null, evidence_urls: response.data.data.evidence_urls ?? [], version: Number(response.data.data.version ?? 1) }) };
    },
    async assign(_session, id, input, key) {
      const response = await axiosClient.patch(`/api/v1/shipment-incidents/${encodeURIComponent(id)}`, {
        responsible_user_id: input.responsible_user_id,
        resolution_note: input.resolution_note,
      }, { headers: { 'Idempotency-Key': key } });
      return { ...response.data, data: incidentSchema.parse({ ...response.data.data, id: String(response.data.data.id ?? 1), shipment_id: String(response.data.data.shipment_public_id ?? 1), assigned_handler_id: response.data.data.responsible_user_id ?? null, evidence_urls: response.data.data.evidence_urls ?? [], version: Number(response.data.data.version ?? 1) }) };
    },
    async handoff(_session, id, version, key) {
      const response = await axiosClient.patch(`/api/v1/shipment-incidents/${encodeURIComponent(id)}`, { status: 'investigating', resolution_note: `Chuyển xử lý (phiên bản ${version}).` }, { headers: { 'Idempotency-Key': key } });
      return { ...response.data, data: incidentSchema.parse({ ...response.data.data, id: String(response.data.data.id ?? 1), shipment_id: String(response.data.data.shipment_public_id ?? 1), assigned_handler_id: response.data.data.responsible_user_id ?? null, evidence_urls: response.data.data.evidence_urls ?? [], version: Number(response.data.data.version ?? 1) }) };
    },
  };
  return live;
}
