import { useCallback, useEffect, useState } from 'react';
import { MonitorSmartphone, ShieldAlert, Trash2 } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface SessionRow {
  id: string;
  deviceLabel: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: string;
  expiresAt: string;
}

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  ipAddress: string | null;
  createdAt: string;
  user: { fullName: string; email: string } | null;
}

export function SecurityTab() {
  const toast = useToast();
  const confirm = useConfirm();

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, lRes] = await Promise.all([
        apiRequest<{ sessions: SessionRow[] }>('/admin/api/v1/auth/sessions'),
        apiRequest<{ logs: AuditRow[] }>('/admin/api/v1/settings/audit-logs?limit=20').catch(
          () => ({ logs: [] }),
        ),
      ]);
      setSessions(sRes.sessions);
      setLogs(lRes.logs);
    } catch (err) {
      toast.error('Error cargando seguridad', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  const handleRevoke = async (id: string) => {
    const ok = await confirm({
      title: id === 'all' ? '¿Revocar todas las sesiones?' : '¿Cerrar esta sesión?',
      description:
        id === 'all'
          ? 'Se cerrarán todas tus sesiones activas en todos los dispositivos.'
          : 'El dispositivo perderá acceso inmediatamente.',
      confirmLabel: 'Revocar',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/admin/api/v1/auth/sessions/${id}`, { method: 'DELETE' });
      toast.info('Sesión revocada');
      await loadSecurity();
    } catch (err) {
      toast.error('Error revocando', err instanceof Error ? err.message : 'Error');
    }
  };

  const sessionColumns: DataTableColumn<SessionRow>[] = [
    {
      key: 'userAgent',
      header: 'Dispositivo / Navegador',
      mobilePrimary: true,
      render: (s) => (
        <span className="text-xs">{s.deviceLabel || s.userAgent?.slice(0, 60) || 'Navegador web'}</span>
      ),
    },
    {
      key: 'ipAddress',
      header: 'IP',
      render: (s) => <span className="font-mono-tech">{s.ipAddress || '—'}</span>,
    },
    {
      key: 'lastUsedAt',
      header: 'Última actividad',
      render: (s) => (
        <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {new Date(s.lastUsedAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Acción',
      align: 'right',
      render: (s) => (
        <button
          type="button"
          onClick={() => void handleRevoke(s.id)}
          className="p-1.5 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
          aria-label="Revocar sesión"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  const auditColumns: DataTableColumn<AuditRow>[] = [
    {
      key: 'action',
      header: 'Evento',
      mobilePrimary: true,
      render: (l) => <span className="font-mono-tech font-medium">{l.action}</span>,
    },
    {
      key: 'user',
      header: 'Usuario',
      render: (l) => l.user?.fullName ?? 'Sistema',
    },
    {
      key: 'entity',
      header: 'Entidad',
      render: (l) => l.entity,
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
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            Sesiones Activas
          </h3>
          {sessions.length > 1 && (
            <button
              type="button"
              onClick={() => void handleRevoke('all')}
              className="text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--brand-danger)', color: 'var(--brand-danger)' }}
            >
              Cerrar todas
            </button>
          )}
        </div>
        <GlobalDataTable
          columns={sessionColumns}
          data={sessions}
          loading={loading}
          searchable={false}
          emptyTitle="Sin sesiones activas"
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          Registro de Auditoría
        </h3>
        <GlobalDataTable
          columns={auditColumns}
          data={logs}
          loading={loading}
          emptyTitle="Sin eventos registrados"
          exportFilename="auditoria-isp"
        />
      </section>
    </div>
  );
}
