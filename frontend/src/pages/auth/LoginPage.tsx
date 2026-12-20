import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Building2, AlertCircle, ArrowRight, Info } from 'lucide-react';

import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { homePath } from '../../lib/permissions';
import type { User } from '../../types';

// Demo shortcuts only appear in `npm run dev` builds, for accounts created by `python seed.py --demo`.
const DEMO_ACCOUNTS = [
  { label: 'Apt Admin', email: 'admin@emerald.example' },
  { label: 'Treasurer', email: 'treasurer@emerald.example' },
  { label: 'Viewer', email: 'viewer@emerald.example' },
  { label: 'House Owner', email: 'owner101@emerald.example' },
];
const DEMO_PASSWORD = 'Demo@1234';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { login, isAuthenticated, role, mustChangePassword } = useAuth();
  const navigate = useNavigate();

  if (isAuthenticated && role) {
    return <Navigate to={mustChangePassword ? '/change-password' : homePath(role)} replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      const { access_token, ...profile } = res.data;
      login(access_token, profile as User);
      navigate(profile.must_change_password ? '/change-password' : homePath(profile.role));
    } catch (err) {
      setError(apiError(err, 'Failed to sign in. Please check your email and password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-6 relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md space-y-8 relative z-10">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 shadow-xl shadow-blue-500/20 text-white mb-2">
            <Building2 size={28} />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">AptKeep</h1>
          <p className="text-sm text-slate-400 font-medium">Apartment Maintenance & Common Fund Management</p>
        </div>

        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 p-8 rounded-3xl shadow-2xl space-y-6">
          {error && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-start space-x-3 text-rose-400 text-xs font-medium">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <Input label="Email Address" type="email" autoComplete="username" placeholder="you@example.com"
              value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Password" type="password" autoComplete="current-password" placeholder="••••••••"
              value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Button type="submit" fullWidth disabled={loading} icon={<ArrowRight size={16} />}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <div className="flex items-start gap-2 text-[11px] text-slate-400">
            <Info size={14} className="shrink-0 mt-0.5 text-blue-400" />
            <span>
              Accounts are created by your apartment administrator. If you don't have a login or forgot your
              password, ask them to create or reset it.
            </span>
          </div>

          {import.meta.env.DEV && (
            <div className="pt-4 border-t border-slate-800/80 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Demo accounts (dev only, password {DEMO_PASSWORD})
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((a) => (
                  <button key={a.email} type="button"
                    onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); }}
                    className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-left transition-colors">
                    <div className="text-blue-400 text-xs font-semibold">{a.label}</div>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">{a.email}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
