import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { serviceClient } from '../shared/compat';
import { can, isRole, type Permission, type Role } from './roles';

const COOKIE = 'frankie_admin';
const HOURS = 8;

export interface Admin {
  id: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

// Signed with a key derived from the service role key, so there is no extra secret to set up.
function sign(payload: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  const key = createHmac('sha256', secret).update('hi-frankie-admin-session-v1').digest();
  return createHmac('sha256', key).update(payload).digest();
}

export async function startSession(userId: string) {
  const payload = `${userId}.${Date.now()}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload).toString('base64url')}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/admin',
    maxAge: HOURS * 3600,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: '/admin' });
}

function readSession(value?: string) {
  const [userId, started, signature, ...rest] = (value ?? '').split('.');
  if (!userId || !started || !signature || rest.length) return null;
  const given = Buffer.from(signature, 'base64url');
  const expected = sign(`${userId}.${started}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const startedAt = Number(started);
  return startedAt + HOURS * 3600_000 > Date.now() ? { userId, startedAt } : null;
}

export async function getMembership(userId: string) {
  const { data, error } = await serviceClient()
    .from('admin_users')
    .select('role, must_change_password, sessions_valid_from')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && isRole(data.role) ? { ...data, role: data.role } : null;
}

// Checked against the database on every request, so a new role, a removal or a block works at once.
export const currentAdmin = cache(async (): Promise<Admin | null> => {
  const session = readSession((await cookies()).get(COOKIE)?.value);
  if (!session) return null;
  // Both at once: each is a trip to the database.
  const [membership, { data }] = await Promise.all([
    getMembership(session.userId),
    serviceClient().auth.admin.getUserById(session.userId),
  ]);
  // '-infinity' (never reset) isn't a date, so the comparison is false and the session stands.
  if (!membership || session.startedAt < Date.parse(membership.sessions_valid_from)) return null;
  const bannedUntil = data.user?.banned_until;
  if (!data.user || (bannedUntil && new Date(bannedUntil) > new Date())) return null;
  return {
    id: session.userId,
    email: data.user.email ?? '',
    role: membership.role,
    mustChangePassword: membership.must_change_password,
  };
});

/** Call at the top of every admin page and action: a layout check alone can be skipped. */
export async function requireAdmin(permission?: Permission): Promise<Admin> {
  const admin = (await currentAdmin()) ?? redirect('/admin/login');
  if (admin.mustChangePassword) redirect('/admin/password');
  if (permission && !can(admin.role, permission)) redirect('/admin');
  return admin;
}
