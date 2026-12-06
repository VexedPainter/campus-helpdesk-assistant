import { NextResponse } from 'next/server';
import { proxyStaffJson } from '@/lib/staffApi';

export async function POST(request, context) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{3,64}$/.test(id)) {
    return NextResponse.json({ error: 'Invalid ticket id.' }, { status: 400 });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  return proxyStaffJson(request, `/enquiries/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body,
    timeoutMs: 15000,
  });
}
