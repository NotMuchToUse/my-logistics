import { USE_MOCK } from '@/core/api/axiosClient';
import fixture from '@/mocks/shipmentIncidents.mock.json';
import { createIncidentMock } from './shipmentIncidents.mock.ts';
import { incidentSchema } from '../schemas/shipmentIncidents.schema.ts';
import { selectIncidentService } from './shipmentIncidents.gateway.ts';
import type { IncidentService } from '../types/shipmentIncidents.types.ts';

export const incidentService: IncidentService = USE_MOCK
  ? selectIncidentService(
      true,
      createIncidentMock(
        fixture.list_response.data.map((row) => incidentSchema.parse(row)),
        fixture.success_response.data,
      ),
    )
  : selectIncidentService(false, null as unknown as IncidentService);
