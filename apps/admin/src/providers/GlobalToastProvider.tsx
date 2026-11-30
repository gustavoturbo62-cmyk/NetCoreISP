import {
  createContext,
  useCallback,
  useContext,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { SystemAppearanceConfig } from '@netcore/shared';
import { useSystemConfig } from './SystemConfigProvider';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';
type ToastStyle = SystemAppearanceConfig['toastStyle'];

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  styleOverride?: ToastStyle;
  durationMs: number;
}

interface ToastContextValue {
  notify: (opts: {
    title: string;
    description?: string;
    variant?: ToastVariant;
    styleOverride?: ToastStyle;
  }) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const POSITION_CLASSES: Record<SystemAppearanceConfig['toastPosition'], string> = {
  TOP_RIGHT: 'top-4 right-4 items-end',
  TOP_CENTER: 'top-4 left-1/2 -translate-x-1/2 items-center',
  BOTTOM_RIGHT: 'bottom-4 right-4 items-end',
  BOTTOM_CENTER: 'bottom-4 left-1/2 -translate-x-1/2 items-center',
};

function getVariantColor(variant: ToastVariant): string {
  switch (variant) {
    case 'success':
      return 'var(--brand-accent)';
    case 'error':
      return 'var(--brand-danger)';
    case 'warning':
      return '#F59E0B';
    default:
      return 'var(--brand-primary)';
  }
}

function VariantIcon({ variant, color }: { variant: ToastVariant; color: string }) {
  const props = { className: 'h-4 w-4 shrink-0', style: { color } };
  if (variant === 'success') return <CheckCircle2 {...props} />;
  if (variant === 'error') return <XCircle {...props} />;
  if (variant === 'warning') return <AlertTriangle {...props} />;
  return <Info {...props} />;
}

export function GlobalToastProvider({ children }: { children: ReactNode }) {
  const { appearance } = useSystemConfig();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (opts: {
      title: string;
      description?: string;
      variant?: ToastVariant;
      styleOverride?: ToastStyle;
    }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = appearance.toastDurationMs || 4000;
      const item: ToastItem = {
        id,
        title: opts.title,
        description: opts.description,
        variant: opts.variant ?? 'info',
        styleOverride: opts.styleOverride,
        durationMs,
      };
      setToasts((prev) => [...prev.slice(-4), item]);
      window.setTimeout(() => dismiss(id), durationMs);
    },
    [appearance.toastDurationMs, dismiss],
  );

  const success = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'success' }),
    [notify],
  );
  const error = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'error' }),
    [notify],
  );
  const info = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'info' }),
    [notify],
  );
  const warning = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'warning' }),
    [notify],
  );

  return (
    <ToastContext.Provider value={{ notify, success, error, info, warning }}>
      {children}
      <div
        className={`fixed z-50 flex flex-col gap-2.5 pointer-events-none max-w-sm w-[calc(100vw-2rem)] ${
          POSITION_CLASSES[appearance.toastPosition]
        }`}
      >
        {toasts.map((item) => {
          const activeStyle = item.styleOverride ?? appearance.toastStyle;
          const accent = getVariantColor(item.variant);
          const isFilled = activeStyle === 'FILLED';
          const isGlass = activeStyle === 'GLASS';
          const isBordered = activeStyle === 'BORDERED';
          const isPill = activeStyle === 'PILL_FLOATING';
          const isAccentBar = activeStyle === 'ACCENT_BAR';

          const containerStyle: CSSProperties = {
            backgroundColor: isFilled
              ? accent
              : isGlass
                ? 'color-mix(in srgb, var(--bg-surface) 78%, transparent)'
                : 'var(--bg-surface)',
            borderColor: isBordered
              ? accent
              : isFilled
                ? 'transparent'
                : 'var(--border-subtle)',
            color: isFilled ? '#FFFFFF' : 'var(--text-primary)',
            borderLeftWidth: isAccentBar ? '4px' : undefined,
            borderLeftColor: isAccentBar ? accent : undefined,
          };

          return (
            <div
              key={item.id}
              role="status"
              style={containerStyle}
              className={`pointer-events-auto relative overflow-hidden border shadow-lg transition-all ${
                isPill ? 'rounded-full px-4 py-2.5' : 'rounded-xl px-3.5 py-3'
              } ${isGlass ? 'backdrop-blur-md' : ''}`}
            >
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5">
                  <VariantIcon variant={item.variant} color={isFilled ? '#FFFFFF' : accent} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold leading-snug">{item.title}</p>
                  {item.description && (
                    <p
                      className="text-xs mt-0.5 leading-relaxed"
                      style={{ color: isFilled ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)' }}
                    >
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  className="opacity-70 hover:opacity-100 cursor-pointer p-0.5"
                  aria-label="Cerrar notificación"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {appearance.toastShowProgress && !isPill && (
                <div
                  className="absolute bottom-0 left-0 h-0.5 w-full opacity-40"
                  style={{ backgroundColor: isFilled ? '#FFFFFF' : accent }}
                />
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe usarse dentro de GlobalToastProvider');
  }
  return ctx;
}
