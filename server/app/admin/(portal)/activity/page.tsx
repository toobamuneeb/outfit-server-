import Link from 'next/link';
import { listLog, type LogEntry } from '@/lib/admin/data';
import { isRole, ROLE_INFO } from '@/lib/admin/roles';
import { requireAdmin } from '@/lib/admin/session';
import { date, dateTime, pageNumber, Pager, TableWrap } from '../parts';

const ACTIONS: Record<string, string> = {
  login: 'Signed in',
  login_failed: 'Failed sign-in',
  grant_premium: 'Gave Premium',
  remove_premium: 'Removed Premium',
  block: 'Blocked',
  unblock: 'Unblocked',
  delete_user: 'Deleted',
  add_admin: 'Added admin',
  change_role: 'Changed role',
  remove_admin: 'Removed admin',
  reset_admin_password: 'New temporary password',
  set_password: 'Chose own password',
  reset_requested: 'Asked for a reset code',
  reset_failed: 'Wrong reset code',
  password_reset: 'Reset password with email code',
};

function describe(entry: LogEntry) {
  const label = ACTIONS[entry.action] ?? entry.action;
  if (isRole(entry.details.role)) return `${label}: ${ROLE_INFO[entry.details.role].label}`;
  if (entry.action !== 'grant_premium') return label;
  return entry.details.until ? `${label} until ${date(String(entry.details.until))}` : `${label} with no end date`;
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdmin('log');
  const page = pageNumber((await searchParams).page);
  const { entries, total } = await listLog(page);
  return (
    <>
      <h1>Activity log</h1>
      {entries.length === 0 ? <p className="empty">Nothing here yet.</p> : (
        <TableWrap>
          <table>
            <thead><tr><th>Time (UTC)</th><th>Admin</th><th>Action</th><th>User</th></tr></thead>
            <tbody>
              {entries.map(entry => (
                <tr key={entry.id}>
                  <td className="nowrap">{dateTime(entry.created_at)}</td>
                  <td>{entry.admin_email ?? '–'}</td>
                  <td>
                    {describe(entry)}
                    {entry.action !== 'login_failed' && entry.action !== 'reset_failed' && entry.status !== 'done' && (
                      <span className="tag bad">{entry.status === 'failed' ? 'Failed' : 'Not finished'}</span>
                    )}
                  </td>
                  <td>
                    {entry.target_id && entry.action !== 'delete_user'
                      ? <Link href={`/admin/users/${entry.target_id}`}>{entry.target_email ?? entry.target_id}</Link>
                      : entry.target_email ?? '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      <Pager page={page} total={total} href={next => `/admin/activity?page=${next}`} />
    </>
  );
}
