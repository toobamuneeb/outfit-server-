import Link from 'next/link';
import { getUsage } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/admin/session';
import { count, DailyChart, FeatureTable, TableWrap } from '../parts';

const RANGES = [7, 30, 90];

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const requested = Number((await searchParams).days);
  const days = RANGES.includes(requested) ? requested : 30;
  const usage = await getUsage(days);
  const total = usage.daily.reduce((sum, day) => sum + day.count, 0);
  return (
    <>
      <h1>AI usage</h1>
      <div className="toolbar">
        <div className="tabs">
          {RANGES.map(range => (
            <Link key={range} href={`/admin/usage?days=${range}`} aria-current={range === days ? 'true' : undefined}>{range} days</Link>
          ))}
        </div>
      </div>
      <section>
        <h2>{count(total)} AI requests</h2>
        <p className="muted">One request is one use of an AI feature, which can make more than one Gemini call. Failed requests aren’t counted.</p>
        <DailyChart daily={usage.daily} />
      </section>
      <section>
        <h2>By feature</h2>
        <FeatureTable features={usage.features} />
      </section>
      <section>
        <h2>Top users</h2>
        {usage.top_users.length === 0 ? <p className="empty">Nobody has used AI in this period.</p> : (
          <TableWrap>
            <table>
              <thead><tr><th>User</th><th className="num">Requests</th></tr></thead>
              <tbody>
                {usage.top_users.map(user => (
                  <tr key={user.id}>
                    <td><Link href={`/admin/users/${user.id}`}>{user.email ?? user.id}</Link></td>
                    <td className="num">{count(user.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </section>
    </>
  );
}
