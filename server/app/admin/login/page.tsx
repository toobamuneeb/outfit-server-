import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/session';
import ActionForm from '../ActionForm';
import { login } from '../actions';

export default async function LoginPage() {
  // A database that isn't set up yet should still show the form, which explains the problem.
  if (await currentAdmin().catch(() => null)) redirect('/admin');
  return (
    <main className="login">
      <p className="wordmark">HI FRANKIE</p>
      <h1>Admin sign in</h1>
      <ActionForm action={login} label="Sign in" pendingLabel="Signing in…" className="stack">
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
    </main>
  );
}
