import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DownloadCloud, GitBranch, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface UpdateConfigData {
  repoUrl: string;
  branch: string;
  strategy: 'release' | 'git_pull';
  hasGithubToken: boolean;
  autoBackupDb: boolean;
  runMigrations: boolean;
  currentVersion: string;
  hostingMode: string;
}

interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  changelog: string;
  publishedAt: string | null;
}

interface UpdateLogItem {
  id: string;
  fromVersion: string;
  toVersion: string;
  status: string;
  backupPath: string | null;
  startedAt: string;
  triggeredBy: { fullName: string } | null;
}

export function SystemUpdatesPage({ embedded = false }: { embedded?: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();

  const [config, setConfig] = useState<UpdateConfigData>({
    repoUrl: '',
    branch: 'main',
    strategy: 'release',
    hasGithubToken: false,
    autoBackupDb: true,
    runMigrations: false,
    currentVersion: '0.1.0',
    hostingMode: 'vps',
  });
  const [githubToken, setGithubToken] = useState('');
  const [checkResult, setCheckResult] = useState<UpdateCheckResult | null>(null);
  const [logs, setLogs] = useState<UpdateLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, lRes] = await Promise.all([
        apiRequest<{ config: UpdateConfigData }>('/admin/api/v1/system/updates/config'),
        apiRequest<{ logs: UpdateLogItem[] }>('/admin/api/v1/system/updates/logs'),
      ]);
      setConfig(cRes.config);
      setLogs(lRes.logs);
    } catch (err) {
      toast.error('Error cargando actualizador', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/api/v1/system/updates/config', {
        method: 'PUT',
        body: JSON.stringify({
          repoUrl: config.repoUrl,
          branch: config.branch,
          strategy: config.strategy,
          autoBackupDb: config.autoBackupDb,
          runMigrations: config.runMigrations,
          ...(githubToken ? { githubToken } : {}),
        }),
      });
      setGithubToken('');
      toast.success('Configuración guardada', 'Parámetros de GitHub actualizados.');
      await loadAll();
    } catch (err) {
      toast.error('Error guardando', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      const data = await apiRequest<UpdateCheckResult>('/admin/api/v1/system/updates/check');
      setCheckResult(data);
      if (data.hasUpdate) {
        toast.info('Nueva versión disponible', `Versión ${data.latestVersion} lista para instalar.`);
      } else {
        toast.success('Sistema actualizado', `Ya estás en la última versión (${data.currentVersion}).`);
      }
    } catch (err) {
      toast.error('Error consultando GitHub', err instanceof Error ? err.message : 'Error');
    } finally {
      setChecking(false);
    }
  };

  const handleApply = async () => {
    const ok = await confirm({
      title: '¿Aplicar actualización desde GitHub?',
      description: config.runMigrations
        ? 'Se realizará backup pg_dump previo, actualización de código y migraciones aditivas seguras (prisma migrate deploy). Nunca se borra la BD.'
        : 'Modo Solo Código: se hará backup pg_dump y se actualizará el código dejando PostgreSQL 100% intacto.',
      confirmLabel: 'Actualizar ahora',
    });
    if (!ok) return;

    setApplying(true);
    try {
      await apiRequest('/admin/api/v1/system/updates/apply', { method: 'POST' });
      toast.success('Actualización completada', 'El historial y el backup quedaron registrados.');
      await loadAll();
    } catch (err) {
      toast.error('Actualización fallida', err instanceof Error ? err.message : 'Error');
      await loadAll();
    } finally {
      setApplying(false);
    }
  };

  const logColumns: DataTableColumn<UpdateLogItem>[] = [
    {
      key: 'versions',
      header: 'Versión',
      mobilePrimary: true,
      render: (l) => (
        <span className="font-mono-tech">
          {l.fromVersion} → {l.toVersion}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (l) => (
        <span
          className="px-2 py-0.5 rounded-full text-[11px] font-medium"
          style={{
            backgroundColor:
              l.status === 'SUCCESS'
                ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
                : 'color-mix(in srgb, var(--brand-danger) 15%, transparent)',
            color: l.status === 'SUCCESS' ? 'var(--brand-accent)' : 'var(--brand-danger)',
          }}
        >
          {l.status}
        </span>
      ),
    },
    {
      key: 'triggeredBy',
      header: 'Ejecutado por',
      render: (l) => l.triggeredBy?.fullName ?? 'Sistema',
    },
    {
      key: 'startedAt',
      header: 'Fecha',
      render: (l) => (
        <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {new Date(l.startedAt).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          {embedded ? (
            <h2 className="text-sm font-semibold">Actualizador desde GitHub</h2>
          ) : (
            <h1 className="text-xl font-semibold tracking-tight">Actualizador desde GitHub</h1>
          )}
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Actualiza el sistema sin perder ni sobrescribir tu base de datos PostgreSQL ni archivos{' '}
            <code>.env</code> / <code>uploads/</code>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={checking || !config.repoUrl}
            onClick={() => void handleCheck()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Buscar actualizaciones
          </button>
          <button
            type="button"
            disabled={applying || !config.repoUrl}
            onClick={() => void handleApply()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <DownloadCloud className="h-3.5 w-3.5" />
            {applying ? 'Actualizando...' : 'Aplicar actualización'}
          </button>
        </div>
      </div>

      {checkResult && (
        <div
          className="rounded-xl border p-4 space-y-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: checkResult.hasUpdate ? 'var(--brand-primary)' : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
              {checkResult.hasUpdate
                ? `Nueva versión disponible: ${checkResult.latestVersion}`
                : 'Tu sistema ya está en la última versión'}
            </span>
            <span className="font-mono-tech" style={{ color: 'var(--text-muted)' }}>
              Actual: v{checkResult.currentVersion}
            </span>
          </div>
          {checkResult.changelog && (
            <pre
              className="text-xs font-mono-tech whitespace-pre-wrap rounded-lg p-3 border"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              {checkResult.changelog}
            </pre>
          )}
        </div>
      )}

      <form
        onSubmit={handleSaveConfig}
        className="rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <GitBranch className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          Repositorio y Estrategia ({config.hostingMode.toUpperCase()})
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">URL del repositorio GitHub</label>
            <input
              placeholder="https://github.com/tu-org/netcore-isp"
              value={config.repoUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, repoUrl: e.target.value }))}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Rama</label>
            <input
              value={config.branch}
              onChange={(e) => setConfig((prev) => ({ ...prev, branch: e.target.value }))}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Estrategia de actualización</label>
            <select
              value={config.strategy}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  strategy: e.target.value as 'release' | 'git_pull',
                }))
              }
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <option value="release">GitHub Release Precompilado (Recomendado cPanel)</option>
              <option value="git_pull">Git Pull + Build directo (VPS &gt;= 2GB RAM)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Token GitHub (PAT opcional para repos privados)
            </label>
            <input
              type="password"
              placeholder={config.hasGithubToken ? '•••••••• (cifrado guardado)' : 'ghp_...'}
              value={githubToken}
              onChange={(e) => setGithubToken(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 pt-1">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoBackupDb}
              onChange={(e) => setConfig((prev) => ({ ...prev, autoBackupDb: e.target.checked }))}
            />
            Crear backup automático <code>pg_dump</code> antes de actualizar
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={config.runMigrations}
              onChange={(e) => setConfig((prev) => ({ ...prev, runMigrations: e.target.checked }))}
            />
            Ejecutar migraciones aditivas (<code>prisma migrate deploy</code>; desmarcado = solo código)
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Guardando...' : 'Guardar configuración'}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Historial de Actualizaciones</h2>
        <GlobalDataTable
          columns={logColumns}
          data={logs}
          loading={loading}
          searchable={false}
          emptyTitle="Sin actualizaciones ejecutadas aún"
        />
      </section>
    </div>
  );
}
