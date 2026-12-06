import test from 'node:test';
import assert from 'node:assert/strict';
import { fact } from '../lib/facts.js';
import { verifyPasscode, signSessionToken, verifySessionToken, SESSION_TTL_SECONDS } from '../lib/auth.js';
import { validateEnquiryInput } from '../lib/validation.js';
import { createRateLimiter } from '../lib/rateLimit.js';
import { sanitizeTrackPayload } from '../lib/track.js';
import { buildPipelineStages, mapTraceNodeToStageIndex } from '../lib/stages.js';

test('facts: returns verified facts and throws on unverified/missing', () => {
  assert.equal(fact('project.name'), 'Campus Helpdesk Assistant');
  assert.match(fact('project.institution'), /Greenfield Institute of Technology/);
  assert.equal(fact('project.eval.score'), '16 of 16 test scenarios pass');
  assert.throws(() => fact('missing.fact.id'), /missing\.fact\.id/);
});

test('auth: verifyPasscode constant-time comparison', () => {
  assert.equal(verifyPasscode('secret-123', 'secret-123'), true);
  assert.equal(verifyPasscode('secret-124', 'secret-123'), false);
  assert.equal(verifyPasscode('short', 'secret-123'), false);
  assert.equal(verifyPasscode('', 'secret-123'), false);
  assert.equal(verifyPasscode('secret-123', ''), false);
});

test('auth: HMAC session token signing, verification, tampering, and expiry', () => {
  const secret = 'test-session-secret-0123456789abcdef';
  const now = 1700000000;
  const token = signSessionToken({ role: 'staff', iat: now }, secret);

  const ok = verifySessionToken(token, secret, now + 60);
  assert.equal(ok.valid, true);
  assert.equal(ok.payload.role, 'staff');
  assert.equal(ok.payload.exp, now + SESSION_TTL_SECONDS);

  // Tampered signature
  const [p, s] = token.split('.');
  const badSig = `${p}.${s.slice(0, -2)}aa`;
  assert.equal(verifySessionToken(badSig, secret, now + 60).valid, false);

  // Wrong secret
  assert.equal(verifySessionToken(token, 'wrong-secret', now + 60).valid, false);

  // Expired
  assert.equal(verifySessionToken(token, secret, now + SESSION_TTL_SECONDS + 1).valid, false);
});

test('validation: enquiry input rules', () => {
  const valid = validateEnquiryInput({
    student_name: '  Aarav Sharma  ',
    student_email: 'aarav@example.edu',
    question: 'What is the minimum attendance required for semester exams?',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data.channel, 'web');
  assert.equal(valid.data.student_name, 'Aarav Sharma');

  const invalid = validateEnquiryInput({
    student_name: 'A',
    student_email: 'not-an-email',
    question: 'Too short',
  });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.student_name);
  assert.ok(invalid.errors.student_email);
  assert.ok(invalid.errors.question);
});

test('rateLimit: 5 requests per minute per IP', () => {
  const limiter = createRateLimiter({ limit: 5, windowMs: 60_000 });
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.check('10.0.0.1', t0 + i * 1000).allowed, true);
  }
  const blocked = limiter.check('10.0.0.1', t0 + 5000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Different IP is unaffected
  assert.equal(limiter.check('10.0.0.2', t0 + 5000).allowed, true);

  // Window expires after 60s
  assert.equal(limiter.check('10.0.0.1', t0 + 61_000).allowed, true);
});

test('track: sanitizeTrackPayload strips private fields', () => {
  const sanitized = sanitizeTrackPayload({
    ticket_id: 'TKT-101',
    status: 'EMAIL_VERIFIED',
    student_email: 'private@example.edu',
    draft: 'Sensitive draft text',
    final_answer: 'Sensitive final answer',
    evidence: [{ chunk_id: 'c1' }],
    created_at: '2026-12-06T00:00:00Z',
    updated_at: '2026-12-06T00:05:00Z',
    email_status: { verified: true, sent_at: '2026-12-06T00:04:00Z' },
  });

  assert.deepEqual(Object.keys(sanitized).sort(), [
    'created_at',
    'emailDelivered',
    'stages',
    'status',
    'ticket_id',
    'updated_at',
  ]);
  assert.equal(sanitized.emailDelivered, true);
  assert.equal(sanitized.student_email, undefined);
  assert.equal(sanitized.draft, undefined);
  assert.equal(sanitized.final_answer, undefined);
});

test('stages: maps known trace nodes and ignores unknown nodes', () => {
  assert.equal(mapTraceNodeToStageIndex('triage_node'), 1);
  assert.equal(mapTraceNodeToStageIndex('hybrid_retrieve'), 2);
  assert.equal(mapTraceNodeToStageIndex('a2a_specialist'), 3);
  assert.equal(mapTraceNodeToStageIndex('response_reviewer'), 4);
  assert.equal(mapTraceNodeToStageIndex('escalation_gate'), 5);
  assert.equal(mapTraceNodeToStageIndex('n8n_webhook_dispatch'), 7);
  assert.equal(mapTraceNodeToStageIndex('email_status_check'), 8);
  assert.equal(mapTraceNodeToStageIndex('totally_unknown_node'), -1);

  const stages = buildPipelineStages({
    status: 'PROCESSING',
    created_at: '2026-12-06T00:00:00Z',
    trace: [
      { node: 'triage', ts: '2026-12-06T00:00:01Z' },
      { node: 'retrieve', ts: '2026-12-06T00:00:02Z' },
      { node: 'unknown_internal_step', ts: '2026-12-06T00:00:03Z' },
    ],
  });
  assert.equal(stages.length, 9);
  assert.equal(stages[0].done, true);
  assert.equal(stages[1].done, true);
  assert.equal(stages[2].active, true);
  assert.equal(stages[3].done, false);
});
