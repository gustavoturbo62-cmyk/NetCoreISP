import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../providers/GlobalToastProvider';
import { useSystemConfig, type CompanyInfo } from '../../providers/SystemConfigProvider';

export function CompanySettingsTab() {
  const { refreshConfig } = useSystemConfig();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CompanyInfo>({
    legalName: '',
    tradeName: '',
    taxId: '',
    logoLightUrl: '',
    logoDarkUrl: '',
    faviconUrl: '',
    supportEmail: '',
    phone: '',
    website: '',
    address: '',
    country: 'CO',
    timezone: 'America/Bogota',
    currency: 'USD',
    locale: 'es',
  });

  useEffect(() => {
    apiRequest<{ company: CompanyInfo | null }>('/admin/api/v1/settings/company')
      .then((res) => {
        if (res.company) {
          setForm({
            legalName: res.company.legalName ?? '',
            tradeName: res.company.tradeName ?? '',
            taxId: res.company.taxId ?? '',
            logoLightUrl: res.company.logoLightUrl ?? '',
            logoDarkUrl: res.company.logoDarkUrl ?? '',
            faviconUrl: res.company.faviconUrl ?? '',
            supportEmail: res.company.supportEmail ?? '',
            phone: res.company.phone ?? '',
            website: res.company.website ?? '',
            address: res.company.address ?? '',
            country: res.company.country ?? 'CO',
            timezone: res.company.timezone ?? 'America/Bogota',
            currency: res.company.currency ?? 'USD',
            locale: res.company.locale ?? 'es',
          });
        }
      })
      .catch((err) => toast.error('Error cargando empresa', err.message))
      .finally(() => setLoading(false));
  }, [toast]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/api/v1/settings/company', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      await refreshConfig();
      toast.success('Empresa actualizada', 'Los datos corporativos se guardaron correctamente.');
    } catch (err) {
      toast.error('Error guardando', err instanceof Error ? err.message : 'Error inesperado');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div
        className="rounded-xl border p-6 space-y-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-10 rounded-lg animate-pulse"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          />
        ))}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      <div>
        <h2 className="text-sm font-semibold">Datos de la Empresa ISP</h2>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Esta información se muestra en el login, facturas de abonados y portal del cliente.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { key: 'tradeName', label: 'Nombre comercial', required: true },
          { key: 'legalName', label: 'Razón social', required: true },
          { key: 'taxId', label: 'NIT / RUC / RFC' },
          { key: 'supportEmail', label: 'Correo de soporte', type: 'email' },
          { key: 'phone', label: 'Teléfono / WhatsApp' },
          { key: 'website', label: 'Sitio web' },
          { key: 'logoLightUrl', label: 'URL Logo (Modo Claro)' },
          { key: 'logoDarkUrl', label: 'URL Logo (Modo Oscuro)' },
          { key: 'faviconUrl', label: 'URL Favicon' },
          { key: 'address', label: 'Dirección física' },
        ].map((field) => (
          <div key={field.key}>
            <label className="block text-xs font-medium mb-1">{field.label}</label>
            <input
              type={field.type ?? 'text'}
              required={field.required}
              value={String(form[field.key as keyof CompanyInfo] ?? '')}
              onChange={(e) => setForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
              }}
            />
          </div>
        ))}

        <div>
          <label className="block text-xs font-medium mb-1">Moneda</label>
          <select
            value={form.currency}
            onChange={(e) => setForm((prev) => ({ ...prev, currency: e.target.value }))}
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <option value="USD">USD — Dólar estadounidense</option>
            <option value="COP">COP — Peso colombiano</option>
            <option value="MXN">MXN — Peso mexicano</option>
            <option value="PEN">PEN — Sol peruano</option>
            <option value="EUR">EUR — Euro</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Zona horaria</label>
          <input
            type="text"
            value={form.timezone ?? 'America/Bogota'}
            onChange={(e) => setForm((prev) => ({ ...prev, timezone: e.target.value }))}
            className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          />
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--brand-primary-foreground)',
          }}
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Guardando...' : 'Guardar empresa'}
        </button>
      </div>
    </form>
  );
}
