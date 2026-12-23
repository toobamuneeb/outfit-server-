import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/session';
import ActionForm from '../ActionForm';
import AuthFrame from '../AuthFrame';
import { login } from '../actions';

export default async function LoginPage() {
  // A database that isn't set up yet should still show the form, which explains the problem.
  if (await currentAdmin().catch(() => null)) redirect('/admin');
  return (
    <AuthFrame>
      <h1>Welcome back</h1>
      <p className="muted">Sign in with your admin account.</p>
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
      <p className="auth-link"><Link href="/admin/forgot">Forgot password?</Link></p>
    </AuthFrame>
  );
}
