import { useState, type FormEvent } from 'react';
import { Copy, ExternalLink, Link2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import { CHANNEL_META, type ChannelAccountItem, type ChannelProvider } from './types';

interface ChannelsOffCanvasProps {
  open: boolean;
  onClose: () => void;
  channels: ChannelAccountItem[];
  onRefresh: () => Promise<void>;
}

export function ChannelsOffCanvas({
  open,
  onClose,
  channels,
  onRefresh,
}: ChannelsOffCanvasProps) {
  const toast = useToast();
  const confirm = useConfirm();

  const [channel, setChannel] = useState<ChannelProvider>('WHATSAPP');
  const [label, setLabel] = useState('');
  const [phoneOrHandle, setPhoneOrHandle] = useState('');
  const [externalAccountId, setExternalAccountId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);

  const webhookUrl = `${window.location.origin}/admin/api/v1/webhooks/octuvia`;
  const waCount = channels.filter((c) => c.channel === 'WHATSAPP').length;

  const handleAddChannel = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/api/v1/inbox/channels', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          label,
          phoneOrHandle: phoneOrHandle || undefined,
          externalAccountId: externalAccountId || undefined,
          apiKey: apiKey || undefined,
        }),
      });
      toast.success('Canal conectado', `${label} agregado a tu bandeja omnicanal.`);
      setLabel('');
      setPhoneOrHandle('');
      setExternalAccountId('');
      setApiKey('');
      await onRefresh();
    } catch (err) {
      toast.error('Error agregando canal', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleConnectLink = async (acc: ChannelAccountItem) => {
    try {
      const res = await apiRequest<{ connectLink: { url?: string; connect_url?: string } }>(
        `/admin/api/v1/inbox/channels/${acc.id}/whatsapp-connect-link`,
        { method: 'POST' },
      );
      const url = res.connectLink.url ?? res.connectLink.connect_url;
      if (url) {
        window.open(url, '_blank', 'noreferrer');
        toast.success('Connect Link generado', 'Se abrió el asistente de conexión de Octuvia.');
      } else {
        toast.info('Connect Link creado');
      }
    } catch (err) {
      toast.error('Octuvia Connect Link', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSync = async (acc: ChannelAccountItem) => {
    try {
      const res = await apiRequest<{ accountsCount: number }>(
        `/admin/api/v1/inbox/channels/${acc.id}/sync-octuvia`,
        { method: 'POST' },
      );
      toast.success('Octuvia sincronizado', `${res.accountsCount} cuenta(s) detectada(s) en Octuvia.`);
    } catch (err) {
      toast.error('Error sincronizando', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = async (acc: ChannelAccountItem) => {
    const ok = await confirm({
      title: `¿Desconectar ${acc.label}?`,
      description: 'Se eliminarán las conversaciones locales vinculadas a esta cuenta.',
      confirmLabel: 'Eliminar cuenta',
      destructive: true,
    });
    if (!ok) return;
    await apiRequest(`/admin/api/v1/inbox/channels/${acc.id}`, { method: 'DELETE' });
    toast.info('Cuenta eliminada');
    await onRefresh();
  };

  return (
    <OffCanvas
      open={open}
      onClose={onClose}
      size="lg"
      title="Canales Omnicanal · Octuvia API"
      description="Conecta múltiples cuentas de WhatsApp (#1, #2, #3+), Facebook Messenger, Instagram y TikTok."
    >
      <div className="space-y-6">
        {/* Webhook URL & Docs Card */}
        <div
          className="rounded-xl border p-3.5 space-y-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">Webhook Octuvia (Entrada en tiempo real)</span>
            <a
              href="https://docs.octuvia.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
              style={{ color: 'var(--brand-primary)' }}
            >
              docs.octuvia.com
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <code
              className="flex-1 text-[11px] font-mono-tech px-2.5 py-1.5 rounded-lg border truncate"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              {webhookUrl}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(webhookUrl);
                toast.info('Webhook copiado');
              }}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              title="Copiar URL"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Add New Channel / Multi-WhatsApp Account Form */}
        <form
          onSubmit={handleAddChannel}
          className="rounded-xl border p-4 space-y-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
              Agregar cuenta o canal ({waCount} WhatsApp activo{waCount === 1 ? '' : 's'})
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                Canal
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as ChannelProvider)}
                className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <option value="WHATSAPP">WhatsApp (Cuenta #{waCount + 1})</option>
                <option value="FACEBOOK">Facebook Messenger</option>
                <option value="INSTAGRAM">Instagram DM</option>
                <option value="TIKTOK">TikTok Mensajes</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                Nombre interno
              </label>
              <input
                required
                placeholder={
                  channel === 'WHATSAPP'
                    ? `Ej. WhatsApp Soporte #${waCount + 1}`
                    : 'Ej. Instagram Oficial'
                }
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                Teléfono o @usuario
              </label>
              <input
                placeholder={channel === 'WHATSAPP' ? '+51 999 000 000' : '@mi_isp'}
                value={phoneOrHandle}
                onChange={(e) => setPhoneOrHandle(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                Octuvia Account ID (opcional)
              </label>
              <input
                placeholder="acc_01J8..."
                value={externalAccountId}
                onChange={(e) => setExternalAccountId(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                Octuvia API Key (cifrada AES-256-GCM)
              </label>
              <input
                type="password"
                placeholder="octuvia_live_..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-2 text-xs font-mono-tech outline-none"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              {saving ? 'Conectando...' : 'Agregar cuenta'}
            </button>
          </div>
        </form>

        {/* Connected Accounts List */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold">Cuentas Conectadas ({channels.length})</h3>
          {channels.length === 0 ? (
            <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
              Aún no has agregado cuentas de WhatsApp, Facebook, Instagram o TikTok.
            </p>
          ) : (
            channels.map((acc) => {
              const meta = CHANNEL_META[acc.channel];
              return (
                <div
                  key={acc.id}
                  className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                      style={{ backgroundColor: meta.color }}
                    >
                      {meta.short}
                      {acc.channel === 'WHATSAPP' ? acc.accountIndex : ''}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{acc.label}</p>
                      <p
                        className="text-[11px] font-mono-tech truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {acc.phoneOrHandle || meta.label} · {acc.conversationCount} chats
                        {acc.hasApiKey ? ' · API Key OK' : ' · Modo local'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {acc.channel === 'WHATSAPP' && acc.hasApiKey && (
                      <button
                        type="button"
                        onClick={() => void handleConnectLink(acc)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                        title="Generar Connect Link WhatsApp en Octuvia"
                      >
                        <Link2 className="h-3 w-3" />
                        QR/Link
                      </button>
                    )}
                    {acc.hasApiKey && (
                      <button
                        type="button"
                        onClick={() => void handleSync(acc)}
                        className="p-1.5 rounded-lg border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                        title="Verificar cuentas en Octuvia"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(acc)}
                      className="p-1.5 rounded-lg border cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
                      title="Eliminar cuenta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </OffCanvas>
  );
}
