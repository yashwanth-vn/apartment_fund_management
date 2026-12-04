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
  Shield,
  Layers,
  FolderCog
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../ui/Badge';

export const Sidebar: React.FC = () => {
  const { user, role, logout } = useAuth();

  const superAdminLinks = [
    { to: '/superadmin', label: 'Overview', icon: LayoutDashboard },
    { to: '/superadmin/apartments', label: 'All Apartments', icon: Building2 },
  ];

  const adminLinks = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/houses', label: 'Houses', icon: Home },
    { to: '/admin/owners', label: 'House Owners', icon: Users },
    { to: '/admin/contributions', label: 'Contributions', icon: CreditCard },
    { to: '/admin/expenses', label: 'Expenses', icon: Receipt },
    { to: '/admin/categories', label: 'Categories', icon: FolderCog },
    { to: '/admin/settlement', label: 'Settlement Engine', icon: Calculator },
    { to: '/admin/ledger', label: 'Ledger Audit', icon: BookOpen },
    { to: '/admin/notices', label: 'Notice Board', icon: Bell },
    { to: '/admin/reports', label: 'Reports & Exports', icon: FileSpreadsheet },
  ];

  const ownerLinks = [
    { to: '/owner', label: 'My Balance', icon: LayoutDashboard },
    { to: '/owner/contributions', label: 'My Contributions', icon: CreditCard },
    { to: '/owner/settlements', label: 'My Settlements', icon: Calculator },
    { to: '/owner/ledger', label: 'My Ledger', icon: BookOpen },
    { to: '/owner/statements', label: 'My Statements', icon: FileSpreadsheet },
    { to: '/owner/common-expenses', label: 'Common Expenses', icon: Receipt },
    { to: '/owner/notices', label: 'Notices', icon: Bell },
  ];

  let links = adminLinks;
  if (role === 'super_admin') links = superAdminLinks;
  if (role === 'house_owner') links = ownerLinks;

  return (
    <aside className="w-64 bg-slate-900/95 border-r border-slate-800/80 flex flex-col justify-between h-screen sticky top-0 z-30 select-none">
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
          <Badge variant={role === 'super_admin' ? 'danger' : role === 'apartment_admin' ? 'info' : 'success'}>
            {role === 'super_admin' ? 'Super Admin' : role === 'apartment_admin' ? 'Apt Admin' : 'House Owner'}
          </Badge>
        </div>

        {/* Nav Links */}
        <nav className="px-3 py-4 space-y-1">
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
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
  );
};
