import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Home,
  Users,
  CreditCard,
  Receipt,
  Calculator,
  BookOpen,
  FileSpreadsheet,
  Bell,
  LogOut,
  FolderCog,
  UserCog,
  ScrollText,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../ui/Badge';
import { ROLE_BADGE, ROLE_LABELS, type Permission } from '../../lib/permissions';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
}

/** On phones the sidebar is a slide-in drawer; from the md breakpoint up it is always shown. */
export const Sidebar: React.FC<{ open?: boolean; onClose?: () => void }> = ({ open = false, onClose }) => {
  const { user, role, logout, can, superAdminContext } = useAuth();

  const superAdminLinks: NavItem[] = [
    { to: '/superadmin', label: 'Overview', icon: LayoutDashboard },
    { to: '/superadmin/apartments', label: 'All Apartments', icon: Building2 },
  ];

  const adminLinks: NavItem[] = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/houses', label: 'Houses', icon: Home },
    { to: '/admin/owners', label: 'House Owners', icon: Users, permission: 'users:read' },
    { to: '/admin/users', label: 'Users & Roles', icon: UserCog, permission: 'users:read' },
    { to: '/admin/contributions', label: 'Contributions', icon: CreditCard },
    { to: '/admin/payments', label: 'UPI Payments', icon: Smartphone, permission: 'apartment:read_all' },
    { to: '/admin/expenses', label: 'Expenses', icon: Receipt },
    { to: '/admin/categories', label: 'Categories', icon: FolderCog },
    { to: '/admin/settlement', label: 'Settlement Engine', icon: Calculator, permission: 'settlements:run' },
    { to: '/admin/ledger', label: 'Ledger', icon: BookOpen },
    { to: '/admin/notices', label: 'Notice Board', icon: Bell },
    { to: '/admin/reports', label: 'Reports & Exports', icon: FileSpreadsheet },
    { to: '/admin/audit', label: 'Audit Log', icon: ScrollText, permission: 'audit:read' },
  ];

  const ownerLinks: NavItem[] = [
    { to: '/owner', label: 'My Balance', icon: LayoutDashboard },
    { to: '/owner/pay', label: 'Pay Now', icon: Smartphone },
    { to: '/owner/contributions', label: 'My Contributions', icon: CreditCard },
    { to: '/owner/settlements', label: 'My Settlements', icon: Calculator },
    { to: '/owner/ledger', label: 'My Ledger', icon: BookOpen },
    { to: '/owner/statements', label: 'My Statements', icon: FileSpreadsheet },
    { to: '/owner/common-expenses', label: 'Common Expenses', icon: Receipt },
    { to: '/owner/notices', label: 'Notices', icon: Bell },
  ];

  let links: NavItem[] = adminLinks;
  if (role === 'super_admin') {
    // A super admin manages one apartment at a time after picking it on the overview page.
    links = superAdminContext ? [...superAdminLinks, ...adminLinks] : superAdminLinks;
  }
  if (role === 'house_owner') links = ownerLinks;
  links = links.filter((l) => !l.permission || can(l.permission));

  return (
    <>
    {open && <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={onClose} aria-hidden="true" />}
    <aside
      className={`w-64 bg-slate-900 md:bg-slate-900/95 border-r border-slate-800/80 flex flex-col justify-between h-screen select-none
        fixed inset-y-0 left-0 z-40 transition-transform duration-200 ${open ? 'translate-x-0' : '-translate-x-full'}
        md:sticky md:top-0 md:translate-x-0 md:z-30 md:shrink-0`}
    >
      <div>
        {/* Brand */}
        <div className="p-6 border-b border-slate-800/60 flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20 text-white font-bold">
            <Building2 size={20} />
          </div>
          <div>
            <h1 className="font-bold text-lg text-white tracking-tight flex items-center gap-1.5">
              AptKeep
              <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded font-mono font-medium">SaaS</span>
            </h1>
            <p className="text-xs text-slate-400 font-medium truncate max-w-[140px]">
              {user?.apartment_name || 'Maintenance SaaS'}
            </p>
          </div>
        </div>

        {/* Role Badge */}
        <div className="px-6 py-3 border-b border-slate-800/40 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Role</span>
          {role && <Badge variant={ROLE_BADGE[role]}>{ROLE_LABELS[role]}</Badge>}
        </div>

        {/* Nav Links */}
        <nav className="px-3 py-4 space-y-1 overflow-y-auto max-h-[calc(100vh-260px)]">
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={onClose}
                end={link.to === '/admin' || link.to === '/owner' || link.to === '/superadmin'}
                className={({ isActive }) =>
                  `flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`
                }
              >
                <Icon size={18} />
                <span>{link.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* User Footer */}
      <div className="p-4 border-t border-slate-800/60">
        <div className="flex items-center justify-between bg-slate-850/60 p-3 rounded-xl border border-slate-800/50">
          <div className="truncate pr-2">
            <p className="text-sm font-medium text-white truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors"
            title="Sign Out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
    </>
  );
};
