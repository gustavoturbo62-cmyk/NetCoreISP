import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  CreditCard,
  Delete,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  Mail,
  Moon,
  Network,
  Router,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import { useSystemConfig } from '../../providers/SystemConfigProvider';

const DNI_LENGTH = 8;

function formatSpanishDate(date: Date): string {
  const formatted = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatClock(date: Date): string {
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function LoginPage() {
  const navigate = useNavigate();
  const { login, loginWithPin } = useAuth();
  const { company, isDark, toggleTheme } = useSystemConfig();
  const toast = useToast();

  const [authTab, setAuthTab] = useState<'dni' | 'password' | 'forgot'>('dni');
  const [now, setNow] = useState(() => new Date());

  // DNI PIN state
  const [dniPin, setDniPin] = useState('');
  const [pinShake, setPinShake] = useState(false);

  // Email + Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoUrl = isDark ? company.logoDarkUrl || company.logoLightUrl : company.logoLightUrl;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const submitDniPin = useCallback(
    async (value: string) => {
      if (loading) return;
      setErrorMsg(null);
      setLoading(true);
      try {
        await loginWithPin(value);
        toast.success('Acceso autorizado', `Bienvenido a ${company.tradeName}`);
        navigate('/', { replace: true });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'DNI no reconocido o inactivo');
        setPinShake(true);
        window.setTimeout(() => {
          setPinShake(false);
          setDniPin('');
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
      setDniPin((prev) => {
        if (prev.length >= DNI_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === DNI_LENGTH) {
          void submitDniPin(next);
        }
        return next;
      });
    },
    [loading, submitDniPin],
  );

  const removeLastDigit = useCallback(() => {
    if (loading) return;
    setErrorMsg(null);
    setDniPin((prev) => prev.slice(0, -1));
  }, [loading]);

  const clearPin = useCallback(() => {
    if (loading) return;
    setErrorMsg(null);
    setDniPin('');
  }, [loading]);

  // Full keyboard typing support in DNI mode
  useEffect(() => {
    if (authTab !== 'dni') return;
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authTab, appendDigit, clearPin, removeLastDigit]);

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
    <div className="min-h-[100dvh] flex items-center justify-center p-0 sm:p-6">
      {/* Original Architectural Split Frame — Strictly Fixed Height on Desktop (md:h-[560px]); Full-Screen Mobile Keypad without Header */}
      <div
        className="w-full min-h-[100dvh] sm:min-h-0 max-w-[920px] md:h-[560px] rounded-none sm:rounded-2xl border-0 sm:border shadow-none sm:shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* LEFT PANEL (5 cols) — Hidden on Mobile for clean headerless thumb keypad */}
        <div
          className="hidden md:flex md:col-span-5 p-8 flex-col justify-between text-zinc-100 relative overflow-hidden"
          style={{
            backgroundColor: '#0B0D12',
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          {/* Top Brand + Live Telemetry Pill */}
          <div className="flex items-center justify-between gap-2 relative z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={company.tradeName}
                  className="h-9 w-9 rounded-xl object-contain bg-white/10 p-1"
                />
              ) : (
                <div
                  className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--brand-primary-foreground)',
                  }}
                >
                  <Router className="h-4.5 w-4.5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{company.tradeName}</p>
                <p className="text-[11px] text-zinc-400 truncate">{company.legalName}</p>
              </div>
            </div>
          </div>

          {/* Middle Headline + 3 Compact NOC Pillars */}
          <div className="space-y-5 my-6 md:my-0 relative z-10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-300">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--brand-accent)' }}
                />
                Plataforma Multi-Tenant ISP
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-white leading-snug">
                Operación de red sin fricción.
              </h1>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Consola unificada para aprovisionamiento, cobranza, cortes automáticos y soporte.
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                { icon: Network, text: 'Nodos MikroTik / RouterOS con claves cifradas' },
                { icon: CreditCard, text: 'Facturación por lote y reconexión al pagar' },
                { icon: Activity, text: 'Auditoría en vivo y aislamiento por Tenant' },
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-2.5 text-xs text-zinc-300">
                  <div className="h-6 w-6 rounded-md bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                    <item.icon className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                  </div>
                  <span className="leading-snug">{item.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Clock Bar */}
          <div className="pt-4 border-t border-white/10 flex items-end justify-between gap-2 relative z-10">
            <div>
              <div className="text-xl font-semibold font-mono-tech text-white tracking-tight">
                {formatClock(now)}
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">{formatSpanishDate(now)}</p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--brand-accent)' }} />
              <span>TLS · Cifrado</span>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL (7 cols) — Fixed-Height Auth Stage (Zero Layout Shift) */}
        <div className="md:col-span-7 px-5 py-6 sm:p-9 flex flex-col min-h-[100dvh] sm:min-h-0 h-full">
          {/* Top Bar: Underline Auth Tabs + Theme Toggle */}
          <div
            className="flex items-center justify-between gap-3 border-b pb-3 shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setAuthTab('dni');
                }}
                className="relative pb-3 -mb-[13px] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  color: authTab === 'dni' ? 'var(--brand-primary)' : 'var(--text-muted)',
                  borderBottom:
                    authTab === 'dni'
                      ? '2px solid var(--brand-primary)'
                      : '2px solid transparent',
                }}
              >
                <Fingerprint className="h-3.5 w-3.5" />
                Acceso por DNI
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setAuthTab('password');
                }}
                className="relative pb-3 -mb-[13px] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  color:
                    authTab === 'password' || authTab === 'forgot'
                      ? 'var(--brand-primary)'
                      : 'var(--text-muted)',
                  borderBottom:
                    authTab === 'password' || authTab === 'forgot'
                      ? '2px solid var(--brand-primary)'
                      : '2px solid transparent',
                }}
              >
                <Mail className="h-3.5 w-3.5" />
                Correo y Clave
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-lg border cursor-pointer transition-opacity hover:opacity-80"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
              title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Fixed-height Error Slot (reserves space cleanly without shifting card height) */}
          <div className="min-h-[34px] flex items-center justify-center pt-2 shrink-0">
            {errorMsg && (
              <div
                className="w-full rounded-lg border px-3 py-1.5 text-xs text-center"
                style={{
                  borderColor: 'var(--brand-danger)',
                  backgroundColor: 'color-mix(in srgb, var(--brand-danger) 10%, transparent)',
                  color: 'var(--brand-danger)',
                }}
              >
                {errorMsg}
              </div>
            )}
          </div>

          {/* Main Centered Auth Stage — Fills remaining height identically in all tabs */}
          <div className="flex-1 flex flex-col justify-center">
            {authTab === 'dni' && (
              <div className="w-full max-w-sm md:max-w-[320px] mx-auto space-y-6 md:space-y-5">
                <div className="text-center space-y-1">
                  <h2 className="text-lg md:text-base font-semibold tracking-tight">
                    Ingresa tu DNI
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Tu DNI de 8 dígitos funciona como PIN personal
                  </p>
                </div>

                {/* 8 Segmented Digit Boxes */}
                <div
                  className={`grid grid-cols-8 gap-2 md:gap-1.5 transition-transform ${
                    pinShake ? 'translate-x-1' : ''
                  }`}
                >
                  {Array.from({ length: DNI_LENGTH }).map((_, idx) => {
                    const filled = idx < dniPin.length;
                    const active = idx === dniPin.length;
                    return (
                      <div
                        key={idx}
                        className="h-11 md:h-10 rounded-xl md:rounded-lg border flex items-center justify-center transition-all"
                        style={{
                          backgroundColor: filled
                            ? 'color-mix(in srgb, var(--brand-primary) 10%, var(--bg-canvas))'
                            : 'var(--bg-canvas)',
                          borderColor:
                            filled || active ? 'var(--brand-primary)' : 'var(--border-subtle)',
                        }}
                      >
                        {filled && (
                          <span
                            className="h-2.5 w-2.5 md:h-2 md:w-2 rounded-full"
                            style={{ backgroundColor: 'var(--brand-primary)' }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Large Thumb-Friendly 3x4 Keypad on Mobile, Compact on Desktop */}
                <div className="grid grid-cols-3 gap-3 md:gap-2 select-none">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      disabled={loading}
                      onClick={() => appendDigit(digit)}
                      className="h-16 md:h-11 rounded-2xl md:rounded-xl border text-2xl md:text-sm font-semibold font-mono-tech touch-manipulation cursor-pointer transition-all active:scale-95 hover:opacity-90 disabled:opacity-40"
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
                    disabled={loading || dniPin.length === 0}
                    onClick={clearPin}
                    className="h-16 md:h-11 rounded-2xl md:rounded-xl border text-sm md:text-xs font-medium touch-manipulation cursor-pointer transition-opacity hover:opacity-80 disabled:opacity-35"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    Limpiar
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => appendDigit('0')}
                    className="h-16 md:h-11 rounded-2xl md:rounded-xl border text-2xl md:text-sm font-semibold font-mono-tech touch-manipulation cursor-pointer transition-all active:scale-95 hover:opacity-90 disabled:opacity-40"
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
                    disabled={loading || dniPin.length === 0}
                    onClick={removeLastDigit}
                    className="h-16 md:h-11 rounded-2xl md:rounded-xl border flex items-center justify-center touch-manipulation cursor-pointer transition-opacity hover:opacity-80 disabled:opacity-35"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                    aria-label="Borrar último dígito"
                  >
                    <Delete className="h-6 w-6 md:h-4 md:w-4" />
                  </button>
                </div>

                <p
                  className="hidden md:block text-[11px] text-center"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {loading ? 'Verificando DNI...' : 'Soporta teclado numérico físico (0–9)'}
                </p>
              </div>
            )}

            {authTab === 'password' && (
              <form
                onSubmit={handlePasswordLogin}
                className="w-full max-w-[340px] mx-auto space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-base font-semibold tracking-tight">Acceso con credenciales</h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Ingresa tu correo corporativo y contraseña de operador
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

            {authTab === 'forgot' && (
              <form onSubmit={handleForgot} className="w-full max-w-[340px] mx-auto space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold tracking-tight">Recuperar contraseña</h2>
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
    </div>
  );
}
