import { NextResponse } from 'next/server';
import { backendJson } from '@/lib/backend';
import { sanitizeTrackPayload } from '@/lib/track';

export async function GET(_request, context) {
  const { ticket } = await context.params;
  if (!ticket || !/^[A-Za-z0-9_-]{3,64}$/.test(ticket)) {
    return NextResponse.json({ error: 'Invalid ticket id.' }, { status: 400 });
  }

  const res = await backendJson(`/enquiries/${encodeURIComponent(ticket)}`);
  if (res.offline) {
    return NextResponse.json({ error: res.error, offline: true }, { status: 503 });
  }
  if (!res.ok) {
    return NextResponse.json({ error: res.error || 'Ticket not found.' }, { status: res.status });
  }

  return NextResponse.json(sanitizeTrackPayload(res.data));
}
