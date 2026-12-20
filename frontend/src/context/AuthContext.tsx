import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { api } from '../services/api';
import type { Permission } from '../lib/permissions';

interface AuthContextType {
  user: User | null;
  token: string | null;
  role: UserRole | null;
  apartmentId: number | null;
  houseId: number | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  mustChangePassword: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  setUser: (user: User) => void;
  can: (permission: Permission) => boolean;
  superAdminContext: number | null;
  setSuperAdminContext: (apartmentId: number | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<User | null>(() => {
    const saved = localStorage.getItem('aptkeep_user');
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('aptkeep_token'));
  const [isLoading, setIsLoading] = useState<boolean>(!!token);
  const [superAdminContext, setSuperAdminContextState] = useState<number | null>(() => {
    const saved = localStorage.getItem('aptkeep_superadmin_apartment_context');
    return saved ? parseInt(saved, 10) : null;
  });

  const setUser = useCallback((u: User) => {
    setUserState(u);
    localStorage.setItem('aptkeep_user', JSON.stringify(u));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUserState(null);
    setSuperAdminContextState(null);
    localStorage.removeItem('aptkeep_token');
    localStorage.removeItem('aptkeep_user');
    localStorage.removeItem('aptkeep_superadmin_apartment_context');
  }, []);

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }
    api.get('/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => logout())
      .finally(() => setIsLoading(false));
  }, [token, setUser, logout]);

  const login = (newToken: string, newUser: User) => {
    localStorage.setItem('aptkeep_token', newToken);
    localStorage.removeItem('aptkeep_superadmin_apartment_context');
    setSuperAdminContextState(null);
    setToken(newToken);
    setUser(newUser);
  };

  const setSuperAdminContext = useCallback((apartmentId: number | null) => {
    setSuperAdminContextState(apartmentId);
    if (apartmentId) {
      localStorage.setItem('aptkeep_superadmin_apartment_context', apartmentId.toString());
    } else {
      localStorage.removeItem('aptkeep_superadmin_apartment_context');
    }
  }, []);

  const can = (permission: Permission) => !!user?.permissions?.includes(permission);

  const role = user?.role || null;
  const apartmentId = superAdminContext || user?.apartment_id || null;
  const houseId = user?.house_id || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        role,
        apartmentId,
        houseId,
        isAuthenticated: !!token,
        isLoading,
        mustChangePassword: !!user?.must_change_password,
        login,
        logout,
        setUser,
        can,
        superAdminContext,
        setSuperAdminContext,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
