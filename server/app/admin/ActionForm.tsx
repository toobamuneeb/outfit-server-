'use client';

import { type ReactNode, useActionState } from 'react';
import type { FormState } from './actions';
import { Busy } from './SubmitButton';

interface ActionFormProps {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  label: string;
  pendingLabel: string;
  /** Asks before running, for changes that affect a user. */
  confirm?: string;
  danger?: boolean;
  secondary?: boolean;
  className?: string;
  children?: ReactNode;
}

export default function ActionForm({
  action, label, pendingLabel, confirm, danger, secondary, className, children,
}: ActionFormProps) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form
      action={run}
      className={className ?? 'action'}
      onSubmit={event => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {children}
      <button type="submit" disabled={pending} aria-busy={pending} className={danger ? 'danger' : secondary ? 'secondary' : undefined}>
        <Busy busy={pending}>{pending ? pendingLabel : label}</Busy>
      </button>
      <p role="status" className={state.error ? 'message error' : 'message'}>
        {state.error ?? state.ok}
      </p>
      {state.password && <output className="password">{state.password}</output>}
    </form>
  );
}
