import Link from 'next/link';
import { listUsers } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/admin/session';
import SubmitButton from '../../SubmitButton';
import { count, date, pageNumber, Pager, Plan, TableWrap } from '../parts';

const FILTERS = { all: 'All', free: 'Free', premium: 'Premium', blocked: 'Blocked' };

type Props = { searchParams: Promise<{ q?: string | string[]; filter?: string | string[]; page?: string }> };

export default async function UsersPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const search = String(params.q ?? '').trim().slice(0, 100);
  const filter = String(params.filter) in FILTERS ? String(params.filter) : 'all';
  const page = pageNumber(params.page);
  const users = await listUsers(search, filter, page);
  const total = users[0]?.total ?? 0;
  // Clearing the search keeps the tab: in Free it shows every free user.
  const clearSearch = filter === 'all' ? '/admin/users' : `/admin/users?filter=${filter}`;
  const href = (next: { filter?: string; page?: number }) =>
    `/admin/users?${new URLSearchParams({ q: search, filter: next.filter ?? filter, page: String(next.page ?? 1) })}`;

  return (
    <>
      <h1>Users</h1>
      <div className="toolbar">
        <form action="/admin/users" role="search">
          <input type="hidden" name="filter" value={filter} />
          <input type="search" name="q" defaultValue={search} placeholder="Name or email" aria-label="Search by name or email" />
          <SubmitButton label="Search" pendingLabel="Searching…" />
          {search && <Link href={clearSearch} className="button secondary">Clear</Link>}
        </form>
        <div className="tabs">
          {Object.entries(FILTERS).map(([value, label]) => (
            <Link key={value} href={href({ filter: value })} aria-current={value === filter ? 'true' : undefined}>{label}</Link>
          ))}
        </div>
      </div>
      {users.length === 0 ? (
        <p className="empty">
          No users match{search && <> “{search}”</>}.{' '}
          {search ? <Link href={clearSearch}>Clear search</Link> : <Link href="/admin/users">Show all users</Link>}
        </p>
      ) : (
        <>
          <p className="muted">
            {count(total)} {total === 1 ? 'user' : 'users'}
            {search && <> matching “{search}”</>}
            {filter !== 'all' && <> · {FILTERS[filter as keyof typeof FILTERS]}</>}
          </p>
          <TableWrap>
            <table>
              <thead><tr><th>User</th><th>Plan</th><th>Joined</th><th>Last sign-in</th></tr></thead>
              <tbody>
                {users.map(user => (
                  <tr key={user.id}>
                    <td><Link href={`/admin/users/${user.id}`}>{user.email ?? user.id}</Link>{user.name && <small>{user.name}</small>}</td>
                    <td><Plan user={user} /></td>
                    <td>{date(user.joined_at)}</td>
                    <td>{date(user.last_sign_in_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pager page={page} total={total} href={next => href({ page: next })} />
        </>
      )}
    </>
  );
}
