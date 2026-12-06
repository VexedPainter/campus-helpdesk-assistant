import { NextResponse } from 'next/server';
import { getSessionFromRequest } from './auth';
import { backendJson } from './backend';

export function requireStaff(request) {
  const session = getSessionFromRequest(request);
  if (!session.valid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function proxyStaffJson(request, path, opts = {}) {
  const denied = requireStaff(request);
  if (denied) return denied;

  const res = await backendJson(path, opts);
  if (res.offline) {
    return NextResponse.json({ error: res.error, offline: true }, { status: 503 });
  }
  return NextResponse.json(res.data ?? { error: res.error }, { status: res.status });
}
