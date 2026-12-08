import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Link2,
  Power,
  PowerOff,
  Send,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import type { ConversationItem } from './types';

interface CustomerContextData {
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
    internetPlan: { name: string; downloadMbps: number; uploadMbps: number; priceCents: number };
    routerNode: { name: string } | null;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    dueDate: string;
    totalCents: number;
    paidCents: number;
    status: string;
    payments: { id: string; amountCents: number; method: string; paidAt: string }[];
  }[];
}

interface SimpleOption {
  id: string;
  name: string;
}

interface CustomerListOption {
  id: string;
  code: string;
  fullName: string;
  phone: string;
}

interface ChatCustomerOffCanvasProps {
  open: boolean;
  onClose: () => void;
  conversation: ConversationItem | null;
  onLinked: () => Promise<void>;
  onInsertMessage: (text: string) => void;
}

export function ChatCustomerOffCanvas({
  open,
  onClose,
  conversation,
  onLinked,
  onInsertMessage,
}: ChatCustomerOffCanvasProps) {
  const toast = useToast();
  const confirm = useConfirm();

  const [loading, setLoading] = useState(false);
  const [customer, setCustomer] = useState<CustomerContextData | null>(null);
  const [unlinkedTab, setUnlinkedTab] = useState<'create' | 'link'>('create');

  // Create customer fields
  const [fullName, setFullName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [internetPlanId, setInternetPlanId] = useState('');
  const [routerNodeId, setRouterNodeId] = useState('');
  const [plans, setPlans] = useState<SimpleOption[]>([]);
  const [routers, setRouters] = useState<SimpleOption[]>([]);
  const [existingCustomers, setExistingCustomers] = useState<CustomerListOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');

  const loadContext = useCallback(async () => {
    if (!conversation || !open) return;
    setLoading(true);
    try {
      const [ctxRes, pRes, rRes] = await Promise.all([
        apiRequest<{ customer: CustomerContextData | null }>(
          `/admin/api/v1/inbox/conversations/${conversation.id}/customer-context`,
        ),
        apiRequest<{ plans: SimpleOption[] }>('/admin/api/v1/isp/plans'),
        apiRequest<{ routers: SimpleOption[] }>('/admin/api/v1/isp/routers'),
      ]);
      setCustomer(ctxRes.customer);
      setPlans(pRes.plans);
      setRouters(rRes.routers);

      if (!ctxRes.customer) {
        setFullName(conversation.contactName);
        setPhone(conversation.contactHandle);
        const cRes = await apiRequest<{ customers: CustomerListOption[] }>(
          '/admin/api/v1/isp/customers',
        );
        setExistingCustomers(cRes.customers);
      }
    } catch (err) {
      toast.error('Error cargando cliente', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [conversation, open, toast]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const handleRegisterAndLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!conversation) return;
    try {
      const created = await apiRequest<{ customer: { id: string } }>('/admin/api/v1/isp/customers', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          documentNumber,
          phone,
          address,
          internetPlanId: internetPlanId || undefined,
          routerNodeId: routerNodeId || undefined,
        }),
      });
      await apiRequest(`/admin/api/v1/inbox/conversations/${conversation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ customerId: created.customer.id }),
      });
      toast.success('Cliente registrado y vinculado', `${fullName} ahora está enlazado a este chat.`);
      await onLinked();
      await loadContext();
    } catch (err) {
      toast.error('Error registrando cliente', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleLinkExisting = async (customerId: string) => {
    if (!conversation) return;
    await apiRequest(`/admin/api/v1/inbox/conversations/${conversation.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ customerId }),
    });
    toast.success('Cliente vinculado al chat');
    await onLinked();
    await loadContext();
  };

  const handleRecordPayment = async (invoiceId: string, remainingCents: number, invNum: string) => {
    const ok = await confirm({
      title: `¿Registrar pago de ${invNum}?`,
      description: `Se cobrarán $${(remainingCents / 100).toFixed(2)} USD y si el cliente estaba cortado se reconectará automáticamente.`,
      confirmLabel: 'Registrar pago',
    });
    if (!ok) return;

    const res = await apiRequest<{ reconnectedCount: number }>('/admin/api/v1/isp/payments', {
      method: 'POST',
      body: JSON.stringify({ invoiceId, amountCents: remainingCents, method: 'bank_transfer' }),
    });
    toast.success(
      'Pago registrado',
      res.reconnectedCount > 0 ? 'Servicio reconectado automáticamente.' : 'Factura pagada.',
    );
    await loadContext();
  };

  const handleToggleService = async (serviceId: string, isActive: boolean) => {
    const ok = await confirm({
      title: isActive ? '¿Cortar servicio?' : '¿Reconectar servicio?',
      description: isActive
        ? 'El servicio pasará a estado CORTADO.'
        : 'El servicio volverá a estado ACTIVO.',
      confirmLabel: isActive ? 'Cortar' : 'Reconectar',
      destructive: isActive,
    });
    if (!ok) return;
    await apiRequest(
      `/admin/api/v1/isp/services/${serviceId}/${isActive ? 'suspend' : 'reconnect'}`,
      { method: 'POST' },
    );
    toast.success(isActive ? 'Servicio cortado' : 'Servicio reconectado');
    await loadContext();
  };

  const primarySvc = customer?.services[0];
  const pendingBalance = (customer?.invoices ?? []).reduce(
    (sum, inv) => (inv.status !== 'PAID' ? sum + Math.max(0, inv.totalCents - inv.paidCents) : sum),
    0,
  );

  return (
    <OffCanvas
      open={open}
      onClose={onClose}
      size="lg"
      title={customer ? `${customer.fullName} (${customer.code})` : 'Ficha de Cliente y Pagos'}
      description={
        customer
          ? 'Plan activo, historial de pagos y acciones rápidas de cobranza.'
          : 'Registra un nuevo abonado ISP o vincula uno existente a este chat.'
      }
    >
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 rounded-xl animate-pulse"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
          ))}
        </div>
      ) : !customer ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setUnlinkedTab('create')}
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                borderColor: unlinkedTab === 'create' ? 'var(--brand-primary)' : 'var(--border-subtle)',
                backgroundColor:
                  unlinkedTab === 'create'
                    ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                    : 'var(--bg-canvas)',
              }}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Registrar Cliente
            </button>
            <button
              type="button"
              onClick={() => setUnlinkedTab('link')}
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                borderColor: unlinkedTab === 'link' ? 'var(--brand-primary)' : 'var(--border-subtle)',
                backgroundColor:
                  unlinkedTab === 'link'
                    ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                    : 'var(--bg-canvas)',
              }}
            >
              <Link2 className="h-3.5 w-3.5" />
              Vincular Existente
            </button>
          </div>

          {unlinkedTab === 'create' ? (
            <form onSubmit={handleRegisterAndLink} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Nombre completo</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">DNI / Documento</label>
                  <input
                    required
                    placeholder="72345678"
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
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Dirección de instalación</label>
                <input
                  required
                  placeholder="Calle, número, referencia..."
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Plan de Internet</label>
                  <select
                    value={internetPlanId}
                    onChange={(e) => setInternetPlanId(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <option value="">Sin plan aún</option>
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
                    <option value="">Sin router</option>
                    {routers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                Registrar abonado y vincular al chat
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <input
                placeholder="Buscar cliente por nombre, código o teléfono..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
              />
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {existingCustomers
                  .filter((c) =>
                    `${c.fullName} ${c.code} ${c.phone}`
                      .toLowerCase()
                      .includes(customerSearch.toLowerCase()),
                  )
                  .map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border p-3 flex items-center justify-between gap-2"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                      }}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{c.fullName}</p>
                        <p className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                          {c.code} · {c.phone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleLinkExisting(c.id)}
                        className="px-3 py-1.5 text-[11px] font-medium rounded-lg cursor-pointer shrink-0"
                        style={{
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--brand-primary-foreground)',
                        }}
                      >
                        Vincular
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Service Card */}
          <section
            className="rounded-xl border p-4 space-y-3"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Wifi className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                Servicio de Internet
              </span>
              {primarySvc && (
                <button
                  type="button"
                  onClick={() => void handleToggleService(primarySvc.id, primarySvc.status === 'ACTIVE')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color:
                      primarySvc.status === 'ACTIVE' ? 'var(--brand-danger)' : 'var(--brand-accent)',
                  }}
                >
                  {primarySvc.status === 'ACTIVE' ? (
                    <>
                      <PowerOff className="h-3 w-3" /> Cortar
                    </>
                  ) : (
                    <>
                      <Power className="h-3 w-3" /> Reconectar
                    </>
                  )}
                </button>
              )}
            </div>

            {primarySvc ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                    Plan
                  </span>
                  <span className="font-medium">{primarySvc.internetPlan.name}</span>
                </div>
                <div>
                  <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                    Estado
                  </span>
                  <span className="font-semibold">{primarySvc.status}</span>
                </div>
                <div>
                  <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                    Velocidad
                  </span>
                  <span className="font-mono-tech">
                    ↓{primarySvc.internetPlan.downloadMbps} / ↑{primarySvc.internetPlan.uploadMbps}M
                  </span>
                </div>
                <div>
                  <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                    IP / Nodo
                  </span>
                  <span className="font-mono-tech">{primarySvc.assignedIp || 'Auto'}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Sin plan asignado aún.
              </p>
            )}

            <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs">
                <span style={{ color: 'var(--text-muted)' }}>Saldo pendiente: </span>
                <span className="font-mono-tech font-semibold">
                  ${(pendingBalance / 100).toFixed(2)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onInsertMessage(
                    `Hola ${customer.fullName} 👋 Tu código de cliente es ${customer.code}. Saldo pendiente actual: $${(pendingBalance / 100).toFixed(2)} USD.`,
                  );
                  onClose();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <Send className="h-3 w-3" />
                Enviar al chat
              </button>
            </div>
          </section>

          {/* Payment & Invoice History */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
              Historial de Facturas y Pagos ({customer.invoices.length})
            </h3>
            {customer.invoices.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                Este cliente aún no tiene facturas emitidas.
              </p>
            ) : (
              <div className="space-y-2">
                {customer.invoices.map((inv) => {
                  const remaining = Math.max(0, inv.totalCents - inv.paidCents);
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-mono-tech font-semibold">
                            {inv.invoiceNumber}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Vence: {new Date(inv.dueDate).toLocaleDateString()} · Total: $
                            {(inv.totalCents / 100).toFixed(2)}
                          </div>
                        </div>
                        {inv.status !== 'PAID' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleRecordPayment(inv.id, remaining, inv.invoiceNumber)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg cursor-pointer"
                            style={{
                              backgroundColor: 'var(--brand-primary)',
                              color: 'var(--brand-primary-foreground)',
                            }}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Cobrar
                          </button>
                        ) : (
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                'color-mix(in srgb, var(--brand-accent) 15%, transparent)',
                              color: 'var(--brand-accent)',
                            }}
                          >
                            PAGADA
                          </span>
                        )}
                      </div>
                      {inv.payments.length > 0 && (
                        <div
                          className="pt-1.5 border-t space-y-1 text-[11px]"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                        >
                          {inv.payments.map((pay) => (
                            <div key={pay.id} className="flex justify-between font-mono-tech">
                              <span>
                                Pago ({pay.method}) · {new Date(pay.paidAt).toLocaleDateString()}
                              </span>
                              <span>${(pay.amountCents / 100).toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </OffCanvas>
  );
}
