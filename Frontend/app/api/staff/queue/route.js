import { proxyStaffJson } from '@/lib/staffApi';

export async function GET(request) {
  return proxyStaffJson(request, '/approvals/pending');
}
