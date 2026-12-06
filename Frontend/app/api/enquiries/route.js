import { NextResponse } from 'next/server';
import { backendJson } from '@/lib/backend';
import { enquiryRateLimiter, getClientIp } from '@/lib/rateLimit';
import { validateEnquiryInput } from '@/lib/validation';

export async function POST(request) {
  const ip = getClientIp(request);
  const limit = enquiryRateLimiter.check(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many enquiries from this IP. Please wait before submitting again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const validated = validateEnquiryInput(body);
  if (!validated.ok) {
    return NextResponse.json({ error: 'Validation failed.', errors: validated.errors }, { status: 400 });
  }

  const res = await backendJson('/enquiries?wait=false', {
    method: 'POST',
    body: validated.data,
  });

  if (res.offline) {
    return NextResponse.json({ error: res.error, offline: true }, { status: 503 });
  }

  return NextResponse.json(res.data ?? { error: res.error }, { status: res.status });
}
