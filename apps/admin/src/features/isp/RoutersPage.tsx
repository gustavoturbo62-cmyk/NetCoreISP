import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, Zap } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface RouterItem {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: string;
  zone: string | null;
  lastStatus: string | null;
  _count: { services: number };
}

export function RoutersPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [routers, setRouters] = useState<RouterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('8728');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [zone, setZone] = useState('');

  const loadRouters = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ routers: RouterItem[] }>('/admin/api/v1/isp/routers');
      setRouters(data.routers);
    } catch (err) {
      toast.error('Error cargando routers', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadRouters();
  }, [loadRouters]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/api/v1/isp/routers', {
        method: 'POST',
        body: JSON.stringify({
          name,
          host,
          port: Number(port),
          username,
          password,
          zone: zone || undefined,
        }),
      });
      toast.success('Router agregado', 'Credenciales cifradas con AES-256-GCM.');
      setName('');
      setHost('');
      setPassword('');
      setZone('');
      setShowForm(false);
      await loadRouters();
    } catch (err) {
      toast.error('Error agregando router', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleTest = async (r: RouterItem) => {
    setTestingId(r.id);
    try {
      const res = await apiRequest<{ status: string; message: string }>(
        `/admin/api/v1/isp/routers/${r.id}/test`,
        { method: 'POST' },
      );
      if (res.status === 'online') toast.success('Router Online', res.message);
      else toast.warning('Router inaccesible', res.message);
      await loadRouters();
    } catch (err) {
      toast.error('Error probando router', err instanceof Error ? err.message : 'Error');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (r: RouterItem) => {
    const ok = await confirm({
      title: `¿Eliminar router ${r.name}?`,
      description: 'Los clientes asignados quedarán sin nodo hasta reasignarlos.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;
    await apiRequest(`/admin/api/v1/isp/routers/${r.id}`, { method: 'DELETE' });
    toast.info('Router eliminado');
    await loadRouters();
  };

  const columns: DataTableColumn<RouterItem>[] = [
    {
      key: 'name',
      header: 'Nodo / Router',
      mobilePrimary: true,
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-medium">{r.name}</div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {r.zone || 'Sin zona'} · {r.protocol}
          </div>
        </div>
      ),
    },
    {
      key: 'host',
      header: 'Dirección / Puerto',
      render: (r) => (
        <span className="font-mono-tech">
          {r.host}:{r.port}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (r) => (
        <span
          className="px-2 py-0.5 rounded-full text-[11px] font-medium"
          style={{
            backgroundColor:
              r.lastStatus === 'online'
                ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                : r.lastStatus === 'offline'
                  ? 'color-mix(in srgb, var(--brand-danger) 15%, transparent)'
                  : 'var(--bg-canvas)',
            color:
              r.lastStatus === 'online'
                ? 'var(--brand-accent)'
                : r.lastStatus === 'offline'
                  ? 'var(--brand-danger)'
                  : 'var(--text-muted)',
          }}
        >
          {r.lastStatus === 'online'
            ? 'Online'
            : r.lastStatus === 'offline'
              ? 'Offline'
              : 'Sin probar'}
        </span>
      ),
    },
    {
      key: 'services',
      header: 'Servicios',
      render: (r) => <span className="font-mono-tech">{r._count.services}</span>,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            disabled={testingId === r.id}
            onClick={() => void handleTest(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <Zap className="h-3 w-3" style={{ color: 'var(--brand-primary)' }} />
            {testingId === r.id ? 'Probando...' : 'Probar'}
          </button>
          <button
            type="button"
            onClick={() => void handleDelete(r)}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Routers MikroTik y Nodos</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Administra equipos RouterOS, credenciales cifradas y conectividad TCP.
        </p>
      </div>

      <OffCanvas
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Nuevo Router MikroTik / Nodo"
        description="Las credenciales de acceso API se cifran automáticamente con AES-256-GCM."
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
              form="new-router-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              Guardar router
            </button>
          </>
        }
      >
        <form id="new-router-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nombre del nodo</label>
            <input
              required
              placeholder="Ej. RB5009 Nodo Norte"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium mb-1">IP / Host</label>
              <input
                required
                placeholder="192.168.88.1"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Puerto</label>
              <input
                required
                type="number"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Usuario API</label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contraseña API</label>
              <input
                required
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Zona / Torre (opcional)</label>
            <input
              placeholder="Ej. Sector Centro"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
        </form>
      </OffCanvas>

      <GlobalDataTable
        columns={columns}
        data={routers}
        loading={loading}
        exportFilename="routers-isp"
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
            Nuevo Router
          </button>
        }
      />
    </div>
  );
}
