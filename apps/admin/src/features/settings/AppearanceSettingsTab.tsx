import { useState } from 'react';
import { RotateCcw, Save, Sparkles } from 'lucide-react';
import {
  computeWcagForeground,
  DEFAULT_SYSTEM_APPEARANCE,
  getContrastRatio,
  type SystemAppearanceConfig,
} from '@netcore/shared';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import { useSystemConfig } from '../../providers/SystemConfigProvider';

const PRESETS: { id: string; label: string; patch: Partial<SystemAppearanceConfig> }[] = [
  {
    id: 'minimal',
    label: 'Minimalista Linear',
    patch: {
      presetName: 'minimal',
      lightPrimaryColor: '#2563EB',
      lightBackgroundColor: '#F8FAFC',
      lightSurfaceColor: '#FFFFFF',
      darkPrimaryColor: '#6366F1',
      darkBackgroundColor: '#09090B',
      darkSurfaceColor: '#111215',
    },
  },
  {
    id: 'corporate',
    label: 'Corporativo ISP',
    patch: {
      presetName: 'corporate',
      lightPrimaryColor: '#0284C7',
      lightBackgroundColor: '#F1F5F9',
      lightSurfaceColor: '#FFFFFF',
      darkPrimaryColor: '#38BDF8',
      darkBackgroundColor: '#0B1120',
      darkSurfaceColor: '#131C31',
    },
  },
  {
    id: 'high-contrast',
    label: 'Alto Contraste',
    patch: {
      presetName: 'high-contrast',
      lightPrimaryColor: '#111827',
      lightBackgroundColor: '#FFFFFF',
      lightSurfaceColor: '#F9FAFB',
      darkPrimaryColor: '#FACC15',
      darkBackgroundColor: '#000000',
      darkSurfaceColor: '#121212',
    },
  },
];

const TOAST_STYLES: SystemAppearanceConfig['toastStyle'][] = [
  'MINIMAL',
  'FILLED',
  'GLASS',
  'BORDERED',
  'PILL_FLOATING',
  'ACCENT_BAR',
];

const MODAL_STYLES: SystemAppearanceConfig['modalStyle'][] = [
  'CLEAN',
  'CENTERED_ICON',
  'DESTRUCTIVE_BANNER',
  'GLASS',
  'MINIMAL_BORDER',
  'SPLIT_ACTION',
];

const TABLE_STYLES: SystemAppearanceConfig['tableStyle'][] = [
  'MINIMAL_CLEAN',
  'STRIPED_SOFT',
  'BORDERED_GRID',
  'CARD_ROWS',
  'COMPACT_DENSE',
  'ELEVATED_MODERN',
];

interface PreviewRow {
  id: string;
  customer: string;
  plan: string;
  ip: string;
  status: string;
}

const PREVIEW_ROWS: PreviewRow[] = [
  { id: '1', customer: 'Carlos Mendoza', plan: 'Fibra 200 Mbps', ip: '10.20.4.12', status: 'Activo' },
  { id: '2', customer: 'Ana Lucía Torres', plan: 'Fibra 100 Mbps', ip: '10.20.4.18', status: 'Activo' },
  { id: '3', customer: 'Comercial Norte SAS', plan: 'Dedicado 500 Mbps', ip: '10.20.8.2', status: 'Mora' },
];

const PREVIEW_COLUMNS: DataTableColumn<PreviewRow>[] = [
  { key: 'customer', header: 'Abonado', mobilePrimary: true, render: (r) => r.customer },
  { key: 'plan', header: 'Plan', render: (r) => r.plan },
  {
    key: 'ip',
    header: 'IP Asignada',
    render: (r) => <span className="font-mono-tech">{r.ip}</span>,
  },
  {
    key: 'status',
    header: 'Estado',
    render: (r) => (
      <span
        className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium"
        style={{
          backgroundColor:
            r.status === 'Activo'
              ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
              : 'color-mix(in srgb, var(--brand-danger) 15%, transparent)',
          color: r.status === 'Activo' ? 'var(--brand-accent)' : 'var(--brand-danger)',
        }}
      >
        {r.status}
      </span>
    ),
  },
];

export function AppearanceSettingsTab() {
  const { appearance, applyAppearancePreview, refreshConfig } = useSystemConfig();
  const toast = useToast();
  const confirm = useConfirm();

  const [draft, setDraft] = useState<SystemAppearanceConfig>(appearance);
  const [saving, setSaving] = useState(false);

  const updateDraft = (patch: Partial<SystemAppearanceConfig>) => {
    const next: SystemAppearanceConfig = { ...draft, ...patch };
    next.lightPrimaryForeground = computeWcagForeground(next.lightPrimaryColor);
    next.darkPrimaryForeground = computeWcagForeground(next.darkPrimaryColor);
    setDraft(next);
    applyAppearancePreview(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('/admin/api/v1/settings/appearance', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      await refreshConfig();
      toast.success('Apariencia guardada', 'El tema global y estilos de UI se actualizaron.');
    } catch (err) {
      toast.error('Error guardando apariencia', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: '¿Restaurar valores por defecto?',
      description: 'Se restablecerán los colores, fondos, tipografía y estilos a DESIGN.md.',
      confirmLabel: 'Restaurar',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest('/admin/api/v1/settings/appearance/reset', { method: 'POST' });
      setDraft(DEFAULT_SYSTEM_APPEARANCE);
      applyAppearancePreview(DEFAULT_SYSTEM_APPEARANCE);
      toast.info('Valores restaurados', 'Se aplicó la configuración visual de fábrica.');
    } catch (err) {
      toast.error('Error al restaurar', err instanceof Error ? err.message : 'Error');
    }
  };

  const lightContrast = getContrastRatio(draft.lightPrimaryColor, draft.lightPrimaryForeground).toFixed(1);
  const darkContrast = getContrastRatio(draft.darkPrimaryColor, draft.darkPrimaryForeground).toFixed(1);

  return (
    <div className="space-y-6">
      {/* Presets & Save bar */}
      <div
        className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Presets rápidos:
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => updateDraft(p.patch)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
              style={{
                borderColor:
                  draft.presetName === p.id ? 'var(--brand-primary)' : 'var(--border-subtle)',
                backgroundColor:
                  draft.presetName === p.id
                    ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                    : 'var(--bg-canvas)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </div>

      {/* Independent Light & Dark Colors + Backgrounds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Paleta y Fondos — Modo Claro</h3>
            <span className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
              WCAG {lightContrast}:1
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['lightPrimaryColor', 'Primario'],
                ['lightSecondaryColor', 'Secundario'],
                ['lightAccentColor', 'Acento / Online'],
                ['lightDangerColor', 'Peligro / Corte'],
                ['lightBackgroundColor', 'Fondo Canvas'],
                ['lightSurfaceColor', 'Fondo Tarjetas'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1 block">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </span>
                <div
                  className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  <input
                    type="color"
                    value={draft[key]}
                    onChange={(e) => updateDraft({ [key]: e.target.value, presetName: 'custom' })}
                    className="h-5 w-6 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono-tech">{draft[key]}</span>
                </div>
              </label>
            ))}
          </div>
        </section>

        <section
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Paleta y Fondos — Modo Oscuro</h3>
            <span className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
              WCAG {darkContrast}:1
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['darkPrimaryColor', 'Primario'],
                ['darkSecondaryColor', 'Secundario'],
                ['darkAccentColor', 'Acento / Online'],
                ['darkDangerColor', 'Peligro / Corte'],
                ['darkBackgroundColor', 'Fondo Canvas'],
                ['darkSurfaceColor', 'Fondo Tarjetas'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1 block">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </span>
                <div
                  className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  <input
                    type="color"
                    value={draft[key]}
                    onChange={(e) => updateDraft({ [key]: e.target.value, presetName: 'custom' })}
                    className="h-5 w-6 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono-tech">{draft[key]}</span>
                </div>
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Typography & Theme Defaults */}
      <section
        className="rounded-xl border p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <label className="block text-xs font-medium mb-1">Tipografía global</label>
          <select
            value={draft.fontFamily}
            onChange={(e) => updateDraft({ fontFamily: e.target.value })}
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <option value="Inter">Inter (Recomendada)</option>
            <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
            <option value="DM Sans">DM Sans</option>
            <option value="system-ui">System UI</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Escala de texto</label>
          <select
            value={draft.fontScale}
            onChange={(e) =>
              updateDraft({ fontScale: e.target.value as SystemAppearanceConfig['fontScale'] })
            }
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <option value="compact">Compacta (13px)</option>
            <option value="normal">Normal (14px)</option>
            <option value="comfortable">Cómoda (15px)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Modo por defecto</label>
          <select
            value={draft.defaultThemeMode}
            onChange={(e) =>
              updateDraft({
                defaultThemeMode: e.target.value as SystemAppearanceConfig['defaultThemeMode'],
              })
            }
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <option value="SYSTEM">Automático (Sistema)</option>
            <option value="LIGHT">Claro</option>
            <option value="DARK">Oscuro</option>
          </select>
        </div>
      </section>

      {/* 6 Toast Styles & 6 Modal Styles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">6 Estilos de Toasts Modernos</h3>
            <button
              type="button"
              onClick={() =>
                toast.notify({
                  title: `Toast estilo ${draft.toastStyle}`,
                  description: 'Así se verán las alertas globales en el panel ISP.',
                  variant: 'success',
                  styleOverride: draft.toastStyle,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <Sparkles className="h-3 w-3" style={{ color: 'var(--brand-primary)' }} />
              Probar Toast
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TOAST_STYLES.map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => updateDraft({ toastStyle: style })}
                className="px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                style={{
                  borderColor:
                    draft.toastStyle === style ? 'var(--brand-primary)' : 'var(--border-subtle)',
                  backgroundColor:
                    draft.toastStyle === style
                      ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                      : 'var(--bg-canvas)',
                }}
              >
                {style.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                Posición
              </label>
              <select
                value={draft.toastPosition}
                onChange={(e) =>
                  updateDraft({
                    toastPosition: e.target.value as SystemAppearanceConfig['toastPosition'],
                  })
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              >
                <option value="TOP_RIGHT">Arriba derecha</option>
                <option value="TOP_CENTER">Arriba centro</option>
                <option value="BOTTOM_RIGHT">Abajo derecha</option>
                <option value="BOTTOM_CENTER">Abajo centro</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                Duración (ms)
              </label>
              <input
                type="number"
                min={1500}
                max={15000}
                step={500}
                value={draft.toastDurationMs}
                onChange={(e) => updateDraft({ toastDurationMs: Number(e.target.value) || 4000 })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-tech outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              />
            </div>
          </div>
        </section>

        <section
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">6 Estilos de Modales de Confirmación</h3>
            <button
              type="button"
              onClick={() =>
                void confirm({
                  title: `Modal estilo ${draft.modalStyle}`,
                  description:
                    'Vista previa del diálogo de confirmación que se usará en cortes de servicio y acciones críticas.',
                  confirmLabel: 'Aceptar',
                  cancelLabel: 'Cerrar',
                  destructive: draft.modalStyle === 'DESTRUCTIVE_BANNER',
                  styleOverride: draft.modalStyle,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <Sparkles className="h-3 w-3" style={{ color: 'var(--brand-primary)' }} />
              Probar Modal
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {MODAL_STYLES.map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => updateDraft({ modalStyle: style })}
                className="px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                style={{
                  borderColor:
                    draft.modalStyle === style ? 'var(--brand-primary)' : 'var(--border-subtle)',
                  backgroundColor:
                    draft.modalStyle === style
                      ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                      : 'var(--bg-canvas)',
                }}
              >
                {style.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                Backdrop
              </label>
              <select
                value={draft.modalBackdrop}
                onChange={(e) =>
                  updateDraft({ modalBackdrop: e.target.value as 'blur' | 'dim' })
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              >
                <option value="blur">Desenfoque (Blur)</option>
                <option value="dim">Oscurecido simple</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                Layout Tabla Móvil
              </label>
              <select
                value={draft.tableMobileLayout}
                onChange={(e) =>
                  updateDraft({
                    tableMobileLayout: e.target.value as 'stacked-cards' | 'collapsible-rows',
                  })
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              >
                <option value="stacked-cards">Tarjetas apiladas</option>
                <option value="collapsible-rows">Filas colapsables</option>
              </select>
            </div>
          </div>
        </section>
      </div>

      {/* 6 Global Table Styles + Live Preview */}
      <section
        className="rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <h3 className="text-sm font-semibold">
            6 Estilos de Tabla Global (100% Responsive sin Scroll Horizontal)
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Selecciona un estilo y observa la vista previa en vivo de <code>&lt;GlobalDataTable /&gt;</code>.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {TABLE_STYLES.map((style) => (
            <button
              key={style}
              type="button"
              onClick={() => updateDraft({ tableStyle: style })}
              className="px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer"
              style={{
                borderColor:
                  draft.tableStyle === style ? 'var(--brand-primary)' : 'var(--border-subtle)',
                backgroundColor:
                  draft.tableStyle === style
                    ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                    : 'var(--bg-canvas)',
              }}
            >
              {style.replace('_', ' ')}
            </button>
          ))}
        </div>

        <GlobalDataTable
          columns={PREVIEW_COLUMNS}
          data={PREVIEW_ROWS}
          searchable={false}
          styleOverride={draft.tableStyle}
          mobileLayoutOverride={draft.tableMobileLayout}
        />
      </section>
    </div>
  );
}
