import { buildPipelineStages } from './stages.js';

export function sanitizeTrackPayload(data) {
  if (!data || typeof data !== 'object') return null;
  const emailDelivered = Boolean(data.email_status?.verified || data.status === 'EMAIL_VERIFIED');
  return {
    ticket_id: data.ticket_id,
    status: data.status,
    stages: buildPipelineStages(data),
    created_at: data.created_at ?? null,
    updated_at: data.updated_at ?? null,
    emailDelivered,
  };
}
