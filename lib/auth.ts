import { cookies } from 'next/headers';
import { AdminSessionUser, hasModulePermission } from './authTypes';
import { SESSION_COOKIE_NAME, verifySessionToken } from './session';
import { query } from './db';

export * from './authTypes';

export async function getAdminSession(): Promise<AdminSessionUser | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
    return await verifySessionToken(sessionCookie?.value);
  } catch {
    return null;
  }
}

/**
 * The signed-in admin, but only if their role may use the given admin module
 * (e.g. '/admin/news'). Returns null otherwise, so API routes reject the request
 * exactly as they do for a visitor who is not signed in.
 *
 * The role is re-read from the users table on every call, so a deleted or
 * demoted admin loses API access at once instead of when their 7-day cookie expires.
 */
export async function getAdminSessionFor(modulePath: string): Promise<AdminSessionUser | null> {
  const session = await getAdminSession();
  if (!session) return null;

  let currentRole: string;
  try {
    const rows = await query<{ id: number | string; role?: string | null }>(
      'SELECT id, role FROM users WHERE id = ?',
      [session.id]
    );
    // Match in code too: the local JSON fallback engine has limited WHERE support
    const row = rows.find((u) => Number(u.id) === Number(session.id));
    if (!row) return null;
    currentRole = String(row.role || 'Press & Media'); // same default as login
  } catch (error) {
    console.error('[auth] Could not confirm admin role:', error);
    return null;
  }

  if (!hasModulePermission(currentRole, modulePath)) return null;
  return { ...session, role: currentRole };
}
