import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRightLeft, Plus } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface TenantItem {
  id: string;
  slug: string;
  name: string;
  customDomain: string | null;
  isActive: boolean;
  plan: { name: string; code: string } | null;
  _count: { customers: number; routers: number; memberships: number };
}

export function TenantsPage({ embedded = false }: { embedded?: boolean }) {
  const { activeTenant, switchTenant, hasPermission } = useAuth();
  const toast = useToast();

  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [planCode, setPlanCode] = useState('pro');

  const loadTenants = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ tenants: TenantItem[] }>('/admin/api/v1/tenants');
      setTenants(data.tenants);
    } catch (err) {
      toast.error('Error cargando empresas ISP', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadTenants();
  }, [loadTenants]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/api/v1/tenants', {
        method: 'POST',
        body: JSON.stringify({ name, slug, planCode }),
      });
      toast.success('Empresa ISP creada', `${name} lista con aislamiento multi-tenant.`);
      setName('');
      setSlug('');
      setShowForm(false);
      await loadTenants();
    } catch (err) {
      toast.error('Error creando empresa', err instanceof Error ? err.message : 'Error');
    }
  };

  const columns: DataTableColumn<TenantItem>[] = [
    {
      key: 'name',
      header: 'Empresa ISP',
      mobilePrimary: true,
      sortable: true,
      render: (t) => (
        <div>
          <div className="font-medium">{t.name}</div>
          <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
            {t.slug} {t.customDomain ? `· ${t.customDomain}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan SaaS',
      render: (t) => t.plan?.name ?? 'Sin plan',
    },
    {
      key: 'counts',
      header: 'Uso (Clientes / Routers)',
      render: (t) => (
        <span className="font-mono-tech">
          {t._count.customers} cli · {t._count.routers} routers
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Contexto',
      align: 'right',
      render: (t) =>
        activeTenant?.id === t.id ? (
          <span
            className="px-2 py-0.5 rounded-full text-[11px] font-medium"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--brand-accent) 15%, transparent)',
              color: 'var(--brand-accent)',
            }}
          >
            Activa
          </span>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await switchTenant(t.id);
              toast.success('Contexto cambiado', `Operando ahora en ${t.name}`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <ArrowRightLeft className="h-3 w-3" />
            Entrar
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      {!embedded && (
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Empresas ISP (Multi-Tenant)</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Aislamiento por empresa ISP, suscripciones y cambio rápido de contexto.
          </p>
        </div>
      )}

      <OffCanvas
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Nueva Empresa ISP (Tenant)"
        description="Crea un nuevo espacio aislado con su propio plan SaaS y cuotas."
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
              form="new-tenant-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              Crear empresa
            </button>
          </>
        }
      >
        <form id="new-tenant-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nombre de la empresa ISP</label>
            <input
              required
              placeholder="Ej. Fibra Sur Telecom"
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
          <div>
            <label className="block text-xs font-medium mb-1">Identificador (slug)</label>
            <input
              required
              placeholder="fibra-sur"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Plan SaaS</label>
            <select
              value={planCode}
              onChange={(e) => setPlanCode(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <option value="starter">ISP Starter</option>
              <option value="pro">ISP Pro</option>
              <option value="enterprise">ISP Enterprise</option>
            </select>
          </div>
        </form>
      </OffCanvas>

      <GlobalDataTable
        columns={columns}
        data={tenants}
        loading={loading}
        toolbarExtra={
          hasPermission('tenants.manage') ? (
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
              Nueva Empresa ISP
            </button>
          ) : null
        }
      />
    </div>
  );
}
