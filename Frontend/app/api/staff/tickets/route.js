import { proxyStaffJson } from '@/lib/staffApi';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const qs = new URLSearchParams();
  const status = searchParams.get('status');
  const limit = searchParams.get('limit');
  if (status) qs.set('status', status);
  if (limit) qs.set('limit', limit);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return proxyStaffJson(request, `/enquiries${suffix}`);
}
