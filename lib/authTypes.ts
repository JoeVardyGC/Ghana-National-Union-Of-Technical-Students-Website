export type AdminRole =
  | 'Super Admin'
  | 'Press & Media'
  | 'Innovation Director'
  | 'Financial Secretary';

export const ADMIN_ROLES: readonly AdminRole[] = [
  'Super Admin',
  'Press & Media',
  'Innovation Director',
  'Financial Secretary',
];

export interface AdminSessionUser {
  id: number;
  username: string;
  name: string;
  role: AdminRole | string;
  email: string;
}

/** Maps a stored role (any spacing/case) to a known role, or null if it is not one. */
export function normalizeRole(role: unknown): AdminRole | null {
  if (typeof role !== 'string') return null;
  const clean = role.trim().toLowerCase();
  return ADMIN_ROLES.find((r) => r.toLowerCase() === clean) || null;
}

/**
 * Role-Based Access Control (RBAC) Module Permission Checker.
 * Used by the admin menu, the /admin page guard (proxy.ts) and the admin API routes.
 * Pages every signed-in admin needs: '/admin' (dashboard).
 * Unknown roles get the dashboard only.
 */
export function hasModulePermission(role: AdminRole | string, path: string): boolean {
  if (path === '/admin' || path === '/admin/') return true;

  const known = normalizeRole(role);
  const inModule = (base: string) => path === base || path.startsWith(`${base}/`);

  if (known === 'Super Admin') return true;

  if (known === 'Press & Media') {
    return inModule('/admin/news') || inModule('/admin/about') || inModule('/admin/gallery');
  }

  if (known === 'Innovation Director') {
    return inModule('/admin/innovations') || inModule('/admin/opportunities');
  }

  if (known === 'Financial Secretary') {
    return inModule('/admin/scholarships') || inModule('/admin/resources');
  }

  return false;
}
