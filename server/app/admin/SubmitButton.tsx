'use client';

import { type ReactNode, useState } from 'react';

/** The label with a spinner beside it while the form is working. */
export function Busy({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <>
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </>
  );
}

/** A submit button for plain forms (search, sign out): shows a spinner once its form is sent. The
 * page then reloads or moves on, which clears it. */
export default function SubmitButton({ label, pendingLabel, className }: {
  label: string;
  pendingLabel?: string;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="submit"
      aria-busy={pending}
      className={className}
      // Only marked busy, not disabled: disabling it here would cancel the submit.
      onClick={event => { if (event.currentTarget.form?.checkValidity() !== false) setPending(true); }}
    >
      <Busy busy={pending}>{pending ? pendingLabel ?? label : label}</Busy>
    </button>
  );
}
