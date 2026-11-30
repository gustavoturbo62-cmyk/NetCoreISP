import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, Zap } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface ApiConnectionItem {
  id: string;
  slug: string;
  name: string;
  type: string;
  baseUrl: string;
  authType: string;
  hasApiKey: boolean;
  isEnabled: boolean;
  lastTestStatus: string | null;
}

export function ApiConnectionsTab() {
  const toast = useToast();
  const confirm = useConfirm();

  const [connections, setConnections] = useState<ApiConnectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState('EMAIL_API');
  const [baseUrl, setBaseUrl] = useState('');
  const [authType, setAuthType] = useState('bearer');
  const [apiKey, setApiKey] = useState('');

  const loadConnections = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ connections: ApiConnectionItem[] }>(
        '/admin/api/v1/settings/api-connections',
      );
      setConnections(data.connections);
    } catch (err) {
      toast.error('Error cargando conexiones', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/api/v1/settings/api-connections', {
        method: 'POST',
        body: JSON.stringify({ name, slug, type, baseUrl, authType, apiKey }),
      });
      toast.success('Conexión creada', 'La clave se cifró con AES-256-GCM en PostgreSQL.');
      setName('');
      setSlug('');
      setBaseUrl('');
      setApiKey('');
      setShowForm(false);
      await loadConnections();
    } catch (err) {
      toast.error('Error creando conexión', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleTest = async (conn: ApiConnectionItem) => {
    setTestingId(conn.id);
    try {
      const res = await apiRequest<{ status: string; message: string }>(
        `/admin/api/v1/settings/api-connections/${conn.id}/test`,
        { method: 'POST' },
      );
      if (res.status === 'ok') {
        toast.success('Conexión exitosa', res.message);
      } else {
        toast.warning('Prueba con error', res.message);
      }
      await loadConnections();
    } catch (err) {
      toast.error('Fallo al probar', err instanceof Error ? err.message : 'Error');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (conn: ApiConnectionItem) => {
    const ok = await confirm({
      title: `¿Eliminar ${conn.name}?`,
      description: 'Las integraciones que dependan de esta conexión dejarán de funcionar.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/admin/api/v1/settings/api-connections/${conn.id}`, { method: 'DELETE' });
      toast.info('Conexión eliminada');
      await loadConnections();
    } catch (err) {
      toast.error('Error eliminando', err instanceof Error ? err.message : 'Error');
    }
  };

  const columns: DataTableColumn<ApiConnectionItem>[] = [
    {
      key: 'name',
      header: 'Integración',
      mobilePrimary: true,
      sortable: true,
      render: (c) => (
        <div>
          <div className="font-medium">{c.name}</div>
          <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
            {c.slug} · {c.type}
          </div>
        </div>
      ),
    },
    {
      key: 'baseUrl',
      header: 'Endpoint Base',
      render: (c) => (
        <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {c.baseUrl || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (c) => (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium"
          style={{
            backgroundColor:
              c.lastTestStatus === 'ok'
                ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                : 'var(--bg-canvas)',
            color: c.lastTestStatus === 'ok' ? 'var(--brand-accent)' : 'var(--text-muted)',
          }}
        >
          {c.lastTestStatus === 'ok'
            ? 'Verificada'
            : c.lastTestStatus === 'error'
              ? 'Error'
              : c.hasApiKey
                ? 'Cifrada'
                : 'Sin clave'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (c) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            disabled={testingId === c.id}
            onClick={() => void handleTest(c)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <Zap className="h-3 w-3" style={{ color: 'var(--brand-primary)' }} />
            {testingId === c.id ? 'Probando...' : 'Probar'}
          </button>
          <button
            type="button"
            onClick={() => void handleDelete(c)}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
            aria-label="Eliminar conexión"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <OffCanvas
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Nueva Conexión API"
        description="Las claves y tokens se cifran automáticamente con AES-256-GCM en PostgreSQL."
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="new-api-connection-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              Guardar conexión
            </button>
          </>
        }
      >
        <form id="new-api-connection-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nombre de la integración</label>
            <input
              required
              placeholder="Ej. Resend Email"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slug) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, ''),
                  );
                }
              }}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Slug</label>
              <input
                required
                placeholder="resend-email"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <option value="EMAIL_API">Correo (Resend / SendGrid)</option>
                <option value="PAYMENT">Pasarela de Pagos</option>
                <option value="MESSAGING">WhatsApp / SMS</option>
                <option value="WEBHOOK">Webhook / n8n</option>
                <option value="STORAGE">Almacenamiento S3</option>
                <option value="CUSTOM">Personalizada</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">URL Base</label>
            <input
              placeholder="https://api.resend.com"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tipo de autenticación</label>
            <select
              value={authType}
              onChange={(e) => setAuthType(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <option value="bearer">Bearer Token</option>
              <option value="api_key">Header X-API-Key</option>
              <option value="none">Sin autenticación</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">API Key / Token secreto</label>
            <input
              type="password"
              placeholder="••••••••"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
        </form>
      </OffCanvas>

      <GlobalDataTable
        columns={columns}
        data={connections}
        loading={loading}
        emptyTitle="Sin conexiones API"
        emptyDescription="Configura correo (Resend), pagos o WhatsApp para automatizar avisos ISP."
        toolbarExtra={
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva Conexión
          </button>
        }
      />
    </div>
  );
}
