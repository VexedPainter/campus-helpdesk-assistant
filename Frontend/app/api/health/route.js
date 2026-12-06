import { NextResponse } from 'next/server';
import { backendJson } from '@/lib/backend';

export async function GET() {
  const res = await backendJson('/health', { requireKey: false, timeoutMs: 3000 });
  const online = Boolean(res.ok && !res.offline && res.data);
  return NextResponse.json({ online });
}
