import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, Pencil, Plus, Power, PowerOff, Trash2 } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface CustomerItem {
  id: string;
  code: string;
  fullName: string;
  documentNumber: string;
  phone: string;
  address: string;
  services: {
    id: string;
    status: string;
    assignedIp: string | null;
    internetPlan: { id: string; name: string; downloadMbps: number; uploadMbps: number };
    routerNode: { id: string; name: string } | null;
  }[];
}

interface SimpleOption {
  id: string;
  name: string;
}

function getPublicFichaUrl(code: string): string {
  const isLocalAdminPort = window.location.port === '5174';
  const baseOrigin = isLocalAdminPort
    ? `${window.location.protocol}//${window.location.hostname}:5173`
    : window.location.origin;
  return `${baseOrigin}/ficha/${encodeURIComponent(code)}`;
}

export function CustomersPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [plans, setPlans] = useState<SimpleOption[]>([]);
  const [routers, setRouters] = useState<SimpleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [internetPlanId, setInternetPlanId] = useState('');
  const [routerNodeId, setRouterNodeId] = useState('');
  const [assignedIp, setAssignedIp] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes, rRes] = await Promise.all([
        apiRequest<{ customers: CustomerItem[] }>(
          `/admin/api/v1/isp/customers?search=${encodeURIComponent(search)}`,
        ),
        apiRequest<{ plans: SimpleOption[] }>('/admin/api/v1/isp/plans'),
        apiRequest<{ routers: SimpleOption[] }>('/admin/api/v1/isp/routers'),
      ]);
      setCustomers(cRes.customers);
      setPlans(pRes.plans);
      setRouters(rRes.routers);
    } catch (err) {
      toast.error('Error cargando abonados', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setFullName('');
    setDocumentNumber('');
    setPhone('');
    setAddress('');
    setInternetPlanId('');
    setRouterNodeId('');
    setAssignedIp('');
    setShowForm(true);
  };

  const openEdit = (c: CustomerItem) => {
    const svc = c.services[0];
    setEditingId(c.id);
    setFullName(c.fullName);
    setDocumentNumber(c.documentNumber);
    setPhone(c.phone);
    setAddress(c.address);
    setInternetPlanId(svc?.internetPlan.id ?? '');
    setRouterNodeId(svc?.routerNode?.id ?? '');
    setAssignedIp(svc?.assignedIp ?? '');
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      fullName,
      documentNumber,
      phone,
      address,
      internetPlanId: internetPlanId || undefined,
      routerNodeId: routerNodeId || undefined,
      assignedIp: assignedIp || undefined,
    };

    try {
      if (editingId) {
        await apiRequest(`/admin/api/v1/isp/customers/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Abonado actualizado', 'Los datos y el servicio se guardaron correctamente.');
      } else {
        await apiRequest('/admin/api/v1/isp/customers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Abonado registrado', 'El cliente y su servicio quedaron activos.');
      }
      setShowForm(false);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      toast.error('Error guardando abonado', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleServiceToggle = async (customerName: string, serviceId: string, isActive: boolean) => {
    const ok = await confirm({
      title: isActive ? `¿Cortar servicio a ${customerName}?` : `¿Reconectar a ${customerName}?`,
      description: isActive
        ? 'El servicio pasará a estado CORTADO y se registrará la orden de corte para el router.'
        : 'El servicio volverá a estado ACTIVO y se enviará la reconexión.',
      confirmLabel: isActive ? 'Cortar servicio' : 'Reconectar',
      destructive: isActive,
    });
    if (!ok) return;

    try {
      await apiRequest(`/admin/api/v1/isp/services/${serviceId}/${isActive ? 'suspend' : 'reconnect'}`, {
        method: 'POST',
      });
      toast.success(isActive ? 'Servicio cortado' : 'Servicio reconectado');
      await loadAll();
    } catch (err) {
      toast.error('Error en operación', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = async (c: CustomerItem) => {
    const ok = await confirm({
      title: `¿Eliminar abonado ${c.fullName}?`,
      description: 'Se eliminarán sus servicios, facturas y tickets asociados.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;
    await apiRequest(`/admin/api/v1/isp/customers/${c.id}`, { method: 'DELETE' });
    toast.info('Abonado eliminado');
    await loadAll();
  };

  const columns: DataTableColumn<CustomerItem>[] = [
    {
      key: 'fullName',
      header: 'Abonado',
      mobilePrimary: true,
      sortable: true,
      render: (c) => (
        <div>
          <div className="font-medium">{c.fullName}</div>
          <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
            {c.code} · Doc: {c.documentNumber}
          </div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan / IP',
      render: (c) => {
        const svc = c.services[0];
        if (!svc) return <span style={{ color: 'var(--text-muted)' }}>Sin servicio</span>;
        return (
          <div>
            <div>{svc.internetPlan.name}</div>
            <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
              {svc.assignedIp || 'DHCP/PPPoE'} {svc.routerNode ? `· ${svc.routerNode.name}` : ''}
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Estado',
      render: (c) => {
        const status = c.services[0]?.status ?? 'SIN PLAN';
        const isOk = status === 'ACTIVE';
        return (
          <span
            className="px-2 py-0.5 rounded-full text-[11px] font-medium"
            style={{
              backgroundColor: isOk
                ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                : 'color-mix(in srgb, var(--brand-danger) 15%, transparent)',
              color: isOk ? 'var(--brand-accent)' : 'var(--brand-danger)',
            }}
          >
            {status}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (c) => {
        const svc = c.services[0];
        const isOk = svc?.status === 'ACTIVE';
        return (
          <div className="inline-flex items-center gap-1.5">
            <a
              href={getPublicFichaUrl(c.code)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
              title="Abrir ficha pública del cliente"
            >
              <ExternalLink className="h-3 w-3" />
              Ficha
            </a>
            <button
              type="button"
              onClick={() => openEdit(c)}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              title="Editar abonado y plan"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            {svc && (
              <button
                type="button"
                onClick={() => void handleServiceToggle(c.fullName, svc.id, isOk)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: isOk ? 'var(--brand-danger)' : 'var(--brand-accent)',
                }}
              >
                {isOk ? <PowerOff className="h-3 w-3" /> : <Power className="h-3 w-3" />}
                {isOk ? 'Cortar' : 'Reconectar'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDelete(c)}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
              title="Eliminar abonado"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Clientes y Abonados ISP</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Administra abonados, edita sus planes/routers, abre su ficha pública y gestiona cortes.
        </p>
      </div>

      <OffCanvas
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? 'Editar Abonado ISP' : 'Nuevo Abonado ISP'}
        description={
          editingId
            ? 'Actualiza los datos del cliente o asigna/cambia su plan de internet y router.'
            : 'Registra los datos del cliente y asigna opcionalmente su plan de internet y router.'
        }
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
              form="customer-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              {editingId ? 'Guardar cambios' : 'Registrar abonado'}
            </button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nombre completo</label>
            <input
              required
              placeholder="Ej. Carlos Mendoza"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Documento (DNI / CC / NIT)</label>
              <input
                required
                placeholder="1020304050"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Teléfono / WhatsApp</label>
              <input
                required
                placeholder="+51 999 000 000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Dirección de instalación</label>
            <input
              required
              placeholder="Calle, número, barrio o coordenadas"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div className="pt-2 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <p
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Servicio de Internet y Red
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Plan de Internet</label>
              <select
                value={internetPlanId}
                onChange={(e) => setInternetPlanId(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <option value="">Sin plan asignado</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Router MikroTik</label>
              <select
                value={routerNodeId}
                onChange={(e) => setRouterNodeId(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <option value="">Sin router asignado</option>
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">IP asignada</label>
              <input
                placeholder="Ej. 10.20.4.15"
                value={assignedIp}
                onChange={(e) => setAssignedIp(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
          </div>
        </form>
      </OffCanvas>

      <GlobalDataTable
        columns={columns}
        data={customers}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar por nombre, código o documento..."
        exportFilename="abonados-isp"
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
            Nuevo Abonado
          </button>
        }
      />
    </div>
  );
}
