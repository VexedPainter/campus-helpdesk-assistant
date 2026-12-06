/**
 * Maps backend ticket status and trace node names to the 9-stage student pipeline rail.
 *
 * Documented trace node substring mapping (case-insensitive):
 * - "triage"       -> UNDERSTANDING (Understanding the question)
 * - "retrieve"     -> SEARCHING     (Searching policies)
 * - "specialist"   -> DRAFTING      (Drafting with the Policy Specialist)
 * - "reviewer"     -> REVIEWING     (Reviewing)
 * - "escalat"      -> WAITING       (Waiting for staff approval)
 * - "n8n_webhook"  -> EMAILED       (Email sent)
 * - "email_status" -> EMAIL_VERIFIED (Delivery confirmed)
 *
 * Unknown trace node names are intentionally ignored.
 */

export const PIPELINE_STAGES = [
  { id: 'RECEIVED', label: 'Received' },
  { id: 'UNDERSTANDING', label: 'Understanding the question' },
  { id: 'SEARCHING', label: 'Searching policies' },
  { id: 'DRAFTING', label: 'Drafting with the Policy Specialist' },
  { id: 'REVIEWING', label: 'Reviewing' },
  { id: 'WAITING', label: 'Waiting for staff approval' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'EMAILED', label: 'Email sent' },
  { id: 'EMAIL_VERIFIED', label: 'Delivery confirmed' },
];

const TRACE_SUBSTRING_TO_INDEX = [
  ['triage', 1],
  ['retrieve', 2],
  ['specialist', 3],
  ['reviewer', 4],
  ['escalat', 5],
  ['n8n_webhook', 7],
  ['email_status', 8],
];

const STATUS_TO_MIN_INDEX = {
  RECEIVED: 0,
  PROCESSING: 1,
  AWAITING_APPROVAL: 5,
  APPROVED: 6,
  REJECTED: 5,
  EMAILED: 7,
  EMAIL_VERIFIED: 8,
  FAILED: 0,
};

export function mapTraceNodeToStageIndex(nodeName) {
  if (typeof nodeName !== 'string' || !nodeName) return -1;
  const lower = nodeName.toLowerCase();
  for (const [substr, idx] of TRACE_SUBSTRING_TO_INDEX) {
    if (lower.includes(substr)) return idx;
  }
  return -1;
}

export function buildPipelineStages(data) {
  const status = data?.status || 'RECEIVED';
  const trace = Array.isArray(data?.trace) ? data.trace : [];
  const emailVerified = Boolean(data?.email_status?.verified || status === 'EMAIL_VERIFIED');
  const emailSent = Boolean(data?.email_status?.sent_at || status === 'EMAILED' || emailVerified);

  let highestIndex = STATUS_TO_MIN_INDEX[status] ?? 0;
  const timestamps = new Array(PIPELINE_STAGES.length).fill(null);
  timestamps[0] = data?.created_at ?? null;

  for (const entry of trace) {
    const idx = mapTraceNodeToStageIndex(entry?.node);
    if (idx >= 0) {
      if (idx > highestIndex && status !== 'FAILED' && status !== 'REJECTED') {
        highestIndex = idx;
      }
      if (entry?.ts && !timestamps[idx]) {
        timestamps[idx] = entry.ts;
      }
    }
  }

  if (data?.decided_at && status === 'APPROVED') {
    timestamps[6] = data.decided_at;
  }
  if (data?.email_status?.sent_at) {
    timestamps[7] = data.email_status.sent_at;
    if (highestIndex < 7 && status !== 'REJECTED' && status !== 'FAILED') highestIndex = 7;
  }
  if (data?.email_status?.received_at || emailVerified) {
    timestamps[8] = data?.email_status?.received_at ?? data?.updated_at ?? timestamps[8];
    if (emailVerified) highestIndex = 8;
  }

  return PIPELINE_STAGES.map((stage, idx) => {
    const done =
      status === 'EMAIL_VERIFIED'
        ? true
        : status === 'FAILED' || status === 'REJECTED'
          ? idx < highestIndex
          : idx < highestIndex || (idx === highestIndex && idx === 8);

    const active =
      status !== 'EMAIL_VERIFIED' &&
      status !== 'FAILED' &&
      status !== 'REJECTED' &&
      idx === highestIndex;

    return {
      id: stage.id,
      label: stage.label,
      done,
      active,
      ts: timestamps[idx],
    };
  });
}
