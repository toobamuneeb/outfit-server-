import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listAdmins } from '@/lib/admin/data';
import { manageableRoles, ROLE_INFO } from '@/lib/admin/roles';
import { requireAdmin } from '@/lib/admin/session';
import ActionForm from '../../../ActionForm';
import { changeRole, newTemporaryPassword, removeAdmin } from '../../../actions';

export default async function AdminPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin('admins');
  const { id } = await params;
  const roles = manageableRoles(admin.role);
  const member = (await listAdmins()).find(row => row.id === id);
  if (!member || member.id === admin.id || !roles.includes(member.role)) notFound();
  const who = member.email ?? member.id;
  const userId = <input type="hidden" name="user_id" value={member.id} />;
  return (
    <>
      <p><Link href="/admin/admins">← Admins</Link></p>
      <h1 className="email">{who}</h1>
      <p><span className="tag solid">{ROLE_INFO[member.role].label}</span>{ROLE_INFO[member.role].about}</p>

      {roles.length > 1 && (
        <section>
          <h2>Role</h2>
          <ActionForm action={changeRole} label="Change role" pendingLabel="Saving…" confirm={`Change the role of ${who}?`}>
            {userId}
            <label>
              Role
              <select key={member.role} name="role" defaultValue={member.role}>
                {roles.map(role => <option key={role} value={role}>{ROLE_INFO[role].label}</option>)}
              </select>
            </label>
          </ActionForm>
        </section>
      )}

      {member.must_change_password && (
        <section>
          <h2>Temporary password</h2>
          <p className="muted">They haven’t chosen their own password yet. If they lost the temporary one, make a new one.</p>
          <ActionForm action={newTemporaryPassword} label="Make a new password" pendingLabel="Making…" secondary>
            {userId}
          </ActionForm>
        </section>
      )}

      <section>
        <h2>Remove admin</h2>
        <p className="muted">They lose access to this portal at once. Their app account stays.</p>
        <ActionForm action={removeAdmin} label="Remove admin" pendingLabel="Removing…" danger confirm={`Remove ${who} from the admin portal?`}>
          {userId}
        </ActionForm>
      </section>
    </>
  );
}
