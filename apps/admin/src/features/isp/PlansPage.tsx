import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface PlanItem {
  id: string;
  code: string;
  name: string;
  downloadMbps: number;
  uploadMbps: number;
  priceCents: number;
  currency: string;
  mikrotikProfile: string | null;
  isPublic: boolean;
  _count: { services: number };
}

export function PlansPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [downloadMbps, setDownloadMbps] = useState('100');
  const [uploadMbps, setUploadMbps] = useState('100');
  const [priceUsd, setPriceUsd] = useState('25');
  const [mikrotikProfile, setMikrotikProfile] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ plans: PlanItem[] }>('/admin/api/v1/isp/plans');
      setPlans(data.plans);
    } catch (err) {
      toast.error('Error cargando planes', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const openCreate = () => {
    setEditingId(null);
    setCode('');
    setName('');
    setDownloadMbps('100');
    setUploadMbps('100');
    setPriceUsd('25');
    setMikrotikProfile('');
    setIsPublic(true);
    setShowForm(true);
  };

  const openEdit = (p: PlanItem) => {
    setEditingId(p.id);
    setCode(p.code);
    setName(p.name);
    setDownloadMbps(String(p.downloadMbps));
    setUploadMbps(String(p.uploadMbps));
    setPriceUsd((p.priceCents / 100).toFixed(2));
    setMikrotikProfile(p.mikrotikProfile ?? '');
    setIsPublic(p.isPublic);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      code,
      name,
      downloadMbps: Number(downloadMbps),
      uploadMbps: Number(uploadMbps),
      priceCents: Math.round(Number(priceUsd) * 100),
      mikrotikProfile: mikrotikProfile || null,
      isPublic,
    };

    try {
      if (editingId) {
        await apiRequest(`/admin/api/v1/isp/plans/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Plan actualizado', `${name} se actualizó correctamente.`);
      } else {
        await apiRequest('/admin/api/v1/isp/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Plan creado', `${name} disponible para clientes y portal.`);
      }
      setShowForm(false);
      setEditingId(null);
      await loadPlans();
    } catch (err) {
      toast.error('Error guardando plan', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = async (p: PlanItem) => {
    const ok = await confirm({
      title: `¿Eliminar plan ${p.name}?`,
      description: 'Solo elimina planes sin contratos activos.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;
    await apiRequest(`/admin/api/v1/isp/plans/${p.id}`, { method: 'DELETE' });
    toast.info('Plan eliminado');
    await loadPlans();
  };

  const columns: DataTableColumn<PlanItem>[] = [
    {
      key: 'name',
      header: 'Plan de Internet',
      mobilePrimary: true,
      sortable: true,
      render: (p) => (
        <div>
          <div className="font-medium">{p.name}</div>
          <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
            {p.code} {p.mikrotikProfile ? `· Perfil: ${p.mikrotikProfile}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'speed',
      header: 'Velocidad',
      render: (p) => (
        <span className="font-mono-tech">
          ↓ {p.downloadMbps} / ↑ {p.uploadMbps} Mbps
        </span>
      ),
    },
    {
      key: 'priceCents',
      header: 'Tarifa Mensual',
      render: (p) => (
        <span className="font-mono-tech font-medium">
          {(p.priceCents / 100).toFixed(2)} {p.currency}
        </span>
      ),
    },
    {
      key: 'services',
      header: 'Abonados',
      render: (p) => <span className="font-mono-tech">{p._count.services}</span>,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (p) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(p)}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            title="Editar plan"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDelete(p)}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
            title="Eliminar plan"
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
        <h1 className="text-xl font-semibold tracking-tight">Planes de Internet</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Catálogo de velocidades, precios mensuales y perfiles MikroTik PPPoE/Queue.
        </p>
      </div>

      <OffCanvas
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? 'Editar Plan de Internet' : 'Nuevo Plan de Internet'}
        description="Define velocidades, tarifa mensual y perfil MikroTik."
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
              form="plan-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              {editingId ? 'Guardar cambios' : 'Guardar plan'}
            </button>
          </>
        }
      >
        <form id="plan-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Código del plan</label>
            <input
              required
              placeholder="Ej. FIBRA-100"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nombre comercial</label>
            <input
              required
              placeholder="Ej. Fibra Hogar 100 Mbps"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Bajada (Mbps)</label>
              <input
                required
                type="number"
                min={1}
                value={downloadMbps}
                onChange={(e) => setDownloadMbps(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Subida (Mbps)</label>
              <input
                required
                type="number"
                min={1}
                value={uploadMbps}
                onChange={(e) => setUploadMbps(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tarifa mensual (USD)</label>
            <input
              required
              type="number"
              min={0}
              step="0.01"
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Perfil MikroTik (opcional)</label>
            <input
              placeholder="Ej. profile-100m"
              value={mikrotikProfile}
              onChange={(e) => setMikrotikProfile(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
            />
            Mostrar este plan en el portal público (/)
          </label>
        </form>
      </OffCanvas>

      <GlobalDataTable
        columns={columns}
        data={plans}
        loading={loading}
        exportFilename="planes-isp"
        toolbarExtra={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Plan
          </button>
        }
      />
    </div>
  );
}
