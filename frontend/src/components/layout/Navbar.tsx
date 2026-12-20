import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sun, Moon, Building2, Key, LogOut as ExitIcon, Menu } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Modal } from '../ui/Modal';
import { PasswordForm } from '../PasswordForm';

export const Navbar: React.FC<{ onMenuClick?: () => void }> = ({ onMenuClick }) => {
  const { user, setUser, role, superAdminContext, setSuperAdminContext } = useAuth();
  const navigate = useNavigate();
  const [contextName, setContextName] = useState<string | null>(null);

  useEffect(() => {
    if (role !== 'super_admin' || !superAdminContext) {
      setContextName(null);
      return;
    }
    api.get('/apartments/my-apartment')
      .then((res) => setContextName(res.data.name))
      .catch(() => setSuperAdminContext(null));
  }, [role, superAdminContext, setSuperAdminContext]);

  const exitContext = () => {
    setSuperAdminContext(null);
    navigate('/superadmin');
  };
  const { theme, toggleTheme } = useTheme();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  return (
    <>
      <header className="h-16 bg-slate-900/80 backdrop-blur-md border-b border-slate-800/80 px-3 md:px-6 flex items-center justify-between gap-2 sticky top-0 z-20">
        {/* Apartment Header Banner */}
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          <button
            onClick={onMenuClick}
            className="md:hidden p-2 -ml-1 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>
          <div className="flex items-center space-x-2 text-slate-300 min-w-0">
            <Building2 size={18} className="text-blue-400 shrink-0" />
            <span className="font-semibold text-sm text-white truncate">
              {contextName || user?.apartment_name || 'Apartment Maintenance Management System'}
            </span>
          </div>
          {contextName && (
            <button
              onClick={exitContext}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
              title="Stop managing this apartment"
            >
              <ExitIcon size={12} /> Exit apartment
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2 md:space-x-3 shrink-0">
          {/* Change Password Button */}
          <button
            onClick={() => setIsPasswordModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition-colors border border-slate-700/50"
            title="Change Password"
          >
            <Key size={14} className="text-blue-400" />
            <span className="hidden sm:inline">Change Password</span>
          </button>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors border border-slate-700/50"
            title="Toggle Theme"
          >
            {theme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-blue-400" />}
          </button>

          {/* User Pill */}
          <div className="hidden sm:flex items-center space-x-2 bg-slate-800/40 border border-slate-700/40 px-3 py-1.5 rounded-xl">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-slate-200">{user?.full_name}</span>
          </div>
        </div>
      </header>

      {/* Change Password Modal */}
      <Modal isOpen={isPasswordModalOpen} onClose={() => setIsPasswordModalOpen(false)} title="Change Your Password">
        <PasswordForm
          onCancel={() => setIsPasswordModalOpen(false)}
          onDone={(u) => {
            setUser(u);
            setTimeout(() => setIsPasswordModalOpen(false), 1200);
          }}
        />
      </Modal>
    </>
  );
};
