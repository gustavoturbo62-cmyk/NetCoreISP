import { useEffect, useState } from 'react';
import { Activity, CreditCard, LifeBuoy, Network, Users } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';

interface DashboardResponse {
  kpis: {
    activeServices: number;
    cutServices: number;
    totalRouters: number;
    onlineRouters: number;
    openTickets: number;
    pendingInvoices: number;
    monthlyRevenueCents: number;
  };
  recentLogs: {
    id: string;
    action: string;
    status: string;
    createdAt: string;
    routerNode: { name: string; host: string } | null;
    customerService: { customer: { fullName: string; code: string } } | null;
  }[];
}

export function DashboardPage() {
  const { user, activeTenant } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<DashboardResponse>('/admin/api/v1/isp/dashboard')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [activeTenant?.id]);

  const kpis = data?.kpis;
  const revenue = ((kpis?.monthlyRevenueCents ?? 0) / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
  });

  const cards = [
    {
      label: 'Servicios Activos',
      value: String(kpis?.activeServices ?? 0),
      sub: `${kpis?.cutServices ?? 0} suspendidos / cortados`,
      icon: Users,
    },
    {
      label: 'Routers Online',
      value: `${kpis?.onlineRouters ?? 0} / ${kpis?.totalRouters ?? 0}`,
      sub: 'Nodos MikroTik / RouterOS',
      icon: Network,
    },
    {
      label: 'Recaudo del Mes',
      value: revenue,
      sub: `${kpis?.pendingInvoices ?? 0} facturas pendientes`,
      icon: CreditCard,
    },
    {
      label: 'Tickets Abiertos',
      value: String(kpis?.openTickets ?? 0),
      sub: 'Mesa de soporte ISP',
      icon: LifeBuoy,
    },
  ];

  const logColumns: DataTableColumn<DashboardResponse['recentLogs'][number]>[] = [
    {
      key: 'action',
      header: 'Acción de Red',
      mobilePrimary: true,
      render: (l) => <span className="font-mono-tech font-medium uppercase">{l.action}</span>,
    },
    {
      key: 'target',
      header: 'Router / Abonado',
      render: (l) =>
        l.customerService?.customer.fullName ||
        (l.routerNode ? `${l.routerNode.name} (${l.routerNode.host})` : '—'),
    },
    {
      key: 'status',
      header: 'Resultado',
      render: (l) => (
        <span
          className="px-2 py-0.5 rounded-full text-[11px] font-medium"
          style={{
            backgroundColor:
              l.status === 'ok'
                ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                : 'color-mix(in srgb, var(--brand-danger) 15%, transparent)',
            color: l.status === 'ok' ? 'var(--brand-accent)' : 'var(--brand-danger)',
          }}
        >
          {l.status === 'ok' ? 'OK' : 'Error'}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Fecha',
      render: (l) => (
        <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {new Date(l.createdAt).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Resumen Operativo — {activeTenant?.name ?? 'NetCore ISP'}
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Operador activo: {user?.fullName} ({user?.role.name})
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border p-4 space-y-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {card.label}
              </span>
              <card.icon className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            </div>
            <div className="text-2xl font-semibold font-mono-tech">{card.value}</div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {card.sub}
            </p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Activity className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          Actividad Reciente de Red y Cortes
        </h2>
        <GlobalDataTable
          columns={logColumns}
          data={data?.recentLogs ?? []}
          loading={loading}
          searchable={false}
          emptyTitle="Sin actividad de red aún"
          emptyDescription="Cuando pruebes routers o ejecutes cortes/reconexiones aparecerán aquí."
        />
      </section>
    </div>
  );
}
