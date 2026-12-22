import type { ReactNode } from 'react';
import { can, ROLE_INFO } from '@/lib/admin/roles';
import { requireAdmin } from '@/lib/admin/session';
import { logout } from '../actions';
import NavLinks from './NavLinks';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const links: [string, string][] = [
    ['/admin', 'Dashboard'],
    ['/admin/users', 'Users'],
    ['/admin/usage', 'AI usage'],
    ['/admin/subscriptions', 'Subscriptions'],
  ];
  if (can(admin.role, 'admins')) links.push(['/admin/admins', 'Admins']);
  if (can(admin.role, 'log')) links.push(['/admin/activity', 'Activity log']);
  return (
    <div className="shell">
      <header className="side">
        <p className="wordmark">HI FRANKIE</p>
        <NavLinks links={links} />
        <form action={logout} className="account">
          <span title={admin.email}>{admin.email}<small>{ROLE_INFO[admin.role].label}</small></span>
          <button type="submit" className="secondary">Sign out</button>
        </form>
      </header>
      <main>{children}</main>
    </div>
  );
}
