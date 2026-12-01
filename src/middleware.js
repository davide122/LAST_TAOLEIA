import { NextResponse } from 'next/server';

// SECURITY HOTFIX: before this file, every backoffice API was reachable without login.
// Everything under /api is now admin-only, except the endpoints the public site needs.

const PUBLIC_API = [
  { path: '/api/taoleia-agent-stream' },
  { path: '/api/elevenlabs-tts' },
  { path: '/api/open-activity-card' },
  { path: '/api/get-activities', methods: ['GET'] },
  { path: '/api/get-categories', methods: ['GET'] },
  { path: '/api/get-category-translations', methods: ['GET'] },
  { path: '/api/verify' },
  { path: '/api/verify-email' },
  { path: '/api/auth/login' },
  { path: '/api/auth/logout' },
  { path: '/api/auth/check' },
  // The public chat writes its own logs and analytics, but cannot read them back.
  { path: '/api/conversations', methods: ['POST'] },
  { path: '/api/conversations/messages', methods: ['POST'] },
  { path: '/api/conversations/errors', methods: ['POST'] },
  { path: '/api/analytics/sessions', methods: ['POST'] },
  { path: '/api/analytics/interactions', methods: ['POST'] },
  { path: '/api/analytics/card-views', methods: ['POST'] },
];

function isPublicApi(pathname, method) {
  const clean = pathname.replace(/\/+$/, '');
  return PUBLIC_API.some((r) => r.path === clean && (!r.methods || r.methods.includes(method)));
}

function b64urlToBytes(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// Verifies the HS256 JWT issued by /api/auth/login (jsonwebtoken), using Web Crypto.
async function isValidToken(token) {
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    if (header.alg !== 'HS256') return false;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/api/')) {
    if (isPublicApi(pathname, request.method)) return NextResponse.next();
    if (await isValidToken(request.cookies.get('authToken')?.value)) return NextResponse.next();
    return NextResponse.json({ error: 'Non autenticato' }, { status: 401 });
  }

  if (pathname.startsWith('/backoffice') && pathname !== '/backoffice/login') {
    if (await isValidToken(request.cookies.get('authToken')?.value)) return NextResponse.next();
    return NextResponse.redirect(new URL('/backoffice/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*', '/backoffice/:path*'],
};
