import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Shield, KeyRound, AlertCircle, ArrowRight, Sparkles } from 'lucide-react';
import { useClerk, useUser } from '@clerk/clerk-react';

import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();
  const clerk = useClerk();
  const { isLoaded, isSignedIn, user: clerkUser } = useUser();

  // If user authenticated via Clerk (e.g. Clerk Google SSO or Email OTP)
  useEffect(() => {
    if (isLoaded && isSignedIn && clerkUser) {
      const userEmail = clerkUser.primaryEmailAddress?.emailAddress;
      const fullName = clerkUser.fullName || clerkUser.firstName || 'User';
      if (userEmail) {
        handleClerkBackendSync(userEmail, fullName);
      }
    }
  }, [isLoaded, isSignedIn, clerkUser]);

  const handleClerkBackendSync = async (clerkEmail: string, fullName: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/clerk-login', {
        email: clerkEmail,
        full_name: fullName
      });
      const { access_token, role, full_name, apartment_id, house_id, apartment_name } = res.data;

      login(access_token, {
        id: 0,
        email: clerkEmail,
        full_name,
        role,
        apartment_id,
        house_id,
        apartment_name
      });

      redirectByRole(role);
    } catch (err: any) {
      setError(err.response?.data?.detail || `Email ${clerkEmail} is not registered in AptKeep yet.`);
    } finally {
      setLoading(false);
    }
  };

  const handleStandardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/auth/login', { email, password });
      const { access_token, role, full_name, apartment_id, house_id, apartment_name } = res.data;

      login(access_token, {
        id: 0,
        email,
        full_name,
        role,
        apartment_id,
        house_id,
        apartment_name
      });

      redirectByRole(role);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to authenticate. Please check your email and password.');
    } finally {
      setLoading(false);
    }
  };

  const openClerkSignIn = () => {
    clerk.openSignIn({
      afterSignInUrl: '/login',
      afterSignUpUrl: '/login'
    });
  };

  const redirectByRole = (role: string) => {
    if (role === 'super_admin') navigate('/superadmin');
    else if (role === 'apartment_admin') navigate('/admin');
    else navigate('/owner');
  };

  const fillQuickPreset = (pEmail: string, pPass: string) => {
    setEmail(pEmail);
    setPassword(pPass);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-6 relative overflow-hidden">
      {/* Background Decorative Gradients */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md space-y-8 relative z-10">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 shadow-xl shadow-blue-500/20 text-white mb-2">
            <Building2 size={28} />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">AptKeep SaaS</h1>
          <p className="text-sm text-slate-400 font-medium">Apartment Maintenance & Common Fund Management</p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 p-8 rounded-3xl shadow-2xl space-y-6">
          {error && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-start space-x-3 text-rose-400 text-xs font-medium">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Clerk SSO Authentication Button */}
          <div>
            <button
              type="button"
              onClick={openClerkSignIn}
              className="w-full flex items-center justify-center space-x-3 py-3.5 px-4 rounded-xl bg-gradient-to-r from-blue-600/20 to-purple-600/20 hover:from-blue-600/30 hover:to-purple-600/30 border border-blue-500/30 text-sm font-semibold text-white transition-all shadow-lg group"
            >
              <Sparkles size={18} className="text-blue-400 group-hover:scale-110 transition-transform" />
              <span>Sign in with Google / Clerk OAuth</span>
            </button>
          </div>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-800 w-full" />
            <span className="bg-slate-900 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 absolute">
              or sign in with password
            </span>
          </div>

          {/* Standard Form */}
          <form onSubmit={handleStandardLogin} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              placeholder="admin@emerald.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" fullWidth disabled={loading} icon={<ArrowRight size={16} />}>
              {loading ? 'Authenticating...' : 'Sign In to Portal'}
            </Button>
          </form>

          {/* Quick Demo Credentials */}
          <div className="pt-4 border-t border-slate-800/80 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quick Demo Credentials:</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillQuickPreset('admin@emerald.com', 'admin123')}
                className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-left transition-colors group"
              >
                <div className="flex items-center space-x-1.5 text-blue-400 text-xs font-semibold">
                  <Shield size={12} />
                  <span>Apt Admin</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">admin@emerald.com</p>
              </button>

              <button
                type="button"
                onClick={() => fillQuickPreset('superadmin@aptkeep.com', 'admin123')}
                className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-left transition-colors group"
              >
                <div className="flex items-center space-x-1.5 text-purple-400 text-xs font-semibold">
                  <KeyRound size={12} />
                  <span>Super Admin</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">superadmin@aptkeep.com</p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
