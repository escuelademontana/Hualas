import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { isAllowedCookieMutationOrigin } from '@/lib/security/csrf';

function hasSessionCookie(request: NextRequest) {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.includes('next-auth.session-token'));
}

const TRANSPORT_ONLY_ALLOWED = [
  '/transporte',
  '/login',
  '/forgot-password',
  '/reset-password',
  '/api/auth',
  '/api/transporte',
];

function isTransportOnlyPath(pathname: string) {
  return TRANSPORT_ONLY_ALLOWED.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

export async function middleware(request: NextRequest) {
  if (
    request.nextUrl.pathname === '/' &&
    (request.method === 'POST' || request.method === 'OPTIONS')
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/api/mercadopago/notifications';
    return NextResponse.rewrite(url);
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  if (
    token?.accessScope === 'TRANSPORT_ONLY' &&
    !isTransportOnlyPath(request.nextUrl.pathname)
  ) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'transport_scope_only' },
        { status: 403 }
      );
    }
    const url = request.nextUrl.clone();
    url.pathname = '/transporte';
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (
    !isAllowedCookieMutationOrigin({
      method: request.method,
      pathname: request.nextUrl.pathname,
      requestOrigin: request.headers.get('origin'),
      requestHost: request.headers.get('host'),
      hasSessionCookie: hasSessionCookie(request),
    })
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/api/:path*',
    '/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
};
