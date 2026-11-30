import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, CheckCircle2, CreditCard, LifeBuoy, Search, Wifi } from 'lucide-react';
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
  address: string;
  services: {
    id: string;
    status: string;
    assignedIp: string | null;
    internetPlan: { name: string; downloadMbps: number; uploadMbps: number; priceCents: number };
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    dueDate: string;
    totalCents: number;
    status: string;
  }[];
  tickets: {
    id: string;
    ticketNumber: string;
    subject: string;
    status: string;
  }[];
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

  useEffect(() => {
    fetch('/admin/api/v1/public/bootstrap-config')
      .then((r) => r.json() as Promise<ApiResponse<{ company: { tradeName: string } }>>)
      .then((res) => {
        if (res.ok && res.data.company?.tradeName) {
          setTradeName(res.data.company.tradeName);
        }
      })
      .catch(() => {});

    fetch('/admin/api/v1/portal/public-plans')
      .then((r) => r.json() as Promise<ApiResponse<{ plans: PublicPlan[] }>>)
      .then((res) => {
        if (res.ok) setPlans(res.data.plans);
      })
      .catch(() => {});
  }, []);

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
            <Wifi className="h-4 w-4" />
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
