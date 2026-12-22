import Link from 'next/link';
import { listUsers } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/admin/session';
import { LIMITS_ENABLED } from '@/lib/shared/policy';
import { date, pageNumber, Pager, TableWrap } from '../parts';

type Props = { searchParams: Promise<{ show?: string; page?: string }> };

export default async function SubscriptionsPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const show = params.show === 'ended' ? 'ended' : 'premium';
  const page = pageNumber(params.page);
  const users = await listUsers('', show, page);
  return (
    <>
      <h1>Subscriptions</h1>
      {!LIMITS_ENABLED && <p className="notice">Subscriptions aren’t live. Every feature is open to everyone, and plans only take effect at launch.</p>}
      <div className="toolbar">
        <div className="tabs">
          <Link href="/admin/subscriptions" aria-current={show === 'premium' ? 'true' : undefined}>Active</Link>
          <Link href="/admin/subscriptions?show=ended" aria-current={show === 'ended' ? 'true' : undefined}>Ended</Link>
        </div>
      </div>
      {users.length === 0 ? (
        <p className="empty">
          {show === 'ended' ? 'No ended plans.' : 'Nobody is on Premium. To give it to someone, open them from Users.'}
        </p>
      ) : (
        <TableWrap>
          <table>
            <thead><tr><th>User</th><th>{show === 'ended' ? 'Ended' : 'Ends'}</th></tr></thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id}>
                  <td><Link href={`/admin/users/${user.id}`}>{user.email ?? user.id}</Link>{user.name && <small>{user.name}</small>}</td>
                  <td>{user.period_end ? date(user.period_end) : show === 'ended' ? '–' : 'No end date'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      <Pager page={page} total={users[0]?.total ?? 0} href={next => `/admin/subscriptions?show=${show}&page=${next}`} />
    </>
  );
}
