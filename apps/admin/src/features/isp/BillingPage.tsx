import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileStack } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  dueDate: string;
  totalCents: number;
  paidCents: number;
  status: string;
  customer: { code: string; fullName: string };
}

export function BillingPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ invoices: InvoiceItem[] }>('/admin/api/v1/isp/invoices');
      setInvoices(data.invoices);
    } catch (err) {
      toast.error('Error cargando facturas', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const handleGenerateBatch = async () => {
    const ok = await confirm({
      title: '¿Generar facturación del mes?',
      description:
        'Se emitirán facturas automáticamente para todos los servicios activos que aún no tengan factura en el período actual.',
      confirmLabel: 'Generar facturas',
    });
    if (!ok) return;

    setGenerating(true);
    try {
      const res = await apiRequest<{ createdCount: number }>(
        '/admin/api/v1/isp/invoices/generate-batch',
        { method: 'POST' },
      );
      toast.success('Facturación generada', `Se emitieron ${res.createdCount} facturas nuevas.`);
      await loadInvoices();
    } catch (err) {
      toast.error('Error generando lote', err instanceof Error ? err.message : 'Error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRecordFullPayment = async (inv: InvoiceItem) => {
    const remaining = Math.max(0, inv.totalCents - inv.paidCents);
    const ok = await confirm({
      title: `¿Registrar pago de ${inv.invoiceNumber}?`,
      description: `Se registrará un pago de $${(remaining / 100).toFixed(2)} USD. Si el cliente estaba cortado y queda al día, se reconectará automáticamente.`,
      confirmLabel: 'Registrar pago',
    });
    if (!ok) return;

    try {
      const res = await apiRequest<{ reconnectedCount: number }>('/admin/api/v1/isp/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: inv.id,
          amountCents: remaining,
          method: 'cash',
        }),
      });
      toast.success(
        'Pago registrado',
        res.reconnectedCount > 0
          ? `Factura pagada y ${res.reconnectedCount} servicio(s) reconectado(s) automáticamente.`
          : 'La factura quedó marcada como PAGADA.',
      );
      await loadInvoices();
    } catch (err) {
      toast.error('Error registrando pago', err instanceof Error ? err.message : 'Error');
    }
  };

  const columns: DataTableColumn<InvoiceItem>[] = [
    {
      key: 'invoiceNumber',
      header: 'Factura',
      mobilePrimary: true,
      sortable: true,
      render: (i) => (
        <div>
          <div className="font-mono-tech font-medium">{i.invoiceNumber}</div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {i.customer.fullName} ({i.customer.code})
          </div>
        </div>
      ),
    },
    {
      key: 'dueDate',
      header: 'Vencimiento',
      render: (i) => (
        <span className="font-mono-tech text-[11px]">
          {new Date(i.dueDate).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'totalCents',
      header: 'Total / Pagado',
      render: (i) => (
        <span className="font-mono-tech">
          ${(i.totalCents / 100).toFixed(2)} / ${(i.paidCents / 100).toFixed(2)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (i) => (
        <span
          className="px-2 py-0.5 rounded-full text-[11px] font-medium"
          style={{
            backgroundColor:
              i.status === 'PAID'
                ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                : 'color-mix(in srgb, var(--brand-danger) 15%, transparent)',
            color: i.status === 'PAID' ? 'var(--brand-accent)' : 'var(--brand-danger)',
          }}
        >
          {i.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Acción',
      align: 'right',
      render: (i) =>
        i.status !== 'PAID' ? (
          <button
            type="button"
            onClick={() => void handleRecordFullPayment(i)}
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
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Al día
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Facturación y Pagos</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Emisión mensual por lote, registro de pagos y reconexión automática por saldo al día.
        </p>
      </div>

      <GlobalDataTable
        columns={columns}
        data={invoices}
        loading={loading}
        exportFilename="facturas-isp"
        toolbarExtra={
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerateBatch()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <FileStack className="h-3.5 w-3.5" />
            {generating ? 'Generando...' : 'Facturar Mes'}
          </button>
        }
      />
    </div>
  );
}
