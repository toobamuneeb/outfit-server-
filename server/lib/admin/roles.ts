// What each admin role may do. Checked on the server for every page and action.
export const ROLES = ['owner', 'admin', 'support'] as const;
export type Role = (typeof ROLES)[number];

export type Permission = 'plan' | 'block' | 'delete' | 'log' | 'admins';

const PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ['plan', 'block', 'delete', 'log', 'admins'],
  admin: ['plan', 'block', 'log', 'admins'],
  support: [],
};

export const ROLE_INFO: Record<Role, { label: string; about: string }> = {
  owner: { label: 'Owner', about: 'Everything, including deleting users and managing all admins.' },
  admin: { label: 'Admin', about: 'Plans, blocking and the activity log. Can add Support only.' },
  support: { label: 'Support', about: 'Can look at users and usage, but not change anything.' },
};

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

export const can = (role: Role, permission: Permission) => PERMISSIONS[role].includes(permission);

/** Roles this admin may add, remove or reset: owners any, admins Support only. */
export const manageableRoles = (role: Role): readonly Role[] =>
  role === 'owner' ? ROLES : role === 'admin' ? ['support'] : [];
