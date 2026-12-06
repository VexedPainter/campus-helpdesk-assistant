import { proxyStaffJson } from '@/lib/staffApi';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const ticketId = searchParams.get('ticket_id');
  const suffix = ticketId ? `?ticket_id=${encodeURIComponent(ticketId)}` : '';
  return proxyStaffJson(request, `/a2a/exchanges${suffix}`);
}
