import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';
import type { SystemAppearanceConfig } from '@netcore/shared';
import { useSystemConfig } from './SystemConfigProvider';

type ModalStyle = SystemAppearanceConfig['modalStyle'];

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  styleOverride?: ModalStyle;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmModalContext = createContext<ConfirmFn | null>(null);

export function ConfirmModalProvider({ children }: { children: ReactNode }) {
  const { appearance } = useSystemConfig();
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((opts) => {
    setOptions(opts);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleClose = (result: boolean) => {
    setOptions(null);
    resolverRef.current?.(result);
    resolverRef.current = null;
  };

  const activeStyle = options?.styleOverride ?? appearance.modalStyle;
  const isDestructive = Boolean(options?.destructive);
  const accentColor = isDestructive ? 'var(--brand-danger)' : 'var(--brand-primary)';

  return (
    <ConfirmModalContext.Provider value={confirm}>
      {children}
      {options && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
            appearance.modalBackdrop === 'blur'
              ? 'bg-black/50 backdrop-blur-sm'
              : 'bg-black/60'
          }`}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`w-full max-w-md overflow-hidden border shadow-2xl transition-all ${
              activeStyle === 'GLASS' ? 'backdrop-blur-xl' : ''
            } ${activeStyle === 'MINIMAL_BORDER' ? 'border-2' : ''}`}
            style={{
              borderRadius: 'var(--radius-base)',
              backgroundColor:
                activeStyle === 'GLASS'
                  ? 'color-mix(in srgb, var(--bg-surface) 84%, transparent)'
                  : 'var(--bg-surface)',
              borderColor:
                activeStyle === 'MINIMAL_BORDER' ? accentColor : 'var(--border-subtle)',
            }}
          >
            {activeStyle === 'DESTRUCTIVE_BANNER' && (
              <div
                className="px-5 py-3 flex items-center gap-2 text-white text-xs font-semibold"
                style={{ backgroundColor: accentColor }}
              >
                <AlertTriangle className="h-4 w-4" />
                Confirmación requerida
              </div>
            )}

            <div className="p-6">
              {activeStyle === 'CENTERED_ICON' ? (
                <div className="text-center space-y-3">
                  <div
                    className="mx-auto h-11 w-11 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${accentColor} 15%, transparent)`,
                      color: accentColor,
                    }}
                  >
                    {isDestructive ? (
                      <AlertTriangle className="h-5 w-5" />
                    ) : (
                      <HelpCircle className="h-5 w-5" />
                    )}
                  </div>
                  <h3 className="text-base font-semibold">{options.title}</h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {options.description}
                  </p>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold">{options.title}</h3>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {options.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleClose(false)}
                    className="opacity-60 hover:opacity-100 cursor-pointer p-1"
                    aria-label="Cerrar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div
                className={`mt-6 flex gap-2.5 ${
                  activeStyle === 'SPLIT_ACTION'
                    ? 'grid grid-cols-2'
                    : activeStyle === 'CENTERED_ICON'
                      ? 'justify-center'
                      : 'justify-end'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border cursor-pointer transition-opacity hover:opacity-85"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {options.cancelLabel ?? 'Cancelar'}
                </button>
                <button
                  type="button"
                  onClick={() => handleClose(true)}
                  className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: accentColor,
                    color: isDestructive ? '#FFFFFF' : 'var(--brand-primary-foreground)',
                  }}
                >
                  {options.confirmLabel ?? 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ConfirmModalContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmModalContext);
  if (!ctx) {
    throw new Error('useConfirm debe usarse dentro de ConfirmModalProvider');
  }
  return ctx;
}
