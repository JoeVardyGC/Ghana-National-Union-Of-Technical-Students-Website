import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { logAuditAction } from '@/lib/audit';
import { ADMIN_ROLES, getAdminSessionFor, normalizeRole } from '@/lib/auth';
import { hashPassword, validateNewPassword } from '@/lib/password';

export const dynamic = 'force-dynamic';

// PUT: Update admin user (Protected)
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSessionFor('/admin/users');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized. Admin session required.' }, { status: 401 });
    }

    const resolvedParams = await params;
    const userId = Number(resolvedParams.id);
    const body = await request.json();

    const {
      name,
      email,
      password,
      role,
      avatar,
    } = body;

    if (!name || !email || typeof name !== 'string' || typeof email !== 'string') {
      return NextResponse.json({ error: 'Name and email are required' }, { status: 400 });
    }

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: 'Invalid user.' }, { status: 400 });
    }

    // A missing role keeps the current one; it never silently becomes Super Admin
    const existing = await query('SELECT id, role FROM users WHERE id = ?', [userId]);
    const current = (existing || []).find((u: any) => Number(u.id) === userId);
    if (!current) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const roleGiven = role !== undefined && role !== null && role !== '';
    const knownRole = roleGiven ? normalizeRole(role) : normalizeRole(current.role);
    if (roleGiven && !knownRole) {
      return NextResponse.json({ error: `Role must be one of: ${ADMIN_ROLES.join(', ')}.` }, { status: 400 });
    }
    const roleToSave = knownRole || current.role;

    // The primary account and your own account must stay Super Admin, so nobody locks the union out
    if ((userId === 1 || userId === session.id) && roleToSave !== 'Super Admin') {
      return NextResponse.json(
        { error: 'The primary Super Admin and your own account must keep the Super Admin role.' },
        { status: 400 }
      );
    }

    if (typeof password === 'string' && password.trim() !== '') {
      const passwordError = validateNewPassword(password);
      if (passwordError) {
        return NextResponse.json({ error: passwordError }, { status: 400 });
      }
      const hashedPassword = await hashPassword(password);
      await query(
        `UPDATE users SET
          full_name = ?,
          email = ?,
          password = ?,
          role = ?
         WHERE id = ?`,
        [
          name,
          email.toLowerCase().trim(),
          hashedPassword,
          roleToSave,
          userId,
        ]
      );
    } else {
      await query(
        `UPDATE users SET 
          full_name = ?, 
          email = ?, 
          role = ?
         WHERE id = ?`,
        [
          name,
          email.toLowerCase().trim(),
          roleToSave,
          userId,
        ]
      );
    }

    const userName = session.name || session.username || 'Comrade Joe Vardy';
    const userRole = session.role || 'Super Admin';

    await logAuditAction(
      userName,
      userRole,
      'UPDATE_USER',
      email,
      `Updated user account (#${userId}): "${name}" (${roleToSave})`
    );

    return NextResponse.json({ success: true, message: 'User account updated successfully' });
  } catch (error: any) {
    console.error('Error updating user:', error);
    return NextResponse.json({ error: 'Failed to update user account' }, { status: 500 });
  }
}

// DELETE: Delete admin user (Protected)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSessionFor('/admin/users');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized. Admin session required.' }, { status: 401 });
    }

    const resolvedParams = await params;
    const userId = Number(resolvedParams.id);

    // Safeguard: Never delete user ID 1 or the currently active user
    if (userId === 1 || session?.id === userId) {
      return NextResponse.json({ error: 'Cannot delete primary Super Admin or currently logged-in account' }, { status: 403 });
    }

    await query('DELETE FROM users WHERE id = ?', [userId]);

    const userName = session.name || session.username || 'Comrade Joe Vardy';
    const userRole = session.role || 'Super Admin';

    await logAuditAction(
      userName,
      userRole,
      'DELETE_USER',
      `User #${userId}`,
      `Removed admin user account #${userId}`
    );

    return NextResponse.json({ success: true, message: 'User account deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting user:', error);
    return NextResponse.json({ error: 'Failed to delete user account' }, { status: 500 });
  }
}
