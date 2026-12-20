import type { UserRole } from '../types';

// Mirrors backend/app/core/permissions.py. The backend is the source of truth;
// the user's permission list comes from /auth/me. This file is only for labels and routing.
export type Permission =
  | 'platform:manage'
  | 'apartment:update'
  | 'users:read'
  | 'users:manage'
  | 'houses:manage'
  | 'contributions:create'
  | 'contributions:reverse'
  | 'expenses:create'
  | 'expenses:edit'
  | 'categories:manage'
  | 'settlements:run'
  | 'settlements:reverse'
  | 'apartment:read_all'
  | 'audit:read'
  | 'notices:manage'
  | 'uploads:create'
  | 'payments:submit';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  apartment_admin: 'Apartment Admin',
  treasurer: 'Treasurer',
  viewer: 'Viewer',
  house_owner: 'House Owner',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  super_admin: 'Manages the whole platform and every apartment',
  apartment_admin: 'Full control of one apartment, including user accounts',
  treasurer: 'Records contributions and expenses and runs settlements; cannot manage users or reverse entries',
  viewer: 'Read-only access to all of the apartment’s records (committee member, auditor)',
  house_owner: 'Read-only access to their own house, plus common expenses and notices; can report UPI payments for approval',
};

export const ROLE_BADGE: Record<UserRole, 'danger' | 'info' | 'warning' | 'neutral' | 'success'> = {
  super_admin: 'danger',
  apartment_admin: 'info',
  treasurer: 'warning',
  viewer: 'neutral',
  house_owner: 'success',
};

/** Roles that see the apartment-wide (admin) area. */
export const STAFF_ROLES: UserRole[] = ['super_admin', 'apartment_admin', 'treasurer', 'viewer'];

/** Roles each role may create, matching MANAGEABLE_ROLES on the backend. */
export const MANAGEABLE_ROLES: Partial<Record<UserRole, UserRole[]>> = {
  super_admin: ['apartment_admin', 'treasurer', 'viewer', 'house_owner'],
  apartment_admin: ['treasurer', 'viewer', 'house_owner'],
};

export function homePath(role: UserRole | null | undefined): string {
  if (role === 'super_admin') return '/superadmin';
  if (role === 'house_owner') return '/owner';
  if (role) return '/admin';
  return '/login';
}
