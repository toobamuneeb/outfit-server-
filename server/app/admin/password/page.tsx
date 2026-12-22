import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/session';
import ActionForm from '../ActionForm';
import { choosePassword } from '../actions';

export default async function PasswordPage() {
  const admin = (await currentAdmin()) ?? redirect('/admin/login');
  if (!admin.mustChangePassword) redirect('/admin');
  return (
    <main className="login">
      <p className="wordmark">HI FRANKIE</p>
      <h1>Choose your password</h1>
      <p className="muted">You signed in as {admin.email} with a temporary password. Choose your own to continue.</p>
      <ActionForm action={choosePassword} label="Save password" pendingLabel="Saving…" className="stack">
        <input type="hidden" name="username" autoComplete="username" value={admin.email} />
        <label>
          New password (at least 10 characters)
          <input name="password" type="password" autoComplete="new-password" minLength={10} required />
        </label>
        <label>
          New password again
          <input name="again" type="password" autoComplete="new-password" minLength={10} required />
        </label>
      </ActionForm>
    </main>
  );
}
