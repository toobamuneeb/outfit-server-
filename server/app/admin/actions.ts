'use server';

import { randomInt } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { findAccount, getUser, listAdmins } from '@/lib/admin/data';
import { can, isRole, manageableRoles, type Permission } from '@/lib/admin/roles';
import { type Admin, currentAdmin, endSession, getMembership, requireAdmin, startSession } from '@/lib/admin/session';
import { serviceClient } from '@/lib/shared/compat';
import { deleteUserPhotos } from '@/lib/shared/storage';

export interface FormState {
  error?: string;
  ok?: string;
  /** Shown once and never stored or logged. */
  password?: string;
}

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

// The user's id when the password is right. The portal keeps its own session, so this one is ended.
async function checkPassword(email: string, password: string) {
  const auth = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await auth.auth.signInWithPassword({ email, password });
  if (data.session) await auth.auth.signOut({ scope: 'local' });
  return data.user?.id ?? null;
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase().slice(0, 200);
  const password = String(form.get('password') ?? '');
  if (!email || !password) return { error: 'Enter your email and password.' };

  const db = serviceClient();
  const ip = ((await headers()).get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();
  const { count, error: countError } = await db
    .from('admin_audit_log')
    .select('id', { count: 'exact', head: true })
    .eq('action', 'login_failed')
    .eq('details->>ip', ip)
    .gte('created_at', new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString());
  if (countError) {
    console.error('admin login:', countError.message);
    return { error: 'The admin portal is not ready. Has its database migration been run?' };
  }
  if ((count ?? 0) >= MAX_FAILED_LOGINS) {
    return { error: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` };
  }

  const userId = await checkPassword(email, password);
  if (!userId || !(await getMembership(userId))) {
    await db.from('admin_audit_log').insert({ action: 'login_failed', status: 'failed', admin_email: email, details: { ip } });
    return { error: 'Access denied. Check your email and password, and that this account is an admin.' };
  }

  await db.from('admin_audit_log').insert({ action: 'login', admin_id: userId, admin_email: email });
  await startSession(userId);
  redirect('/admin');
}

export async function logout() {
  await endSession();
  redirect('/admin/login');
}

// Logged before it runs, so no change can happen without a trace.
async function audited(
  admin: Admin,
  action: string,
  target: { id: string | null; email: string | null },
  details: Record<string, unknown>,
  run: () => Promise<{ error: { message: string } | null }>,
): Promise<string | null> {
  const db = serviceClient();
  const { data, error } = await db
    .from('admin_audit_log')
    .insert({
      admin_id: admin.id,
      admin_email: admin.email,
      action,
      status: 'started',
      target_id: target.id,
      target_email: target.email,
      details,
    })
    .select('id')
    .single();
  if (error) return 'Could not write to the activity log, so nothing was changed.';

  const failure = await run().then(
    result => result.error?.message ?? null,
    (thrown: Error) => thrown.message,
  );
  await db.from('admin_audit_log').update({ status: failure ? 'failed' : 'done' }).eq('id', data.id);
  if (failure) console.error(`admin ${action}:`, failure);
  return failure;
}

async function target(form: FormData) {
  return getUser(String(form.get('user_id') ?? ''));
}

const NOT_ALLOWED: FormState = { error: 'Your role can’t do this. Ask an owner.' };

// Null when the admin's role doesn't allow it.
async function adminWho(permission: Permission) {
  const admin = await requireAdmin();
  return can(admin.role, permission) ? admin : null;
}

const refresh = () => revalidatePath('/admin', 'layout');

const DURATIONS: Record<string, number | null> = { '30': 30, '365': 365, forever: null };

export async function grantPremium(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('plan');
  if (!admin) return NOT_ALLOWED;
  const user = await target(form);
  if (!user) return { error: 'This user no longer exists.' };
  const choice = String(form.get('duration') ?? '');
  if (!(choice in DURATIONS)) return { error: 'Choose how long Premium should last.' };
  const days = DURATIONS[choice];
  const until = days ? new Date(Date.now() + days * 86_400_000).toISOString() : null;

  const failure = await audited(admin, 'grant_premium', user, { until }, async () =>
    serviceClient()
      .from('subscriptions')
      .upsert({ user_id: user.id, plan: 'premium', status: 'active', current_period_end: until }),
  );
  if (failure) return { error: `Could not give Premium: ${failure}` };
  refresh();
  return { ok: 'Premium is on.' };
}

export async function removePremium(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('plan');
  if (!admin) return NOT_ALLOWED;
  const user = await target(form);
  if (!user) return { error: 'This user no longer exists.' };
  const failure = await audited(admin, 'remove_premium', user, {}, async () =>
    serviceClient()
      .from('subscriptions')
      .update({ status: 'canceled', current_period_end: new Date().toISOString() })
      .eq('user_id', user.id),
  );
  if (failure) return { error: `Could not remove Premium: ${failure}` };
  refresh();
  return { ok: 'The user is back on the free plan.' };
}

export async function setBlocked(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('block');
  if (!admin) return NOT_ALLOWED;
  const user = await target(form);
  if (!user) return { error: 'This user no longer exists.' };
  const block = form.get('block') === 'true';
  if (block && user.is_admin) return { error: 'Admins can’t be blocked. Remove them on the Admins page first.' };
  const failure = await audited(admin, block ? 'block' : 'unblock', user, {}, () =>
    serviceClient().auth.admin.updateUserById(user.id, { ban_duration: block ? '876000h' : 'none' }),
  );
  if (failure) return { error: `Could not ${block ? 'block' : 'unblock'} this user: ${failure}` };
  refresh();
  return { ok: block ? 'The user is blocked.' : 'The user can sign in again.' };
}

export async function deleteUser(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('delete');
  if (!admin) return NOT_ALLOWED;
  const user = await target(form);
  if (!user) return { error: 'This user no longer exists.' };
  if (user.is_admin) return { error: 'Admins can’t be deleted here. Remove them on the Admins page first.' };
  const typed = String(form.get('confirm') ?? '').trim().toLowerCase();
  if (typed !== (user.email ?? user.id).toLowerCase()) return { error: 'The email doesn’t match. Nothing was deleted.' };

  const failure = await audited(admin, 'delete_user', user, {}, async () => {
    await deleteUserPhotos(user.id);
    return serviceClient().auth.admin.deleteUser(user.id);
  });
  if (failure) return { error: `Could not delete this user: ${failure}` };
  refresh();
  redirect('/admin/users');
}

// Easy to read out: no 0/O, 1/l/I. About 75 bits, with every character type a password policy may ask for.
function temporaryPassword() {
  const pick = (from: string, length: number) =>
    Array.from({ length }, () => from[randomInt(from.length)]).join('');
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  return `${pick(upper, 4)}-${pick(lower, 5)}-${pick(digits, 4)}-${pick(lower, 5)}`;
}

export async function addAdmin(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('admins');
  if (!admin) return NOT_ALLOWED;
  const name = String(form.get('name') ?? '').trim().slice(0, 100);
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const role = form.get('role');
  if (!name) return { error: 'Enter their name.' };
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email.' };
  if (!isRole(role) || !manageableRoles(admin.role).includes(role)) return { error: 'You can’t give this role.' };

  const account = await findAccount(email);
  if (account?.is_admin) return { error: `${email} is already an admin.` };
  if (account?.blocked) return { error: `${email} is blocked. Unblock them first.` };
  // Someone else could have signed up with this address, so it has to be proven first.
  if (account && !account.confirmed) return { error: `${email} has an app account but hasn’t confirmed the email yet.` };

  const password = account ? undefined : temporaryPassword();
  const failure = await audited(admin, 'add_admin', { id: account?.id ?? null, email }, { role }, async () => {
    const db = serviceClient();
    if (account) return db.from('admin_users').insert({ user_id: account.id, role });

    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });
    if (error) return { error };
    const added = await db.from('admin_users').insert({ user_id: data.user.id, role, must_change_password: true });
    // Don't leave a half-made account behind.
    if (added.error) await db.auth.admin.deleteUser(data.user.id);
    return added;
  });
  if (failure) return { error: `Could not add this admin: ${failure}` };
  refresh();
  return password
    ? { ok: `${email} was added. Send them this temporary password. It won’t be shown again.`, password }
    : { ok: `${email} was added. They sign in with their app password.` };
}

// The admin being changed, if this admin may manage them. Nobody can change themselves.
async function managed(admin: Admin, form: FormData) {
  const id = String(form.get('user_id') ?? '');
  const member = (await listAdmins()).find(row => row.id === id);
  return member && member.id !== admin.id && manageableRoles(admin.role).includes(member.role) ? member : null;
}

export async function changeRole(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('admins');
  const member = admin && (await managed(admin, form));
  if (!admin || !member) return NOT_ALLOWED;
  const role = form.get('role');
  if (!isRole(role) || !manageableRoles(admin.role).includes(role)) return { error: 'You can’t give this role.' };
  if (role === member.role) return { ok: 'They already have this role.' };
  const failure = await audited(admin, 'change_role', member, { from: member.role, role }, async () =>
    serviceClient().from('admin_users').update({ role }).eq('user_id', member.id),
  );
  if (failure) return { error: `Could not change the role: ${failure}` };
  refresh();
  return { ok: 'Role changed.' };
}

export async function removeAdmin(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('admins');
  const member = admin && (await managed(admin, form));
  if (!admin || !member) return NOT_ALLOWED;
  const failure = await audited(admin, 'remove_admin', member, { role: member.role }, async () =>
    serviceClient().from('admin_users').delete().eq('user_id', member.id),
  );
  if (failure) return { error: `Could not remove this admin: ${failure}` };
  refresh();
  redirect('/admin/admins');
}

// Only while they still have a temporary password, so nobody can take over an account in use.
export async function newTemporaryPassword(_: FormState, form: FormData): Promise<FormState> {
  const admin = await adminWho('admins');
  const member = admin && (await managed(admin, form));
  if (!admin || !member) return NOT_ALLOWED;
  if (!member.must_change_password) return { error: 'They have set their own password. They can reset it in the app.' };
  const password = temporaryPassword();
  const failure = await audited(admin, 'reset_admin_password', member, {}, async () => {
    const db = serviceClient();
    const { error } = await db.auth.admin.updateUserById(member.id, { password });
    if (error) return { error };
    return db.from('admin_users').update({ sessions_valid_from: new Date().toISOString() }).eq('user_id', member.id);
  });
  if (failure) return { error: `Could not make a new password: ${failure}` };
  return { ok: 'The old password no longer works. Send them this one. It won’t be shown again.', password };
}

export async function choosePassword(_: FormState, form: FormData): Promise<FormState> {
  const admin = (await currentAdmin()) ?? redirect('/admin/login');
  if (!admin.mustChangePassword) redirect('/admin');
  const password = String(form.get('password') ?? '');
  if (password.length < 10) return { error: 'Use at least 10 characters.' };
  if (password !== form.get('again')) return { error: 'The two passwords don’t match.' };
  if (await checkPassword(admin.email, password)) return { error: 'Choose a password different from the temporary one.' };

  const failure = await audited(admin, 'set_password', admin, {}, async () => {
    const db = serviceClient();
    const { error } = await db.auth.admin.updateUserById(admin.id, { password });
    if (error) return { error };
    // Signs out anyone who used the temporary password.
    return db
      .from('admin_users')
      .update({ must_change_password: false, sessions_valid_from: new Date().toISOString() })
      .eq('user_id', admin.id);
  });
  if (failure) return { error: `Could not save the password: ${failure}` };
  await startSession(admin.id);
  redirect('/admin');
}
