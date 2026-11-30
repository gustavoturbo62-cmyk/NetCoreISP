import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  LifeBuoy,
  MapPin,
  Phone,
  Printer,
  Router,
  Search,
  User,
  Wifi,
} from 'lucide-react';
import type { ApiResponse } from '@netcore/shared';

interface PublicPlan {
  id: string;
  code: string;
  name: string;
  downloadMbps: number;
  uploadMbps: number;
  priceCents: number;
  currency: string;
}

interface PortalCustomer {
  id: string;
  code: string;
  fullName: string;
  documentType?: string;
  documentNumber?: string;
  phone?: string;
  address: string;
  tenant?: { name: string; slug: string };
  services: {
    id: string;
    status: string;
    assignedIp: string | null;
    billingDay?: number;
    internetPlan: {
      name: string;
      downloadMbps: number;
      uploadMbps: number;
      priceCents: number;
      currency?: string;
    };
    routerNode?: { name: string; zone: string | null } | null;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    dueDate: string;
    totalCents: number;
    paidCents?: number;
    status: string;
  }[];
  tickets: {
    id: string;
    ticketNumber: string;
    subject: string;
    status: string;
  }[];
}

function PublicCustomerFicha({ code, tradeName }: { code: string; tradeName: string }) {
  const [customer, setCustomer] = useState<PortalCustomer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSent, setTicketSent] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/admin/api/v1/portal/customer/${encodeURIComponent(code)}`)
      .then((r) => r.json() as Promise<ApiResponse<{ customer: PortalCustomer }>>)
      .then((res) => {
        if (res.ok) setCustomer(res.data.customer);
        else setError(res.error.message);
      })
      .catch(() => setError('No se pudo cargar la ficha del cliente.'))
      .finally(() => setLoading(false));
  }, [code]);

  const handleSendTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer?.documentNumber) return;
    const res = await fetch('/admin/api/v1/portal/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentNumber: customer.documentNumber,
        customerCode: customer.code,
        subject: ticketSubject,
        message: ticketMessage,
      }),
    });
    if (res.ok) {
      setTicketSent(true);
      setTicketSubject('');
      setTicketMessage('');
    }
  };

  const primarySvc = customer?.services[0];
  const isOk = primarySvc?.status === 'ACTIVE';

  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="h-14 border-b px-6 flex items-center justify-between print:hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <a href="/" className="inline-flex items-center gap-2 text-xs font-medium">
          <ArrowLeft className="h-4 w-4" />
          Volver al portal · {customer?.tenant?.name ?? tradeName}
        </a>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <Printer className="h-3.5 w-3.5" />
          Imprimir ficha
        </button>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <div
            className="rounded-2xl border p-8 space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="h-6 w-48 rounded animate-pulse" style={{ backgroundColor: 'var(--bg-canvas)' }} />
            <div className="h-24 rounded-xl animate-pulse" style={{ backgroundColor: 'var(--bg-canvas)' }} />
          </div>
        ) : error || !customer ? (
          <div
            className="rounded-2xl border p-10 text-center space-y-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <h1 className="text-base font-semibold">Ficha no disponible</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {error ?? 'El código de cliente no existe o está inactivo.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Customer Identity Card */}
            <section
              className="rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--brand-primary-foreground)',
                  }}
                >
                  <User className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg font-semibold tracking-tight">{customer.fullName}</h1>
                    <span
                      className="text-xs font-mono-tech px-2 py-0.5 rounded-md border"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    >
                      {customer.code}
                    </span>
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {customer.documentNumber && (
                      <span className="font-mono-tech">
                        {customer.documentType ?? 'Doc'}: {customer.documentNumber}
                      </span>
                    )}
                    {customer.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {customer.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {customer.address}
                    </span>
                  </div>
                </div>
              </div>

              <span
                className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1 rounded-full text-xs font-semibold"
                style={{
                  backgroundColor: isOk
                    ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                    : 'color-mix(in srgb, #EF4444 15%, transparent)',
                  color: isOk ? 'var(--brand-accent)' : '#EF4444',
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: isOk ? 'var(--brand-accent)' : '#EF4444' }}
                />
                {primarySvc ? primarySvc.status : 'SIN SERVICIO'}
              </span>
            </section>

            {/* Active Plan & Network Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section
                className="rounded-2xl border p-5 space-y-3"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <Wifi className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                  Plan de Internet Contratado
                </h2>
                {primarySvc ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-muted)' }}>Plan</span>
                      <span className="font-semibold">{primarySvc.internetPlan.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-muted)' }}>Velocidad</span>
                      <span className="font-mono-tech">
                        ↓ {primarySvc.internetPlan.downloadMbps} / ↑{' '}
                        {primarySvc.internetPlan.uploadMbps} Mbps
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-muted)' }}>Tarifa mensual</span>
                      <span className="font-mono-tech font-semibold">
                        ${(primarySvc.internetPlan.priceCents / 100).toFixed(2)}{' '}
                        {primarySvc.internetPlan.currency ?? 'USD'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-muted)' }}>IP / Nodo</span>
                      <span className="font-mono-tech">
                        {primarySvc.assignedIp || 'Automática'}
                        {primarySvc.routerNode ? ` · ${primarySvc.routerNode.name}` : ''}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Este abonado aún no tiene un plan asignado.
                  </p>
                )}
              </section>

              <section
                className="rounded-2xl border p-5 space-y-3"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <CreditCard className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                  Estado de Facturación
                </h2>
                {customer.invoices.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    No hay facturas emitidas aún.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {customer.invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div>
                          <div className="font-mono-tech font-medium">{inv.invoiceNumber}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Vence: {new Date(inv.dueDate).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono-tech font-medium">
                            ${(inv.totalCents / 100).toFixed(2)}
                          </div>
                          <span
                            className="text-[10px] font-semibold"
                            style={{
                              color: inv.status === 'PAID' ? 'var(--brand-accent)' : '#EF4444',
                            }}
                          >
                            {inv.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Quick Support Ticket from Public Ficha */}
            <section
              className="rounded-2xl border p-5 space-y-3 print:hidden"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <LifeBuoy className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                Reportar incidencia técnica
              </h2>
              {ticketSent ? (
                <div
                  className="flex items-center gap-2 text-xs"
                  style={{ color: 'var(--brand-accent)' }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Tu reporte fue registrado. Nuestro equipo técnico se comunicará contigo.
                </div>
              ) : (
                <form onSubmit={handleSendTicket} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Asunto (ej. Sin internet)"
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    className="rounded-lg border px-3 py-2 text-xs outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                  <input
                    required
                    placeholder="Detalle del problema..."
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    className="rounded-lg border px-3 py-2 text-xs outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                  <button
                    type="submit"
                    className="rounded-lg px-4 py-2 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--brand-primary-foreground)',
                    }}
                  >
                    Enviar reporte
                  </button>
                </form>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export function App() {
  const [tradeName, setTradeName] = useState('NetCore ISP');
  const [plans, setPlans] = useState<PublicPlan[]>([]);

  const [documentNumber, setDocumentNumber] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [customer, setCustomer] = useState<PortalCustomer | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSent, setTicketSent] = useState(false);

  const fichaMatch = window.location.pathname.match(/^\/ficha\/([^/]+)\/?$/i);
  const fichaCode = fichaMatch ? decodeURIComponent(fichaMatch[1]) : null;

  useEffect(() => {
    fetch('/admin/api/v1/public/bootstrap-config')
      .then((r) => r.json() as Promise<ApiResponse<{ company: { tradeName: string } }>>)
      .then((res) => {
        if (res.ok && res.data.company?.tradeName) {
          setTradeName(res.data.company.tradeName);
        }
      })
      .catch(() => {});

    if (!fichaCode) {
      fetch('/admin/api/v1/portal/public-plans')
        .then((r) => r.json() as Promise<ApiResponse<{ plans: PublicPlan[] }>>)
        .then((res) => {
          if (res.ok) setPlans(res.data.plans);
        })
        .catch(() => {});
    }
  }, [fichaCode]);

  if (fichaCode) {
    return <PublicCustomerFicha code={fichaCode} tradeName={tradeName} />;
  }

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setTicketSent(false);
    setSearching(true);
    try {
      const res = await fetch('/admin/api/v1/portal/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentNumber, customerCode }),
      });
      const json = (await res.json()) as ApiResponse<{ customer: PortalCustomer }>;
      if (!json.ok) {
        setCustomer(null);
        setLookupError(json.error.message);
      } else {
        setCustomer(json.data.customer);
      }
    } catch {
      setLookupError('No se pudo conectar con el servidor del ISP.');
    } finally {
      setSearching(false);
    }
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    const res = await fetch('/admin/api/v1/portal/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentNumber,
        customerCode,
        subject: ticketSubject,
        message: ticketMessage,
      }),
    });
    if (res.ok) {
      setTicketSent(true);
      setTicketSubject('');
      setTicketMessage('');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="h-14 border-b px-6 flex items-center justify-between sticky top-0 z-10"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="h-7 w-7 rounded-lg flex items-center justify-center"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Router className="h-4 w-4" />
          </div>
          <span className="font-semibold tracking-tight text-sm">{tradeName}</span>
        </div>

        <a
          href="/admin/"
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          Panel Administrativo
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12 space-y-14">
        <section className="space-y-3 max-w-2xl">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-muted)',
            }}
          >
            Portal de Abonados · Fibra & Banda Ancha
          </span>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
            Consulta tu servicio, facturas y soporte en segundos.
          </h1>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Revisa tu velocidad contratada, descarga tu estado de cuenta o reporta una incidencia
            técnica directamente con nuestro equipo NOC.
          </p>
        </section>

        {/* Customer Self-Service Portal */}
        <section
          className="rounded-2xl border p-6 space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Portal del Cliente</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Ingresa tu número de documento y código de abonado (ej. CLI-0001).
            </p>
          </div>

          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Número de documento"
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value)}
              className="rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
            <input
              required
              placeholder="Código cliente (CLI-0001)"
              value={customerCode}
              onChange={(e) => setCustomerCode(e.target.value.toUpperCase())}
              className="rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              <Search className="h-3.5 w-3.5" />
              {searching ? 'Consultando...' : 'Consultar mi cuenta'}
            </button>
          </form>

          {lookupError && (
            <p className="text-xs" style={{ color: '#EF4444' }}>
              {lookupError}
            </p>
          )}

          {customer && (
            <div className="pt-4 border-t space-y-5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{customer.fullName}</h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {customer.code} · {customer.address}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/ficha/${encodeURIComponent(customer.code)}`}
                    className="text-xs font-medium px-2.5 py-1 rounded-lg border"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    Ver ficha completa
                  </a>
                  {customer.services[0] && (
                    <span
                      className="px-2.5 py-1 rounded-full text-xs font-medium"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--brand-accent) 15%, transparent)',
                        color: 'var(--brand-accent)',
                      }}
                    >
                      {customer.services[0].internetPlan.name} · {customer.services[0].status}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  className="rounded-xl border p-4 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5" />
                    Últimas Facturas
                  </div>
                  {customer.invoices.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      No hay facturas emitidas aún.
                    </p>
                  ) : (
                    customer.invoices.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between text-xs">
                        <span className="font-mono-tech">{inv.invoiceNumber}</span>
                        <span className="font-mono-tech">
                          ${(inv.totalCents / 100).toFixed(2)} · {inv.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleCreateTicket}
                  className="rounded-xl border p-4 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <LifeBuoy className="h-3.5 w-3.5" />
                    Abrir Ticket de Soporte
                  </div>
                  {ticketSent ? (
                    <div
                      className="flex items-center gap-1.5 text-xs"
                      style={{ color: 'var(--brand-accent)' }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Ticket enviado. Nuestro equipo técnico te contactará pronto.
                    </div>
                  ) : (
                    <>
                      <input
                        required
                        placeholder="Asunto (ej. Sin señal en router)"
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      />
                      <textarea
                        required
                        rows={2}
                        placeholder="Detalle de tu solicitud..."
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
                        style={{
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--brand-primary-foreground)',
                        }}
                      >
                        Enviar ticket
                      </button>
                    </>
                  )}
                </form>
              </div>
            </div>
          )}
        </section>

        {/* Public Plans Catalog */}
        {plans.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">Planes Disponibles</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border p-5 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-2xl font-semibold font-mono-tech">
                    ${(p.priceCents / 100).toFixed(2)}
                    <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                      {' '}
                      / mes
                    </span>
                  </div>
                  <div className="text-xs font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                    ↓ {p.downloadMbps} Mbps · ↑ {p.uploadMbps} Mbps
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
