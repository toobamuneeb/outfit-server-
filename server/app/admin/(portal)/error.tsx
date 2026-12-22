'use client';

export default function PortalError({ reset }: { reset: () => void }) {
  return (
    <div className="stack">
      <h1>Couldn’t load this page</h1>
      <p className="muted">The database didn’t answer as expected. The server log has the details.</p>
      <div><button onClick={reset}>Try again</button></div>
    </div>
  );
}
