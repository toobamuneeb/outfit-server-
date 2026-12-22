import 'server-only';
import { serviceClient } from '../shared/compat';
import type { Role } from './roles';

export const PAGE_SIZE = 25;

export interface Dashboard {
  users: number;
  new_24h: number;
  new_7d: number;
  blocked: number;
  premium: number;
  active_7d: number;
  ai_today: number;
  ai_7d: number;
  looks: number;
  looks_7d: number;
  closet_items: number;
}

export interface UserRow {
  id: string;
  email: string | null;
  name: string | null;
  joined_at: string;
  last_sign_in_at: string | null;
  blocked: boolean;
  premium: boolean;
  period_end: string | null;
  total: number;
}

export interface UserDetail {
  id: string;
  email: string | null;
  name: string | null;
  joined_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  blocked: boolean;
  is_admin: boolean;
  location: string | null;
  timezone: string | null;
  style_profile_completed: boolean;
  daily_email: boolean;
  premium: boolean;
  period_end: string | null;
  closet_items: number;
  looks: number;
  saved_looks: number;
  planned_looks: number;
  ai_30d: number;
}

export interface AdminRow {
  id: string;
  email: string | null;
  name: string | null;
  role: Role;
  must_change_password: boolean;
  last_sign_in_at: string | null;
  blocked: boolean;
}

export interface Account {
  id: string;
  confirmed: boolean;
  blocked: boolean;
  is_admin: boolean;
}

export interface AiUsage {
  daily: { day: string; count: number }[];
  features: { name: string; count: number }[];
  top_users: { id: string; email: string | null; count: number }[];
}

export interface LogEntry {
  id: string;
  admin_email: string | null;
  action: string;
  status: 'started' | 'done' | 'failed';
  target_id: string | null;
  target_email: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await serviceClient().rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as T;
}

export const getDashboard = () => rpc<Dashboard>('admin_dashboard');

export const listUsers = (search: string, filter: string, page: number) =>
  rpc<UserRow[]>('admin_list_users', {
    p_search: search,
    p_filter: filter,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const getUser = async (id: string) =>
  UUID.test(id) ? rpc<UserDetail | null>('admin_user_detail', { p_user: id }) : null;

export const listAdmins = () => rpc<AdminRow[]>('admin_list_admins');

export const findAccount = (email: string) => rpc<Account | null>('admin_find_account', { p_email: email });

export const getUsage = (days: number, user: string | null = null) =>
  rpc<AiUsage>('admin_ai_usage', { p_days: days, p_user: user });

export async function listLog(page: number) {
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await serviceClient()
    .from('admin_audit_log')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  // PGRST103: a page past the end of the list.
  if (error && error.code !== 'PGRST103') throw new Error(error.message);
  return { entries: (data ?? []) as LogEntry[], total: count ?? 0 };
}
