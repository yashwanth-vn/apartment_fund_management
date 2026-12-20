import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { LoginPage } from './pages/auth/LoginPage';
import { ChangePasswordPage } from './pages/auth/ChangePasswordPage';
import { SuperAdminDashboard } from './pages/superadmin/SuperAdminDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { HouseManager } from './pages/admin/HouseManager';
import { OwnerManager } from './pages/admin/OwnerManager';
import { UserManager } from './pages/admin/UserManager';
import { AuditLogView } from './pages/admin/AuditLogView';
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
import { PayNow } from './pages/owner/PayNow';
import { PaymentsManager } from './pages/admin/PaymentsManager';
import { homePath, STAFF_ROLES, type Permission } from './lib/permissions';
import type { UserRole } from './types';

const FullScreenMessage: React.FC<{ text: string }> = ({ text }) => (
  <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 font-medium">{text}</div>
);

const AppLayout: React.FC = () => {
  const { isAuthenticated, isLoading, mustChangePassword } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  if (isLoading) return <FullScreenMessage text="Loading AptKeep..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (mustChangePassword) return <Navigate to="/change-password" replace />;

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <Navbar onMenuClick={() => setMenuOpen(true)} />
        <main className="p-4 md:p-8 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

/** Allow a route by role, and optionally also require a permission. */
const Guard: React.FC<{ roles: UserRole[]; permission?: Permission }> = ({ roles, permission }) => {
  const { role, can } = useAuth();
  if (!role) return <Navigate to="/login" replace />;
  if (!roles.includes(role) || (permission && !can(permission))) {
    return <Navigate to={homePath(role)} replace />;
  }
  return <Outlet />;
};

export const AppContent: React.FC = () => {
  const { role } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />

      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to={homePath(role)} replace />} />

        <Route element={<Guard roles={['super_admin']} />}>
          <Route path="/superadmin" element={<SuperAdminDashboard />} />
          <Route path="/superadmin/apartments" element={<SuperAdminDashboard />} />
        </Route>

        {/* Apartment-wide area: admins, treasurers and viewers (read-only) */}
        <Route element={<Guard roles={STAFF_ROLES} />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/houses" element={<HouseManager />} />
          <Route path="/admin/contributions" element={<ContributionRecorder />} />
          <Route path="/admin/expenses" element={<ExpenseManager />} />
          <Route path="/admin/categories" element={<CategoryManager />} />
          <Route path="/admin/ledger" element={<LedgerView />} />
          <Route path="/admin/notices" element={<NoticesManager />} />
          <Route path="/admin/reports" element={<ReportsPage />} />
        </Route>
        <Route element={<Guard roles={STAFF_ROLES} permission="users:read" />}>
          <Route path="/admin/owners" element={<OwnerManager />} />
          <Route path="/admin/users" element={<UserManager />} />
        </Route>
        <Route element={<Guard roles={STAFF_ROLES} permission="settlements:run" />}>
          <Route path="/admin/settlement" element={<SettlementEngine />} />
        </Route>
        <Route element={<Guard roles={STAFF_ROLES} permission="apartment:read_all" />}>
          <Route path="/admin/payments" element={<PaymentsManager />} />
        </Route>
        <Route element={<Guard roles={STAFF_ROLES} permission="audit:read" />}>
          <Route path="/admin/audit" element={<AuditLogView />} />
        </Route>

        {/* House owner area: scoped to the owner's own house */}
        <Route element={<Guard roles={['house_owner']} />}>
          <Route path="/owner" element={<OwnerDashboard />} />
          <Route path="/owner/pay" element={<PayNow />} />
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

export const App: React.FC = () => (
  <AuthProvider>
    <ThemeProvider>
      <Router>
        <AppContent />
      </Router>
    </ThemeProvider>
  </AuthProvider>
);

export default App;
