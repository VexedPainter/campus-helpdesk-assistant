import { NextResponse } from 'next/server';
import { backendJson } from '@/lib/backend';

export async function GET() {
  const res = await backendJson('/documents');
  if (res.offline) {
    return NextResponse.json({ error: res.error, offline: true }, { status: 503 });
  }
  return NextResponse.json(res.data ?? { error: res.error }, { status: res.status });
}
