export const ESCALATION_INFO = {
  NO_EVIDENCE: {
    label: 'NO_EVIDENCE',
    tone: '',
    explanation: 'No policy document chunks matched the question strongly enough to ground an answer.',
  },
  UNRESOLVED_CONFLICT: {
    label: 'UNRESOLVED_CONFLICT',
    tone: 'chip-warn',
    explanation: 'Two policy documents disagree and neither explicitly supersedes the other.',
  },
  EXCEPTIONAL_CASE: {
    label: 'EXCEPTIONAL_CASE',
    tone: '',
    explanation: 'The enquiry requests an exception, condonation, or case-by-case waiver.',
  },
  REVIEW_FAILED: {
    label: 'REVIEW_FAILED',
    tone: 'chip-danger',
    explanation: 'The Response Reviewer flagged an unsupported claim, missing citation, or policy violation.',
  },
  LOW_CONFIDENCE: {
    label: 'LOW_CONFIDENCE',
    tone: '',
    explanation: 'Retrieval or drafting confidence fell below the auto-clear threshold.',
  },
  OUT_OF_SCOPE: {
    label: 'OUT_OF_SCOPE',
    tone: '',
    explanation: 'The question falls outside the six campus policy documents.',
  },
};

export function getEscalationMeta(code) {
  const key = String(code || '').toUpperCase();
  if (ESCALATION_INFO[key]) return ESCALATION_INFO[key];
  const tone = key.includes('CONFLICT')
    ? 'chip-warn'
    : key.includes('INJECTION') || key.includes('FAIL')
      ? 'chip-danger'
      : '';
  return {
    label: code,
    tone,
    explanation: 'Flagged by the multi-agent pipeline for human staff review.',
  };
}

export function formatRelativeAge(isoDate) {
  if (!isoDate) return '';
  const ms = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'just now';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
