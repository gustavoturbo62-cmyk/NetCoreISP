import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  RefreshCw,
  Router,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { useSystemConfig } from '../../providers/SystemConfigProvider';
import { useToast } from '../../providers/GlobalToastProvider';

export function SetupWizardPage() {
  const navigate = useNavigate();
  const { dbConnected, refreshSetupStatus } = useAuth();
  const { refreshConfig } = useSystemConfig();
  const toast = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [checkingDb, setCheckingDb] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [dni, setDni] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('NetCore ISP');
  const [tenantSlug, setTenantSlug] = useState('principal');
  const [defaultThemeMode, setDefaultThemeMode] = useState<'LIGHT' | 'DARK' | 'SYSTEM'>('SYSTEM');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRecheckDb = async () => {
    setCheckingDb(true);
    await refreshSetupStatus();
    setCheckingDb(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiRequest('/admin/api/v1/public/setup/complete', {
        method: 'POST',
        skipAuthRetry: true,
        body: JSON.stringify({
          fullName,
          email,
          dni: dni || undefined,
          password,
          companyName,
          tenantSlug,
          defaultThemeMode,
        }),
      });
      await Promise.all([refreshSetupStatus(), refreshConfig()]);
      toast.success('Instalación completada', 'Tu cuenta Superadmin y empresa ISP están listas.');
      navigate('/login', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error completando la instalación');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div
        className="w-full max-w-lg rounded-2xl border p-6 sm:p-8 shadow-sm space-y-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="h-8 w-8 rounded-lg flex items-center justify-center"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              <Router className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold">Asistente de Instalación</h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Paso {step} de 3 · Configuración inicial única
              </p>
            </div>
          </div>
          <span
            className="text-xs font-mono-tech px-2 py-0.5 rounded-md border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            /admin/setup
          </span>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { num: 1, label: 'Base de Datos', icon: Database },
            { num: 2, label: 'Superadmin', icon: UserPlus },
            { num: 3, label: 'Empresa ISP', icon: Building2 },
          ].map((item) => (
            <div
              key={item.num}
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium"
              style={{
                borderColor: step >= item.num ? 'var(--brand-primary)' : 'var(--border-subtle)',
                backgroundColor:
                  step === item.num
                    ? 'color-mix(in srgb, var(--brand-primary) 10%, transparent)'
                    : 'var(--bg-canvas)',
                color: step >= item.num ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <item.icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>

        {errorMsg && (
          <div
            className="rounded-lg border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: 'var(--brand-danger)',
              backgroundColor: 'color-mix(in srgb, var(--brand-danger) 10%, transparent)',
              color: 'var(--brand-danger)',
            }}
          >
            {errorMsg}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div
              className="rounded-xl border p-4 flex items-start justify-between gap-3"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <div className="flex items-start gap-3">
                {dbConnected ? (
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 mt-0.5"
                    style={{ color: 'var(--brand-accent)' }}
                  />
                ) : (
                  <XCircle
                    className="h-5 w-5 shrink-0 mt-0.5"
                    style={{ color: 'var(--brand-danger)' }}
                  />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {dbConnected ? 'PostgreSQL conectado correctamente' : 'PostgreSQL sin conexión'}
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {dbConnected
                      ? 'La base de datos está lista y no existen usuarios registrados. Puedes continuar.'
                      : 'Verifica DATABASE_URL en tu .env y ejecuta las migraciones antes de continuar.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRecheckDb}
                disabled={checkingDb}
                className="p-2 rounded-lg border cursor-pointer shrink-0"
                style={{ borderColor: 'var(--border-subtle)' }}
                title="Volver a comprobar"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingDb ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!dbConnected}
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                Siguiente
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nombre completo</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. César Rodríguez"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Correo electrónico</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@tu-isp.com"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  DNI (8 dígitos — acceso rápido por PIN)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={dni}
                  onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="Ej. 72345678"
                  className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tech outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Contraseña (mínimo 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Atrás
              </button>
              <button
                type="button"
                disabled={!fullName.trim() || !email.trim() || password.length < 8}
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                Siguiente
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nombre de tu empresa ISP</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Identificador del Tenant principal (slug)
                </label>
                <input
                  type="text"
                  required
                  value={tenantSlug}
                  onChange={(e) =>
                    setTenantSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                  }
                  className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tech outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Tema inicial</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['SYSTEM', 'LIGHT', 'DARK'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDefaultThemeMode(m)}
                      className="py-2 text-xs font-medium rounded-lg border cursor-pointer"
                      style={{
                        borderColor:
                          defaultThemeMode === m ? 'var(--brand-primary)' : 'var(--border-subtle)',
                        backgroundColor:
                          defaultThemeMode === m
                            ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                            : 'var(--bg-canvas)',
                      }}
                    >
                      {m === 'SYSTEM' ? 'Sistema' : m === 'LIGHT' ? 'Claro' : 'Oscuro'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Atrás
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {submitting ? 'Instalando...' : 'Finalizar e Instalar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
