import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_SYSTEM_APPEARANCE,
  type SystemAppearanceConfig,
} from '@netcore/shared';
import { apiRequest } from '../lib/api';

export interface CompanyInfo {
  tradeName: string;
  legalName: string;
  taxId?: string | null;
  logoLightUrl?: string | null;
  logoDarkUrl?: string | null;
  faviconUrl?: string | null;
  supportEmail?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  country?: string;
  timezone?: string;
  currency: string;
  locale: string;
}

type ThemePreference = 'LIGHT' | 'DARK' | 'SYSTEM';

interface SystemConfigContextValue {
  company: CompanyInfo;
  appearance: SystemAppearanceConfig;
  themeMode: ThemePreference;
  isDark: boolean;
  setThemeMode: (mode: ThemePreference) => void;
  toggleTheme: () => void;
  applyAppearancePreview: (next: SystemAppearanceConfig) => void;
  refreshConfig: () => Promise<void>;
}

const DEFAULT_COMPANY: CompanyInfo = {
  tradeName: 'NetCore ISP',
  legalName: 'NetCore ISP Cloud',
  currency: 'USD',
  locale: 'es',
};

const SystemConfigContext = createContext<SystemConfigContextValue | null>(null);

function applyCssTokens(cfg: SystemAppearanceConfig, isDark: boolean): void {
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);

  const style = root.style;
  style.setProperty('--brand-primary', isDark ? cfg.darkPrimaryColor : cfg.lightPrimaryColor);
  style.setProperty(
    '--brand-primary-foreground',
    isDark ? cfg.darkPrimaryForeground : cfg.lightPrimaryForeground,
  );
  style.setProperty(
    '--brand-secondary',
    isDark ? cfg.darkSecondaryColor : cfg.lightSecondaryColor,
  );
  style.setProperty('--brand-accent', isDark ? cfg.darkAccentColor : cfg.lightAccentColor);
  style.setProperty('--brand-danger', isDark ? cfg.darkDangerColor : cfg.lightDangerColor);
  style.setProperty('--bg-canvas', isDark ? cfg.darkBackgroundColor : cfg.lightBackgroundColor);
  style.setProperty('--bg-surface', isDark ? cfg.darkSurfaceColor : cfg.lightSurfaceColor);
  style.setProperty('--radius-base', cfg.borderRadius);
  style.setProperty(
    '--font-sans',
    `"${cfg.fontFamily}", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  );

  const baseSize =
    cfg.fontScale === 'compact' ? '13px' : cfg.fontScale === 'comfortable' ? '15px' : '14px';
  root.style.fontSize = baseSize;
}

export function SystemConfigProvider({ children }: { children: ReactNode }) {
  const [company, setCompany] = useState<CompanyInfo>(DEFAULT_COMPANY);
  const [appearance, setAppearance] = useState<SystemAppearanceConfig>(() => {
    try {
      const cached = localStorage.getItem('saas_theme_cache_v1');
      if (cached) return { ...DEFAULT_SYSTEM_APPEARANCE, ...JSON.parse(cached) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SYSTEM_APPEARANCE;
  });

  const [themeMode, setThemeModeState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem('saas_theme_mode');
    if (saved === 'LIGHT' || saved === 'DARK' || saved === 'SYSTEM') return saved;
    return 'SYSTEM';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  const isDark = themeMode === 'DARK' || (themeMode === 'SYSTEM' && systemPrefersDark);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    applyCssTokens(appearance, isDark);
  }, [appearance, isDark]);

  useEffect(() => {
    document.title = `${company.tradeName} — Panel Administrativo`;
    if (company.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = company.faviconUrl;
    }
  }, [company.tradeName, company.faviconUrl]);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await apiRequest<{
        company: CompanyInfo;
        appearance: SystemAppearanceConfig;
      }>('/admin/api/v1/public/bootstrap-config', { skipAuthRetry: true });

      if (data.company) setCompany(data.company);
      if (data.appearance) {
        const merged = { ...DEFAULT_SYSTEM_APPEARANCE, ...data.appearance };
        setAppearance(merged);
        try {
          localStorage.setItem('saas_theme_cache_v1', JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
    } catch {
      // keep cached/default values
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const setThemeMode = useCallback((mode: ThemePreference) => {
    setThemeModeState(mode);
    localStorage.setItem('saas_theme_mode', mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode(isDark ? 'LIGHT' : 'DARK');
  }, [isDark, setThemeMode]);

  const applyAppearancePreview = useCallback((next: SystemAppearanceConfig) => {
    setAppearance(next);
    try {
      localStorage.setItem('saas_theme_cache_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  return (
    <SystemConfigContext.Provider
      value={{
        company,
        appearance,
        themeMode,
        isDark,
        setThemeMode,
        toggleTheme,
        applyAppearancePreview,
        refreshConfig,
      }}
    >
      {children}
    </SystemConfigContext.Provider>
  );
}

export function useSystemConfig(): SystemConfigContextValue {
  const ctx = useContext(SystemConfigContext);
  if (!ctx) {
    throw new Error('useSystemConfig debe usarse dentro de SystemConfigProvider');
  }
  return ctx;
}
