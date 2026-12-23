'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { resetPassword, sendResetCode } from '../actions';
import { Busy } from '../SubmitButton';

function Message({ error, ok }: { error?: string; ok?: string }) {
  return <p role="status" className={error ? 'message error' : 'message'}>{error ?? ok}</p>;
}

export default function ForgotForm() {
  const [sent, send, sending] = useActionState(sendResetCode, {});
  const [reset, save, saving] = useActionState(resetPassword, {});
  const email = sent.email;

  if (!email) {
    return (
      <>
        <h1>Forgot password</h1>
        <p className="muted">Enter your admin email and we’ll send you a code to choose a new password.</p>
        <form action={send} className="stack">
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <button type="submit" disabled={sending} aria-busy={sending}>
            <Busy busy={sending}>{sending ? 'Sending…' : 'Send code'}</Busy>
          </button>
          <Message error={sent.error} />
        </form>
        <p className="auth-link"><Link href="/admin/login">Back to sign in</Link></p>
      </>
    );
  }

  return (
    <>
      <h1>Choose a new password</h1>
      <p className="muted">{sent.ok}</p>
      <form action={save} className="stack">
        <input type="hidden" name="email" value={email} autoComplete="username" />
        <label>
          Code from the email
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" required />
        </label>
        <label>
          New password (at least 10 characters)
          <input name="password" type="password" autoComplete="new-password" minLength={10} required />
        </label>
        <label>
          New password again
          <input name="again" type="password" autoComplete="new-password" minLength={10} required />
        </label>
        <button type="submit" disabled={saving} aria-busy={saving}>
          <Busy busy={saving}>{saving ? 'Saving…' : 'Save and sign in'}</Busy>
        </button>
        <Message error={reset.error} />
      </form>
      <form action={send} className="auth-link">
        <input type="hidden" name="email" value={email} />
        Didn’t get it?{' '}
        <button type="submit" className="link" disabled={sending}>{sending ? 'Sending…' : 'Send a new code'}</button>
      </form>
    </>
  );
}
