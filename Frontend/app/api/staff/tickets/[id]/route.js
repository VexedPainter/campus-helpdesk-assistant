import { NextResponse } from 'next/server';
import { proxyStaffJson } from '@/lib/staffApi';

export async function GET(request, context) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{3,64}$/.test(id)) {
    return NextResponse.json({ error: 'Invalid ticket id.' }, { status: 400 });
  }
  return proxyStaffJson(request, `/enquiries/${encodeURIComponent(id)}`);
}
