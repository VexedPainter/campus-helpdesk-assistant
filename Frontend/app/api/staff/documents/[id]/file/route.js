import { NextResponse } from 'next/server';
import { backendFetch } from '@/lib/backend';
import { requireStaff } from '@/lib/staffApi';

export async function GET(request, context) {
  const denied = requireStaff(request);
  if (denied) return denied;

  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9._-]{1,80}$/.test(id)) {
    return NextResponse.json({ error: 'Invalid document id.' }, { status: 400 });
  }

  const res = await backendFetch(`/documents/${encodeURIComponent(id)}/file`, { timeoutMs: 15000 });
  if (res.offline) {
    return NextResponse.json({ error: res.error, offline: true }, { status: 503 });
  }
  if (!res.ok) {
    return NextResponse.json({ error: `Document not found (${res.status}).` }, { status: res.status });
  }

  const bytes = await res.response.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': res.response.headers.get('content-type') || 'application/pdf',
      'Content-Disposition': `inline; filename="${id}.pdf"`,
      'Cache-Control': 'private, max-age=300',
    },
  });
}
