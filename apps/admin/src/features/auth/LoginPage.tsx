import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, Moon, Router, Sun } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { useSystemConfig } from '../../providers/SystemConfigProvider';
import { useToast } from '../../providers/GlobalToastProvider';

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { company, isDark, toggleTheme } = useSystemConfig();
  const toast = useToast();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoUrl = isDark ? company.logoDarkUrl || company.logoLightUrl : company.logoLightUrl;

  const handleLogin = async (e: FormEvent) => {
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
      setMode('login');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {isDark ? 'Claro' : 'Oscuro'}
        </button>
      </div>

      <div className="mx-auto w-full max-w-sm">
        <div
          className="rounded-2xl border p-6 sm:p-7 shadow-sm space-y-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="space-y-2 text-center">
            {logoUrl ? (
              <img src={logoUrl} alt={company.tradeName} className="h-9 mx-auto object-contain" />
            ) : (
              <div
                className="mx-auto h-10 w-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                <Router className="h-5 w-5" />
              </div>
            )}
            <h1 className="text-lg font-semibold tracking-tight">{company.tradeName}</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {mode === 'login'
                ? 'Ingresa al panel operativo de tu plataforma ISP'
                : 'Recupera el acceso a tu cuenta administrativa'}
            </p>
          </div>

          {errorMsg && (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--brand-danger)',
                backgroundColor: 'color-mix(in srgb, var(--brand-danger) 10%, transparent)',
                color: 'var(--brand-danger)',
              }}
            >
              {errorMsg}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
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
                    className="w-full rounded-lg border pl-9 pr-3 py-2 text-sm outline-none"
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
                      setMode('forgot');
                    }}
                    className="text-xs cursor-pointer hover:underline"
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
                    className="w-full rounded-lg border pl-9 pr-10 py-2 text-sm outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                {loading ? 'Validando acceso...' : 'Iniciar sesión'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Correo electrónico</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operador@tu-isp.com"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                {loading ? 'Enviando...' : 'Enviar instrucciones'}
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-xs cursor-pointer py-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Volver al inicio de sesión
              </button>
            </form>
          )}
        </div>
      </div>

      <footer className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {company.legalName} · Plataforma Multi-Tenant ISP
      </footer>
    </div>
  );
}
