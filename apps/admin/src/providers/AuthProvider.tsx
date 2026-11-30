import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, setAccessToken } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  role: { id: string; slug: string; name: string };
  permissions: string[];
}

export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  isActive?: boolean;
}

export interface TenantMembership {
  tenant: TenantSummary;
  role: { id: string; slug: string; name: string };
}

interface AuthContextValue {
  user: AuthUser | null;
  activeTenant: TenantSummary | null;
  memberships: TenantMembership[];
  loading: boolean;
  needsSetup: boolean;
  dbConnected: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithPin: (pin: string) => Promise<void>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
  refreshSetupStatus: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTenant, setActiveTenant] = useState<TenantSummary | null>(null);
  const [memberships, setMemberships] = useState<TenantMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [dbConnected, setDbConnected] = useState(true);

  const refreshSetupStatus = useCallback(async () => {
    try {
      const status = await apiRequest<{ needsSetup: boolean; dbConnected: boolean }>(
        '/admin/api/v1/public/setup/status',
        { skipAuthRetry: true },
      );
      setNeedsSetup(status.needsSetup);
      setDbConnected(status.dbConnected);
    } catch {
      setDbConnected(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        const status = await apiRequest<{ needsSetup: boolean; dbConnected: boolean }>(
          '/admin/api/v1/public/setup/status',
          { skipAuthRetry: true },
        );
        if (!mounted) return;
        setNeedsSetup(status.needsSetup);
        setDbConnected(status.dbConnected);

        if (!status.needsSetup && status.dbConnected) {
          try {
            const refreshed = await apiRequest<{ accessToken: string }>(
              '/admin/api/v1/auth/refresh',
              { method: 'POST', skipAuthRetry: true },
            );
            setAccessToken(refreshed.accessToken);
            const me = await apiRequest<{
              user: AuthUser;
              activeTenant: TenantSummary | null;
              memberships: TenantMembership[];
            }>('/admin/api/v1/auth/me');
            if (!mounted) return;
            setUser(me.user);
            setActiveTenant(me.activeTenant);
            setMemberships(me.memberships);
          } catch {
            setAccessToken(null);
            setUser(null);
          }
        }
      } catch {
        if (mounted) setDbConnected(false);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{
      accessToken: string;
      user: AuthUser;
      activeTenant: TenantSummary | null;
      memberships: TenantMembership[];
    }>('/admin/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRetry: true,
    });

    setAccessToken(data.accessToken);
    setUser(data.user);
    setActiveTenant(data.activeTenant);
    setMemberships(data.memberships);
  }, []);

  const loginWithPin = useCallback(async (pin: string) => {
    const data = await apiRequest<{
      accessToken: string;
      user: AuthUser;
      activeTenant: TenantSummary | null;
      memberships: TenantMembership[];
    }>('/admin/api/v1/auth/login-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
      skipAuthRetry: true,
    });

    setAccessToken(data.accessToken);
    setUser(data.user);
    setActiveTenant(data.activeTenant);
    setMemberships(data.memberships);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/admin/api/v1/auth/logout', { method: 'POST', skipAuthRetry: true });
    } finally {
      setAccessToken(null);
      setUser(null);
      setActiveTenant(null);
      setMemberships([]);
    }
  }, []);

  const switchTenant = useCallback(async (tenantId: string) => {
    const data = await apiRequest<{ accessToken: string; activeTenant: TenantSummary }>(
      '/admin/api/v1/tenants/switch',
      {
        method: 'POST',
        body: JSON.stringify({ tenantId }),
      },
    );
    setAccessToken(data.accessToken);
    setActiveTenant(data.activeTenant);
  }, []);

  const hasPermission = useCallback(
    (perm: string) => {
      if (!user) return false;
      if (user.role.slug === 'superadmin') return true;
      return user.permissions.includes(perm);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        activeTenant,
        memberships,
        loading,
        needsSetup,
        dbConnected,
        login,
        loginWithPin,
        logout,
        switchTenant,
        refreshSetupStatus,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
