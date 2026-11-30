import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/session';
import { hasModulePermission } from '@/lib/authTypes';

/**
 * Guards the /admin pages and redirects /executives to the About page's leadership section. Admin pages outside the signed-in admin's role redirect to /admin. API routes check the session and role themselves via getAdminSessionFor().
 * (Next.js 16 renamed the `middleware` file convention to `proxy`.)
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // /executives has no page of its own: permanently send it to the About page's
  // leadership section (a real 308, so search engines move the link there too)
  if (pathname === '/executives' || pathname === '/executives/') {
    return NextResponse.redirect(new URL('/about#leadership', request.url), 308);
  }

  if (pathname.startsWith('/admin')) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);
    const sessionUser = await verifySessionToken(sessionCookie?.value);
    const hasValidSession = !!sessionUser;

    // Already signed in: skip the login page
    if (pathname === '/admin/login') {
      if (hasValidSession) {
        return NextResponse.redirect(new URL('/admin', request.url));
      }
      return NextResponse.next();
    }

    // Not signed in (or forged/expired cookie): send to login
    if (!hasValidSession) {
      const loginUrl = new URL('/admin/login', request.url);
      if (pathname !== '/admin') {
        loginUrl.searchParams.set('redirect', pathname);
      }
      const response = NextResponse.redirect(loginUrl);
      if (sessionCookie) response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }

    // Signed in, but this module is not part of their role: back to the dashboard
    if (sessionUser && !hasModulePermission(sessionUser.role, pathname)) {
      return NextResponse.redirect(new URL('/admin', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin', '/admin/:path*', '/executives'],
};
