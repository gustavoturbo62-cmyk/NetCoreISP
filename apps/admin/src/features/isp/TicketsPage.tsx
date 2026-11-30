import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../providers/GlobalToastProvider';

interface TicketItem {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  customer: { code: string; fullName: string };
}

interface CustomerOption {
  id: string;
  code: string;
  fullName: string;
}

export function TicketsPage() {
  const toast = useToast();
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState('normal');
  const [message, setMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, cRes] = await Promise.all([
        apiRequest<{ tickets: TicketItem[] }>('/admin/api/v1/isp/tickets'),
        apiRequest<{ customers: CustomerOption[] }>('/admin/api/v1/isp/customers'),
      ]);
      setTickets(tRes.tickets);
      setCustomers(cRes.customers);
      if (!customerId && cRes.customers[0]) setCustomerId(cRes.customers[0].id);
    } catch (err) {
      toast.error('Error cargando tickets', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [customerId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/api/v1/isp/tickets', {
        method: 'POST',
        body: JSON.stringify({ customerId, subject, priority, message }),
      });
      toast.success('Ticket creado');
      setSubject('');
      setMessage('');
      setShowForm(false);
      await loadData();
    } catch (err) {
      toast.error('Error creando ticket', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await apiRequest(`/admin/api/v1/isp/tickets/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.info('Estado actualizado');
      await loadData();
    } catch (err) {
      toast.error('Error cambiando estado', err instanceof Error ? err.message : 'Error');
    }
  };

  const columns: DataTableColumn<TicketItem>[] = [
    {
      key: 'ticketNumber',
      header: 'Ticket',
      mobilePrimary: true,
      render: (t) => (
        <div>
          <div className="font-medium">
            <span className="font-mono-tech mr-1.5">{t.ticketNumber}</span>
            {t.subject}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t.customer.fullName} ({t.customer.code})
          </div>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Prioridad',
      render: (t) => <span className="uppercase text-[11px] font-mono-tech">{t.priority}</span>,
    },
    {
      key: 'status',
      header: 'Estado',
      render: (t) => (
        <select
          value={t.status}
          onChange={(e) => void handleStatusChange(t.id, e.target.value)}
          className="rounded-lg border px-2 py-1 text-[11px] outline-none"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <option value="OPEN">Abierto</option>
          <option value="IN_PROGRESS">En progreso</option>
          <option value="WAITING_CUSTOMER">Esperando cliente</option>
          <option value="RESOLVED">Resuelto</option>
          <option value="CLOSED">Cerrado</option>
        </select>
      ),
    },
    {
      key: 'createdAt',
      header: 'Creado',
      render: (t) => (
        <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {new Date(t.createdAt).toLocaleDateString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Tickets de Soporte ISP</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Seguimiento de incidencias de fibra, lentitud, instalaciones y consultas de abonados.
        </p>
      </div>

      <OffCanvas
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Nuevo Ticket de Soporte"
        description="Registra una incidencia técnica o solicitud de un abonado."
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
              form="new-ticket-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              Abrir ticket
            </button>
          </>
        }
      >
        <form id="new-ticket-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Abonado</label>
            <select
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Asunto</label>
            <input
              required
              placeholder="Ej. Pérdida de señal en ONT"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Prioridad</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <option value="low">Prioridad Baja</option>
              <option value="normal">Prioridad Normal</option>
              <option value="high">Prioridad Alta</option>
              <option value="urgent">Urgente</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Descripción</label>
            <textarea
              required
              rows={4}
              placeholder="Describe el problema técnico o solicitud..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
        </form>
      </OffCanvas>

      <GlobalDataTable
        columns={columns}
        data={tickets}
        loading={loading}
        exportFilename="tickets-isp"
        toolbarExtra={
          <button
            type="button"
            disabled={customers.length === 0}
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Ticket
          </button>
        }
      />
    </div>
  );
}
