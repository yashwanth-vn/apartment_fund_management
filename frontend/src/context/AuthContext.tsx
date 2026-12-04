import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { api } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  role: UserRole | null;
  apartmentId: number | null;
  houseId: number | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  superAdminContext: number | null;
  setSuperAdminContext: (apartmentId: number | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('aptkeep_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('aptkeep_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [superAdminContext, setSuperAdminContextState] = useState<number | null>(() => {
    const saved = localStorage.getItem('aptkeep_superadmin_apartment_context');
    return saved ? parseInt(saved, 10) : null;
  });

  useEffect(() => {
    if (token) {
      api.get('/auth/me')
        .then((res) => {
          setUser(res.data);
          localStorage.setItem('aptkeep_user', JSON.stringify(res.data));
        })
        .catch(() => {
          logout();
        })
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [token]);

  const login = (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('aptkeep_token', newToken);
    localStorage.setItem('aptkeep_user', JSON.stringify(newUser));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('aptkeep_token');
    localStorage.removeItem('aptkeep_user');
    localStorage.removeItem('aptkeep_superadmin_apartment_context');
  };

  const setSuperAdminContext = (apartmentId: number | null) => {
    setSuperAdminContextState(apartmentId);
    if (apartmentId) {
      localStorage.setItem('aptkeep_superadmin_apartment_context', apartmentId.toString());
    } else {
      localStorage.removeItem('aptkeep_superadmin_apartment_context');
    }
  };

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
        login,
        logout,
        superAdminContext,
        setSuperAdminContext,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
