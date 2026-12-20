import React from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PasswordForm } from '../../components/PasswordForm';
import { homePath } from '../../lib/permissions';

/** Shown after first login (or an admin reset) until the user picks their own password. */
export const ChangePasswordPage: React.FC = () => {
  const { isAuthenticated, isLoading, user, setUser, logout, mustChangePassword } = useAuth();
  const navigate = useNavigate();

  if (isLoading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!mustChangePassword) return <Navigate to={homePath(user?.role)} replace />;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-slate-900/80 border border-slate-800 p-8 rounded-3xl shadow-2xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-400">
            <KeyRound size={24} />
          </div>
          <h1 className="text-xl font-bold text-white">Set your own password</h1>
          <p className="text-sm text-slate-400">
            Welcome{user?.full_name ? `, ${user.full_name}` : ''}. Your account was set up by an administrator with a
            temporary password. Choose a new password to continue.
          </p>
        </div>
        <PasswordForm
          submitLabel="Save and Continue"
          onDone={(u) => {
            setUser(u);
            navigate(homePath(u.role), { replace: true });
          }}
        />
        <button onClick={logout} className="w-full flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-rose-400">
          <LogOut size={14} /> Sign out
        </button>
      </div>
    </div>
  );
};
