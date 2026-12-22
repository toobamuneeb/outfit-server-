import Image from 'next/image';
import type { ReactNode } from 'react';
import photo from './auth-photo.jpg';

/** The sign-in and choose-password pages: the app's photo beside the form. */
export default function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-photo">
        <Image src={photo} alt="" fill priority sizes="(max-width: 800px) 100vw, 50vw" placeholder="blur" />
        <div className="auth-brand">
          <p className="wordmark">HI FRANKIE</p>
          <p>Your personal stylist, behind the scenes.</p>
        </div>
      </aside>
      <main className="auth-panel">
        <div className="auth-card">
          <p className="eyebrow">Admin portal</p>
          {children}
        </div>
      </main>
    </div>
  );
}
