import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, SESSION_TTL_SECONDS, signSessionToken, verifyPasscode } from '@/lib/auth';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
  const expected = process.env.STAFF_PASSCODE || '';
  if (!expected || !process.env.SESSION_SECRET) {
    return NextResponse.json({ error: 'Staff authentication is not configured.' }, { status: 500 });
  }

  if (!verifyPasscode(passcode, expected)) {
    return NextResponse.json({ error: 'Invalid passcode.' }, { status: 401 });
  }

  const token = signSessionToken({ role: 'staff' });
  const isHttps = request.nextUrl?.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    secure: isHttps,
  });
  return response;
}
