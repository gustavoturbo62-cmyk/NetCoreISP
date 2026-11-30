import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Delete, Eye, EyeOff, KeyRound, Lock, Mail, Moon, Router, Sun } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import { useSystemConfig } from '../../providers/SystemConfigProvider';

const PIN_LENGTH = 8;

function formatSpanishDate(date: Date): string {
  const formatted = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function LoginPage() {
  const navigate = useNavigate();
  const { login, loginWithPin } = useAuth();
  const { company, isDark, toggleTheme } = useSystemConfig();
  const toast = useToast();

  const [authTab, setAuthTab] = useState<'pin' | 'password' | 'forgot'>('pin');
  const [now, setNow] = useState(() => new Date());

  // PIN state
  const [pin, setPin] = useState('');
  const [pinShake, setPinShake] = useState(false);

  // Email + Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoUrl = isDark ? company.logoDarkUrl || company.logoLightUrl : company.logoLightUrl;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  const submitPin = useCallback(
    async (value: string) => {
      if (loading) return;
      setErrorMsg(null);
      setLoading(true);
      try {
        await loginWithPin(value);
        toast.success('Acceso autorizado', `Bienvenido a ${company.tradeName}`);
        navigate('/', { replace: true });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'PIN incorrecto');
        setPinShake(true);
        window.setTimeout(() => {
          setPinShake(false);
          setPin('');
        }, 420);
      } finally {
        setLoading(false);
      }
    },
    [company.tradeName, loading, loginWithPin, navigate, toast],
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (loading) return;
      setErrorMsg(null);
      setPin((prev) => {
        if (prev.length >= PIN_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === PIN_LENGTH) {
          void submitPin(next);
        }
        return next;
      });
    },
    [loading, submitPin],
  );

  const removeLastDigit = useCallback(() => {
    if (loading) return;
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  }, [loading]);

  const clearPin = useCallback(() => {
    if (loading) return;
    setErrorMsg(null);
    setPin('');
  }, [loading]);

  // Full physical keyboard support when in PIN mode
  useEffect(() => {
    if (authTab !== 'pin') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        removeLastDigit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearPin();
      } else if (e.key === 'Enter' && pin.length >= 6) {
        e.preventDefault();
        void submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authTab, appendDigit, clearPin, pin, removeLastDigit, submitPin]);

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await login(email, password);
      toast.success('Sesión iniciada', `Bienvenido a ${company.tradeName}`);
      navigate('/', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Credenciales inválidas');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ message: string }>('/admin/api/v1/auth/forgot-password', {
        method: 'POST',
        skipAuthRetry: true,
        body: JSON.stringify({ email }),
      });
      toast.info('Solicitud enviada', data.message);
      setAuthTab('password');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative">
      {/* Subtle Theme Switcher top-right */}
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed top-4 right-4 inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer transition-opacity hover:opacity-85"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-primary)',
        }}
      >
        {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        {isDark ? 'Claro' : 'Oscuro'}
      </button>

      {/* Split Card Container */}
      <div
        className="w-full max-w-[820px] rounded-2xl border shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* LEFT COLUMN — Brand, Operations Copy & Live Clock */}
        <div
          className="p-7 sm:p-9 flex flex-col justify-between gap-10 border-b md:border-b-0 md:border-r"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {/* Brand Header */}
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={company.tradeName}
                className="h-10 w-10 rounded-xl object-contain"
              />
            ) : (
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                <Router className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-tight truncate">{company.legalName}</p>
              <p
                className="text-[11px] font-medium uppercase tracking-wider truncate mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                {company.tradeName}
              </p>
            </div>
          </div>

          {/* Center Value Copy */}
          <div className="space-y-2.5">
            <h1 className="text-2xl font-semibold tracking-tight leading-snug">
              Control de red y operaciones
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Acceso interno para gestión de clientes, facturación, routers MikroTik, cortes y
              soporte técnico.
            </p>
          </div>

          {/* Bottom Live Clock & Security Indicator */}
          <div className="space-y-3">
            <div>
              <div className="text-3xl font-semibold font-mono-tech tracking-tight leading-none">
                {formatTime(now)}
              </div>
              <p className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
                {formatSpanishDate(now)}
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              />
              <span>
                Sesión cifrada · {authTab === 'pin' ? 'Acceso por PIN' : 'Acceso por credenciales'}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN — PIN Keypad + Password Switcher */}
        <div className="p-7 sm:p-9 flex flex-col justify-between gap-5">
          {/* Segmented Auth Method Switcher */}
          {authTab !== 'forgot' && (
            <div
              className="grid grid-cols-2 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setAuthTab('pin');
                }}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all"
                style={{
                  backgroundColor: authTab === 'pin' ? 'var(--bg-surface)' : 'transparent',
                  color: authTab === 'pin' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: authTab === 'pin' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                PIN Rápido
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setAuthTab('password');
                }}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all"
                style={{
                  backgroundColor: authTab === 'password' ? 'var(--bg-surface)' : 'transparent',
                  color: authTab === 'password' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: authTab === 'password' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                <Mail className="h-3.5 w-3.5" />
                Correo y Clave
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              className="rounded-lg border px-3 py-2 text-xs text-center"
              style={{
                borderColor: 'var(--brand-danger)',
                backgroundColor: 'color-mix(in srgb, var(--brand-danger) 10%, transparent)',
                color: 'var(--brand-danger)',
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* MODE 1: PIN KEYPAD */}
          {authTab === 'pin' && (
            <div className="flex-1 flex flex-col items-center justify-center space-y-5">
              <div className="text-center space-y-1">
                <h2 className="text-sm font-semibold">Ingresa tu PIN</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Código personal de 6 a 8 dígitos
                </p>
              </div>

              {/* 8-dot PIN Indicator */}
              <div
                className={`flex items-center gap-2.5 py-1 transition-transform ${
                  pinShake ? 'translate-x-1' : ''
                }`}
              >
                {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                  const filled = idx < pin.length;
                  return (
                    <span
                      key={idx}
                      className="h-2.5 w-2.5 rounded-full border transition-all duration-150"
                      style={{
                        borderColor: filled ? 'var(--brand-primary)' : 'var(--border-subtle)',
                        backgroundColor: filled ? 'var(--brand-primary)' : 'transparent',
                        transform: filled ? 'scale(1.15)' : 'scale(1)',
                      }}
                    />
                  );
                })}
              </div>

              {/* Tactile 3x4 Keypad */}
              <div className="grid grid-cols-3 gap-2.5 w-full max-w-[260px]">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={loading}
                    onClick={() => appendDigit(digit)}
                    className="h-12 rounded-xl border text-base font-medium font-mono-tech cursor-pointer transition-all active:scale-95 hover:opacity-90 disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {digit}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={loading || pin.length === 0}
                  onClick={clearPin}
                  className="h-12 rounded-xl text-xs font-medium cursor-pointer transition-opacity hover:opacity-80 disabled:opacity-40"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Limpiar
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => appendDigit('0')}
                  className="h-12 rounded-xl border text-base font-medium font-mono-tech cursor-pointer transition-all active:scale-95 hover:opacity-90 disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  0
                </button>

                <button
                  type="button"
                  disabled={loading || pin.length === 0}
                  onClick={removeLastDigit}
                  className="h-12 rounded-xl flex items-center justify-center cursor-pointer transition-opacity hover:opacity-80 disabled:opacity-40"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Borrar último dígito"
                >
                  <Delete className="h-4 w-4" />
                </button>
              </div>

              {pin.length >= 6 && pin.length < PIN_LENGTH && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void submitPin(pin)}
                  className="w-full max-w-[260px] py-2 text-xs font-semibold rounded-xl cursor-pointer"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--brand-primary-foreground)',
                  }}
                >
                  {loading ? 'Validando PIN...' : 'Ingresar con PIN'}
                </button>
              )}

              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                También puedes escribir con el teclado
              </p>
            </div>
          )}

          {/* MODE 2: EMAIL + PASSWORD */}
          {authTab === 'password' && (
            <form
              onSubmit={handlePasswordLogin}
              className="flex-1 flex flex-col justify-center space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">Iniciar sesión</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Usa tu correo corporativo y contraseña
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Correo electrónico</label>
                <div className="relative">
                  <Mail
                    className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operador@tu-isp.com"
                    className="w-full rounded-xl border pl-9 pr-3 py-2.5 text-xs outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium">Contraseña</label>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setAuthTab('forgot');
                    }}
                    className="text-[11px] cursor-pointer hover:underline"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    ¿Olvidaste tu clave?
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border pl-9 pr-10 py-2.5 text-xs outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-xs font-semibold rounded-xl cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                {loading ? 'Validando acceso...' : 'Entrar al panel'}
              </button>
            </form>
          )}

          {/* MODE 3: FORGOT PASSWORD */}
          {authTab === 'forgot' && (
            <form
              onSubmit={handleForgot}
              className="flex-1 flex flex-col justify-center space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">Recuperar contraseña</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Te enviaremos instrucciones mediante la conexión de correo configurada.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Correo electrónico</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operador@tu-isp.com"
                  className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                {loading ? 'Enviando...' : 'Enviar instrucciones'}
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('password')}
                className="w-full text-xs cursor-pointer py-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Volver al inicio de sesión
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
