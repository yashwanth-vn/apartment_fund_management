import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { ClerkProvider } from '@clerk/clerk-react';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { LoginPage } from './pages/auth/LoginPage';
import { SuperAdminDashboard } from './pages/superadmin/SuperAdminDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { HouseManager } from './pages/admin/HouseManager';
import { OwnerManager } from './pages/admin/OwnerManager';
import { ContributionRecorder } from './pages/admin/ContributionRecorder';
import { ExpenseManager } from './pages/admin/ExpenseManager';
import { CategoryManager } from './pages/admin/CategoryManager';
import { SettlementEngine } from './pages/admin/SettlementEngine';
import { LedgerView } from './pages/admin/LedgerView';
import { NoticesManager } from './pages/admin/NoticesManager';
import { ReportsPage } from './pages/admin/ReportsPage';
import { OwnerDashboard } from './pages/owner/OwnerDashboard';
import { MySettlements } from './pages/owner/MySettlements';
import { CommonExpenses } from './pages/owner/CommonExpenses';

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || "pk_test_bG95YWwtdG91Y2FuLTM3LmNsZXJrLmFjY291bnRzLmRldiQ";

const AppLayout: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 font-medium">
        Loading AptKeep SaaS...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <Navbar />
        <main className="p-8 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

const RoleGuard: React.FC<{ allowedRoles: string[] }> = ({ allowedRoles }) => {
  const { role } = useAuth();
  if (role && !allowedRoles.includes(role)) {
    if (role === 'super_admin') return <Navigate to="/superadmin" replace />;
    if (role === 'apartment_admin') return <Navigate to="/admin" replace />;
    return <Navigate to="/owner" replace />;
  }
  return <Outlet />;
};

export const AppContent: React.FC = () => {
  const { role } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<AppLayout />}>
        {/* Default Root Redirect */}
        <Route
          path="/"
          element={
            role === 'super_admin' ? (
              <Navigate to="/superadmin" replace />
            ) : role === 'apartment_admin' ? (
              <Navigate to="/admin" replace />
            ) : (
              <Navigate to="/owner" replace />
            )
          }
        />

        {/* Super Admin Routes */}
        <Route element={<RoleGuard allowedRoles={['super_admin']} />}>
          <Route path="/superadmin" element={<SuperAdminDashboard />} />
          <Route path="/superadmin/apartments" element={<SuperAdminDashboard />} />
        </Route>

        {/* Apartment Admin Routes */}
        <Route element={<RoleGuard allowedRoles={['super_admin', 'apartment_admin']} />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/houses" element={<HouseManager />} />
          <Route path="/admin/owners" element={<OwnerManager />} />
          <Route path="/admin/contributions" element={<ContributionRecorder />} />
          <Route path="/admin/expenses" element={<ExpenseManager />} />
          <Route path="/admin/categories" element={<CategoryManager />} />
          <Route path="/admin/settlement" element={<SettlementEngine />} />
          <Route path="/admin/ledger" element={<LedgerView />} />
          <Route path="/admin/notices" element={<NoticesManager />} />
          <Route path="/admin/reports" element={<ReportsPage />} />
        </Route>

        {/* House Owner Routes */}
        <Route element={<RoleGuard allowedRoles={['house_owner', 'super_admin', 'apartment_admin']} />}>
          <Route path="/owner" element={<OwnerDashboard />} />
          <Route path="/owner/contributions" element={<ContributionRecorder />} />
          <Route path="/owner/settlements" element={<MySettlements />} />
          <Route path="/owner/ledger" element={<LedgerView />} />
          <Route path="/owner/statements" element={<ReportsPage />} />
          <Route path="/owner/common-expenses" element={<CommonExpenses />} />
          <Route path="/owner/notices" element={<NoticesManager />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY}>
      <AuthProvider>
        <ThemeProvider>
          <Router>
            <AppContent />
          </Router>
        </ThemeProvider>
      </AuthProvider>
    </ClerkProvider>
  );
};

export default App;
