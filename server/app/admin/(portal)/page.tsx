import { getDashboard, getUsage } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/admin/session';
import { DailyChart, Stat } from './parts';

export default async function DashboardPage() {
  await requireAdmin();
  const [stats, usage] = await Promise.all([getDashboard(), getUsage(30)]);
  return (
    <>
      <h1>Dashboard</h1>
      <section>
        <h2>People</h2>
        <dl className="stats">
          <Stat label="Total users" value={stats.users} note={`${stats.blocked} blocked`} />
          <Stat label="New users" value={stats.new_7d} note={`last 7 days, ${stats.new_24h} in the last 24 hours`} />
          <Stat label="Active users" value={stats.active_7d} note="used an AI feature in the last 7 days" />
          <Stat label="Premium" value={stats.premium} note={`${stats.users - stats.premium} on the free plan`} />
        </dl>
      </section>
      <section>
        <h2>Styling</h2>
        <dl className="stats">
          <Stat label="AI requests today" value={stats.ai_today} note={`${stats.ai_7d} in the last 7 days`} />
          <Stat label="Looks created" value={stats.looks} note={`${stats.looks_7d} in the last 7 days`} />
          <Stat label="Closet items" value={stats.closet_items} note="across all users" />
        </dl>
      </section>
      <section>
        <h2>AI requests, last 30 days</h2>
        <DailyChart daily={usage.daily} />
      </section>
    </>
  );
}
