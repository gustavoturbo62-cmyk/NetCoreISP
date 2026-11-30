import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminShell } from './components/layout/AdminShell';
import { LoginPage } from './features/auth/LoginPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { BillingPage } from './features/isp/BillingPage';
import { CustomersPage } from './features/isp/CustomersPage';
import { PlansPage } from './features/isp/PlansPage';
import { RoutersPage } from './features/isp/RoutersPage';
import { TicketsPage } from './features/isp/TicketsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { SetupWizardPage } from './features/setup/SetupWizardPage';
import { TenantsPage } from './features/tenants/TenantsPage';
import { SystemUpdatesPage } from './features/updates/SystemUpdatesPage';
import { AuthProvider, useAuth } from './providers/AuthProvider';
import { ConfirmModalProvider } from './providers/ConfirmModalProvider';
import { GlobalToastProvider } from './providers/GlobalToastProvider';
import { SystemConfigProvider } from './providers/SystemConfigProvider';

function FullPageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-7 w-7 rounded-full border-2 border-t-transparent animate-spin"
          style={{ borderColor: 'var(--brand-primary)', borderTopColor: 'transparent' }}
        />
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Cargando panel ISP...
        </span>
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, needsSetup } = useAuth();
  if (loading) return <FullPageLoader />;
  if (needsSetup) return <Navigate to="/setup" replace />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading, needsSetup } = useAuth();
  if (loading) return <FullPageLoader />;
  if (needsSetup) return <Navigate to="/setup" replace />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function SetupRoute({ children }: { children: ReactNode }) {
  const { loading, needsSetup } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!needsSetup) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <SystemConfigProvider>
      <GlobalToastProvider>
        <ConfirmModalProvider>
          <AuthProvider>
            <BrowserRouter basename="/admin">
              <Routes>
                <Route
                  path="/setup"
                  element={
                    <SetupRoute>
                      <SetupWizardPage />
                    </SetupRoute>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  element={
                    <RequireAuth>
                      <AdminShell />
                    </RequireAuth>
                  }
                >
                  <Route index element={<DashboardPage />} />
                  <Route path="/customers" element={<CustomersPage />} />
                  <Route path="/plans" element={<PlansPage />} />
                  <Route path="/routers" element={<RoutersPage />} />
                  <Route path="/billing" element={<BillingPage />} />
                  <Route path="/tickets" element={<TicketsPage />} />
                  <Route path="/tenants" element={<TenantsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/settings/updates" element={<SystemUpdatesPage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ConfirmModalProvider>
      </GlobalToastProvider>
    </SystemConfigProvider>
  );
}
