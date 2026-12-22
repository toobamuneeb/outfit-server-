import Link from 'next/link';
import { listAdmins } from '@/lib/admin/data';
import { manageableRoles, ROLE_INFO, ROLES } from '@/lib/admin/roles';
import { requireAdmin } from '@/lib/admin/session';
import ActionForm from '../../ActionForm';
import { addAdmin } from '../../actions';
import { date, TableWrap } from '../parts';

export default async function AdminsPage() {
  const admin = await requireAdmin('admins');
  const admins = await listAdmins();
  const roles = manageableRoles(admin.role);
  return (
    <>
      <h1>Admins</h1>
      <section>
        <TableWrap>
          <table>
            <thead><tr><th>Admin</th><th>Role</th><th>Last sign-in</th></tr></thead>
            <tbody>
              {admins.map(row => (
                <tr key={row.id}>
                  <td>
                    {row.id !== admin.id && roles.includes(row.role)
                      ? <Link href={`/admin/admins/${row.id}`}>{row.email ?? row.id}</Link>
                      : row.email ?? row.id}
                    {row.id === admin.id && ' (you)'}
                    {row.name && <small>{row.name}</small>}
                  </td>
                  <td>
                    <span className={row.role === 'owner' ? 'tag solid' : 'tag'}>{ROLE_INFO[row.role].label}</span>
                    {row.must_change_password && <span className="tag">Temporary password</span>}
                  </td>
                  <td>{date(row.last_sign_in_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </section>
      <section>
        <h2>Add admin</h2>
        <dl className="roles">
          {ROLES.map(role => (
            <div key={role}><dt>{ROLE_INFO[role].label}</dt><dd>{ROLE_INFO[role].about}</dd></div>
          ))}
        </dl>
        <ActionForm action={addAdmin} label="Add admin" pendingLabel="Adding…">
          <label>Name<input name="name" autoComplete="off" maxLength={100} required /></label>
          <label>Email<input name="email" type="email" autoComplete="off" required /></label>
          <label>
            Role
            <select name="role" defaultValue="support">
              {roles.map(role => <option key={role} value={role}>{ROLE_INFO[role].label}</option>)}
            </select>
          </label>
        </ActionForm>
      </section>
    </>
  );
}
