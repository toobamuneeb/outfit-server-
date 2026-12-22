import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getUsage, getUser } from '@/lib/admin/data';
import { can } from '@/lib/admin/roles';
import { requireAdmin } from '@/lib/admin/session';
import { LIMITS_ENABLED } from '@/lib/shared/policy';
import ActionForm from '../../../ActionForm';
import { deleteUser, grantPremium, removePremium, setBlocked } from '../../../actions';
import { DailyChart, date, dateTime, FeatureTable, Plan, Stat } from '../../parts';

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const user = await getUser(id);
  if (!user) notFound();
  const usage = await getUsage(30, user.id);
  const who = user.email ?? user.id;
  const userId = <input type="hidden" name="user_id" value={user.id} />;

  return (
    <>
      <p><Link href="/admin/users">← Users</Link></p>
      <h1 className="email">{who}</h1>
      <p><Plan user={user} />{user.is_admin && <span className="tag">Admin</span>}</p>

      <section>
        <h2>Account</h2>
        <dl className="facts">
          <div><dt>Name</dt><dd>{user.name ?? '–'}</dd></div>
          <div><dt>Joined</dt><dd>{date(user.joined_at)}</dd></div>
          <div><dt>Last sign-in (UTC)</dt><dd>{dateTime(user.last_sign_in_at)}</dd></div>
          <div><dt>Email confirmed</dt><dd>{user.email_confirmed ? 'Yes' : 'No'}</dd></div>
          <div><dt>Location</dt><dd>{user.location || '–'}</dd></div>
          <div><dt>Time zone</dt><dd>{user.timezone || '–'}</dd></div>
          <div><dt>Style profile</dt><dd>{user.style_profile_completed ? 'Completed' : 'Not completed'}</dd></div>
          <div><dt>Morning email</dt><dd>{user.daily_email ? 'On' : 'Off'}</dd></div>
        </dl>
      </section>

      <section>
        <h2>Activity</h2>
        <dl className="stats">
          <Stat label="Closet items" value={user.closet_items} />
          <Stat label="Looks" value={user.looks} note={`${user.saved_looks} saved`} />
          <Stat label="Planned looks" value={user.planned_looks} />
          <Stat label="AI requests" value={user.ai_30d} note="last 30 days" />
        </dl>
        <DailyChart daily={usage.daily} />
        {usage.features.length > 0 && <FeatureTable features={usage.features} />}
      </section>

      <section>
        <h2>Plan</h2>
        <p>{user.premium ? `Premium ${user.period_end ? `until ${date(user.period_end)}` : 'with no end date'}.` : 'Free plan.'}</p>
        {!LIMITS_ENABLED && <p className="muted">Every feature is open to everyone during testing, so a plan change has no effect in the app yet.</p>}
        {can(admin.role, 'plan') && <ActionForm action={grantPremium} label={user.premium ? 'Change end date' : 'Give Premium'} pendingLabel="Saving…">
          {userId}
          <label>
            Premium for
            <select name="duration" defaultValue="30">
              <option value="30">30 days from today</option>
              <option value="365">1 year from today</option>
              <option value="forever">No end date</option>
            </select>
          </label>
        </ActionForm>}
        {user.premium && can(admin.role, 'plan') && (
          <ActionForm action={removePremium} label="Remove Premium" pendingLabel="Removing…" secondary confirm={`Move ${who} back to the free plan now?`}>
            {userId}
          </ActionForm>
        )}
      </section>

      {!user.is_admin && can(admin.role, 'block') && (
        <section>
          <h2>Access</h2>
          <p className="muted">
            {user.blocked
              ? 'This user can’t sign in or use AI features.'
              : 'Blocking stops sign-in and AI features. The user’s data is kept.'}
          </p>
          <ActionForm
            action={setBlocked}
            label={user.blocked ? 'Unblock user' : 'Block user'}
            pendingLabel="Saving…"
            secondary
            confirm={user.blocked ? undefined : `Block ${who}?`}
          >
            {userId}
            <input type="hidden" name="block" value={String(!user.blocked)} />
          </ActionForm>
          {can(admin.role, 'delete') && <>
          <h3>Delete account</h3>
          <p className="muted">Removes the account, closet, looks and photos for good. This can’t be undone.</p>
          <ActionForm action={deleteUser} label="Delete user" pendingLabel="Deleting…" danger>
            {userId}
            <label>
              Type {who} to confirm
              <input name="confirm" autoComplete="off" required />
            </label>
          </ActionForm>
          </>}
        </section>
      )}
    </>
  );
}
