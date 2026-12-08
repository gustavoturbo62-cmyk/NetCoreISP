import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  LayoutGrid,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Plug,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import { ChannelsOffCanvas } from './ChannelsOffCanvas';
import { ChatCustomerOffCanvas } from './ChatCustomerOffCanvas';
import {
  CHANNEL_META,
  QUICK_EMOJIS,
  type ChannelAccountItem,
  type ChannelProvider,
  type ConversationItem,
  type MessageItem,
  type QuickReplyItem,
} from './types';

export function InboxPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [channels, setChannels] = useState<ChannelAccountItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [quickReplies, setQuickReplies] = useState<QuickReplyItem[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  // Filters
  const [channelFilter, setChannelFilter] = useState<'ALL' | ChannelProvider>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // OffCanvas modals
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);

  // New Chat Form
  const [newChatChannelId, setNewChatChannelId] = useState('');
  const [newChatName, setNewChatName] = useState('');
  const [newChatHandle, setNewChatHandle] = useState('');
  const [newChatInitialMsg, setNewChatInitialMsg] = useState('');

  // Composer state
  const [composerText, setComposerText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageItem | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Native Buttons Builder & Quick Replies & Media
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);
  const [buttonsOpen, setButtonsOpen] = useState(false);
  const [nativeButtons, setNativeButtons] = useState<{ id: string; title: string }[]>([]);
  const [buttonDraftTitle, setButtonDraftTitle] = useState('');
  const [footerDraft, setFooterDraft] = useState('');
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaType, setMediaType] = useState<'IMAGE' | 'DOCUMENT'>('IMAGE');
  const [mediaUrl, setMediaUrl] = useState('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) ?? null,
    [conversations, selectedConvId],
  );

  const loadChannelsAndQuickReplies = useCallback(async () => {
    try {
      const [chRes, qrRes] = await Promise.all([
        apiRequest<{ channels: ChannelAccountItem[] }>('/admin/api/v1/inbox/channels'),
        apiRequest<{ quickReplies: QuickReplyItem[] }>('/admin/api/v1/inbox/quick-replies'),
      ]);
      setChannels(chRes.channels);
      setQuickReplies(qrRes.quickReplies);
      if (!newChatChannelId && chRes.channels[0]) {
        setNewChatChannelId(chRes.channels[0].id);
      }
    } catch (err) {
      toast.error('Error cargando canales', err instanceof Error ? err.message : 'Error');
    }
  }, [newChatChannelId, toast]);

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const params = new URLSearchParams();
      if (channelFilter !== 'ALL') params.set('channel', channelFilter);
      if (accountFilter !== 'ALL') params.set('channelAccountId', accountFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ conversations: ConversationItem[] }>(
        `/admin/api/v1/inbox/conversations?${params.toString()}`,
      );
      setConversations(res.conversations);
    } catch (err) {
      toast.error('Error cargando bandeja', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoadingConvs(false);
    }
  }, [accountFilter, channelFilter, search, toast]);

  const loadMessages = useCallback(
    async (convId: string) => {
      setLoadingMsgs(true);
      try {
        const res = await apiRequest<{ messages: MessageItem[] }>(
          `/admin/api/v1/inbox/conversations/${convId}/messages`,
        );
        setMessages(res.messages);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
        );
      } catch (err) {
        toast.error('Error cargando mensajes', err instanceof Error ? err.message : 'Error');
      } finally {
        setLoadingMsgs(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadChannelsAndQuickReplies();
  }, [loadChannelsAndQuickReplies]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedConvId) {
      void loadMessages(selectedConvId);
    } else {
      setMessages([]);
    }
  }, [selectedConvId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCreateChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChatChannelId) {
      toast.warning('Agrega un canal primero', 'Crea al menos una cuenta de WhatsApp o red social.');
      setChannelsOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ conversation: ConversationItem }>(
        '/admin/api/v1/inbox/conversations',
        {
          method: 'POST',
          body: JSON.stringify({
            channelAccountId: newChatChannelId,
            contactName: newChatName,
            contactHandle: newChatHandle,
            initialMessage: newChatInitialMsg || undefined,
          }),
        },
      );
      setNewChatName('');
      setNewChatHandle('');
      setNewChatInitialMsg('');
      setNewChatOpen(false);
      await loadConversations();
      setSelectedConvId(res.conversation.id);
      toast.success('Conversación iniciada');
    } catch (err) {
      toast.error('Error creando chat', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSendOrEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !composerText.trim() || sending) return;

    setSending(true);
    try {
      if (editingMsg) {
        const res = await apiRequest<{ message: MessageItem }>(
          `/admin/api/v1/inbox/messages/${editingMsg.id}`,
          {
            method: 'PUT',
            body: JSON.stringify({ body: composerText.trim() }),
          },
        );
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? res.message : m)));
        setEditingMsg(null);
        setComposerText('');
        toast.info('Mensaje editado');
      } else {
        const res = await apiRequest<{ message: MessageItem }>(
          `/admin/api/v1/inbox/conversations/${selectedConvId}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({
              type: mediaUrl ? mediaType : nativeButtons.length > 0 ? 'INTERACTIVE' : 'TEXT',
              body: composerText.trim(),
              mediaUrl: mediaUrl || undefined,
              replyToId: replyTo?.id ?? undefined,
              buttons: nativeButtons.length > 0 ? nativeButtons : undefined,
              footerText: footerDraft.trim() || undefined,
            }),
          },
        );
        setMessages((prev) => [...prev, res.message]);
        setComposerText('');
        setReplyTo(null);
        setNativeButtons([]);
        setFooterDraft('');
        setButtonsOpen(false);
        setMediaUrl('');
        setMediaOpen(false);
        void loadConversations();
      }
    } catch (err) {
      toast.error('Error enviando mensaje', err instanceof Error ? err.message : 'Error');
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (msg: MessageItem, emoji: string) => {
    setReactionPickerMsgId(null);
    try {
      const res = await apiRequest<{ message: MessageItem }>(
        `/admin/api/v1/inbox/messages/${msg.id}/reactions`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      );
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? res.message : m)));
    } catch (err) {
      toast.error('Error al reaccionar', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDeleteMessage = async (msg: MessageItem) => {
    const ok = await confirm({
      title: '¿Eliminar este mensaje?',
      description: 'Se marcará como eliminado en el hilo de conversación.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;
    const res = await apiRequest<{ message: MessageItem }>(
      `/admin/api/v1/inbox/messages/${msg.id}`,
      { method: 'DELETE' },
    );
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? res.message : m)));
    toast.info('Mensaje eliminado');
  };

  const applyQuickReply = (qr: QuickReplyItem) => {
    setComposerText(qr.body);
    if (qr.buttons && qr.buttons.length > 0) {
      setNativeButtons(qr.buttons.slice(0, 3));
      setButtonsOpen(true);
    }
    setQuickRepliesOpen(false);
  };

  const addNativeButton = () => {
    const clean = buttonDraftTitle.trim();
    if (!clean || nativeButtons.length >= 3) return;
    setNativeButtons((prev) => [...prev, { id: `btn_${Date.now()}`, title: clean.slice(0, 20) }]);
    setButtonDraftTitle('');
  };

  const msgMap = useMemo(() => {
    const map = new Map<string, MessageItem>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  const filteredChannelsForDropdown = useMemo(
    () =>
      channelFilter === 'ALL'
        ? channels
        : channels.filter((c) => c.channel === channelFilter),
    [channels, channelFilter],
  );

  return (
    <div
      className="h-[calc(100vh-2.6rem)] w-full rounded-2xl border overflow-hidden flex"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      {/* LEFT PANE: Conversations & Multi-Channel Sidebar */}
      <aside
        className={`${
          selectedConvId ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-88 flex-col border-r shrink-0`}
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
      >
        {/* Top Bar */}
        <div
          className="p-3 border-b space-y-2.5 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-semibold tracking-tight">Bandeja Omnicanal</h1>
              <p className="text-[10px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                Octuvia API · {channels.length} canal(es)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setChannelsOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                title="Configurar cuentas WhatsApp (#1, #2, #3+), FB, IG y TikTok"
              >
                <Plug className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                Canales
              </button>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
                title="Nuevo chat"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar chat o teléfono..."
              className="w-full rounded-lg border pl-8 pr-3 py-1.5 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>

          {/* Channel Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(['ALL', 'WHATSAPP', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK'] as const).map((ch) => {
              const active = channelFilter === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setChannelFilter(ch);
                    setAccountFilter('ALL');
                  }}
                  className="px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer shrink-0 transition-colors"
                  style={{
                    backgroundColor: active
                      ? ch === 'ALL'
                        ? 'var(--brand-primary)'
                        : CHANNEL_META[ch].color
                      : 'var(--bg-canvas)',
                    color: active ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                >
                  {ch === 'ALL' ? 'Todos' : CHANNEL_META[ch].label}
                </button>
              );
            })}
          </div>

          {/* Multi-Account Selector (WA #1, WA #2, WA #3+ ...) */}
          {filteredChannelsForDropdown.length > 1 && (
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-[11px] outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <option value="ALL">Todas las cuentas ({filteredChannelsForDropdown.length})</option>
              {filteredChannelsForDropdown.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.label} ({acc.phoneOrHandle || CHANNEL_META[acc.channel].short})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConvs ? (
            <div className="space-y-2 p-1">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl animate-pulse"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2.5">
              <p className="text-xs font-medium">Sin conversaciones aún</p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {channels.length === 0
                  ? 'Conecta tu primera cuenta de WhatsApp, Facebook, Instagram o TikTok.'
                  : 'Inicia un chat o espera mensajes entrantes desde el webhook de Octuvia.'}
              </p>
              <button
                type="button"
                onClick={() => (channels.length === 0 ? setChannelsOpen(true) : setNewChatOpen(true))}
                className="px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                {channels.length === 0 ? 'Conectar primer canal' : 'Nuevo chat'}
              </button>
            </div>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === selectedConvId;
              const meta = CHANNEL_META[conv.channelAccount.channel];
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className="w-full text-left rounded-xl p-2.5 flex items-start gap-2.5 transition-colors cursor-pointer border"
                  style={{
                    backgroundColor: active
                      ? 'color-mix(in srgb, var(--brand-primary) 10%, var(--bg-canvas))'
                      : 'transparent',
                    borderColor: active ? 'var(--brand-primary)' : 'transparent',
                  }}
                >
                  <div className="relative shrink-0">
                    <div
                      className="h-10 w-10 rounded-full flex items-center justify-center text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {conv.contactName.slice(0, 2).toUpperCase()}
                    </div>
                    <span
                      className="absolute -bottom-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full text-[8px] font-bold text-white flex items-center justify-center"
                      style={{ backgroundColor: meta.color }}
                    >
                      {meta.short}
                      {conv.channelAccount.channel === 'WHATSAPP'
                        ? conv.channelAccount.accountIndex
                        : ''}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs font-semibold truncate">{conv.contactName}</p>
                      <span
                        className="text-[10px] font-mono-tech shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {new Date(conv.lastMessageAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {conv.lastMessagePreview || conv.contactHandle}
                    </p>
                    <div className="flex items-center justify-between gap-1 mt-1">
                      <span
                        className="text-[10px] truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {conv.channelAccount.label}
                        {conv.customer ? ` · ${conv.customer.code}` : ''}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span
                          className="h-4 min-w-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
                          style={{
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--brand-primary-foreground)',
                          }}
                        >
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* CENTER PANE: Active Chat Thread */}
      <section
        className={`${
          selectedConvId ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col min-w-0 h-full`}
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        {!selectedConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5">
            <div
              className="h-12 w-12 rounded-2xl flex items-center justify-center"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
                color: 'var(--brand-primary)',
              }}
            >
              <MessageSquarePlus className="h-6 w-6" />
            </div>
            <h2 className="text-sm font-semibold">Selecciona una conversación</h2>
            <p className="text-xs max-w-sm" style={{ color: 'var(--text-muted)' }}>
              Responde mensajes de WhatsApp (múltiples líneas), Facebook, Instagram y TikTok con
              reacciones, botones nativos, respuestas rápidas y ficha ISP integrada.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <header
              className="h-14 px-4 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedConvId(null)}
                  className="md:hidden p-1.5 rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs sm:text-sm font-semibold truncate">
                      {selectedConv.contactName}
                    </h2>
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white shrink-0"
                      style={{
                        backgroundColor: CHANNEL_META[selectedConv.channelAccount.channel].color,
                      }}
                    >
                      {selectedConv.channelAccount.label}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
                    {selectedConv.contactHandle}
                    {selectedConv.customer ? ` · Cliente ${selectedConv.customer.code}` : ' · Sin vincular'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCustomerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer shrink-0"
                style={{
                  borderColor: selectedConv.customer ? 'var(--brand-accent)' : 'var(--brand-primary)',
                  backgroundColor: selectedConv.customer
                    ? 'color-mix(in srgb, var(--brand-accent) 12%, transparent)'
                    : 'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
                  color: selectedConv.customer ? 'var(--brand-accent)' : 'var(--brand-primary)',
                }}
              >
                {selectedConv.customer ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Cliente y Pagos</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Registrar Cliente</span>
                  </>
                )}
              </button>
            </header>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {loadingMsgs ? (
                <div className="text-center text-xs py-8" style={{ color: 'var(--text-muted)' }}>
                  Cargando mensajes...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center text-xs py-10" style={{ color: 'var(--text-muted)' }}>
                  Aún no hay mensajes en este chat. Escribe abajo o usa <code>/</code> para
                  respuestas rápidas.
                </div>
              ) : (
                messages.map((msg) => {
                  const isOut = msg.direction === 'OUTBOUND';
                  const quoted = msg.replyToId ? msgMap.get(msg.replyToId) : null;
                  const reactions = Array.isArray(msg.reactions) ? msg.reactions : [];
                  const buttons = msg.interactivePayload?.buttons ?? [];

                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                    >
                      <div className="relative max-w-[85%] sm:max-w-[70%]">
                        {/* Hover Action Bar (React, Reply, Edit, Delete) */}
                        {!msg.isDeleted && (
                          <div
                            className={`absolute -top-7 ${
                              isOut ? 'right-0' : 'left-0'
                            } opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 rounded-lg border px-1 py-0.5 shadow-sm z-10`}
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                              }
                              className="p-1 rounded hover:opacity-75 cursor-pointer"
                              title="Reaccionar"
                            >
                              <Smile className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsg(null);
                                setReplyTo(msg);
                              }}
                              className="p-1 rounded hover:opacity-75 cursor-pointer"
                              title="Responder"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                            {isOut && msg.type === 'TEXT' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTo(null);
                                  setEditingMsg(msg);
                                  setComposerText(msg.body);
                                }}
                                className="p-1 rounded hover:opacity-75 cursor-pointer"
                                title="Editar mensaje"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isOut && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMessage(msg)}
                                className="p-1 rounded hover:opacity-75 cursor-pointer"
                                style={{ color: 'var(--brand-danger)' }}
                                title="Eliminar mensaje"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Emoji Picker Popover */}
                        {reactionPickerMsgId === msg.id && (
                          <div
                            className={`absolute -top-11 ${
                              isOut ? 'right-0' : 'left-0'
                            } flex items-center gap-1 rounded-full border px-2 py-1 shadow-lg z-20`}
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {QUICK_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleReact(msg, emoji)}
                                className="text-sm hover:scale-125 transition-transform cursor-pointer px-0.5"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Message Bubble */}
                        <div
                          className="rounded-2xl px-3.5 py-2.5 border shadow-2xs space-y-1.5"
                          style={{
                            backgroundColor: isOut ? 'var(--brand-primary)' : 'var(--bg-surface)',
                            color: isOut ? 'var(--brand-primary-foreground)' : 'var(--text-primary)',
                            borderColor: isOut ? 'transparent' : 'var(--border-subtle)',
                          }}
                        >
                          {/* Quoted Reply Block */}
                          {quoted && (
                            <div
                              className="rounded-lg px-2.5 py-1.5 text-[11px] border-l-2"
                              style={{
                                backgroundColor: isOut
                                  ? 'rgba(0,0,0,0.16)'
                                  : 'var(--bg-canvas)',
                                borderLeftColor: isOut ? '#FFFFFF' : 'var(--brand-primary)',
                              }}
                            >
                              <div className="font-semibold opacity-90">
                                {quoted.direction === 'OUTBOUND' ? 'Tú' : selectedConv.contactName}
                              </div>
                              <div className="truncate opacity-80">{quoted.body}</div>
                            </div>
                          )}

                          {/* Media Preview */}
                          {msg.mediaUrl && !msg.isDeleted && (
                            msg.type === 'IMAGE' ? (
                              <img
                                src={msg.mediaUrl}
                                alt="Adjunto"
                                className="rounded-lg max-h-52 object-cover"
                              />
                            ) : (
                              <a
                                href={msg.mediaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs underline"
                              >
                                <Paperclip className="h-3.5 w-3.5" />
                                Ver documento adjunto
                              </a>
                            )
                          )}

                          {/* Body */}
                          <p
                            className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${
                              msg.isDeleted ? 'italic opacity-70' : ''
                            }`}
                          >
                            {msg.body}
                          </p>

                          {/* Interactive Native Buttons */}
                          {buttons.length > 0 && !msg.isDeleted && (
                            <div className="pt-1.5 space-y-1">
                              {msg.interactivePayload?.footer && (
                                <p className="text-[10px] opacity-75">
                                  {msg.interactivePayload.footer}
                                </p>
                              )}
                              <div className="flex flex-wrap gap-1.5">
                                {buttons.map((btn) => (
                                  <span
                                    key={btn.id}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium border"
                                    style={{
                                      backgroundColor: isOut
                                        ? 'rgba(255,255,255,0.16)'
                                        : 'var(--bg-canvas)',
                                      borderColor: isOut
                                        ? 'rgba(255,255,255,0.28)'
                                        : 'var(--border-subtle)',
                                    }}
                                  >
                                    {btn.title}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Timestamp + Edited + WhatsApp Ticks */}
                          <div className="flex items-center justify-end gap-1 text-[10px] opacity-75">
                            {msg.isEdited && <span>editado ·</span>}
                            <span className="font-mono-tech">
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isOut &&
                              (msg.status === 'READ' || msg.status === 'DELIVERED' ? (
                                <CheckCheck className="h-3 w-3" />
                              ) : (
                                <Check className="h-3 w-3" />
                              ))}
                          </div>
                        </div>

                        {/* Reactions Chips */}
                        {reactions.length > 0 && (
                          <div
                            className={`flex flex-wrap gap-1 mt-1 ${
                              isOut ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {reactions.map((r, i) => (
                              <button
                                key={`${r.emoji}-${i}`}
                                type="button"
                                onClick={() => void handleReact(msg, r.emoji)}
                                className="px-1.5 py-0.5 rounded-full border text-xs shadow-2xs cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              >
                                {r.emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Area */}
            <div
              className="border-t p-3 space-y-2 shrink-0 relative"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              {/* Reply / Edit Banner */}
              {(replyTo || editingMsg) && (
                <div
                  className="rounded-lg border px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                  style={{
                    borderColor: 'var(--brand-primary)',
                    backgroundColor: 'color-mix(in srgb, var(--brand-primary) 8%, var(--bg-canvas))',
                  }}
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[11px]" style={{ color: 'var(--brand-primary)' }}>
                      {editingMsg ? 'Editando mensaje' : 'Respondiendo a mensaje'}
                    </span>
                    <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {(editingMsg ?? replyTo)?.body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      if (editingMsg) setComposerText('');
                    }}
                    className="p-1 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Quick Replies Popover */}
              {quickRepliesOpen && (
                <div
                  className="rounded-xl border p-2.5 space-y-1.5 max-h-48 overflow-y-auto"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold">Respuestas Rápidas ISP</span>
                    <button
                      type="button"
                      onClick={() => setQuickRepliesOpen(false)}
                      className="cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {quickReplies.map((qr) => (
                    <button
                      key={qr.id}
                      type="button"
                      onClick={() => applyQuickReply(qr)}
                      className="w-full text-left rounded-lg p-2 border cursor-pointer hover:opacity-90"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{qr.title}</span>
                        <span
                          className="text-[10px] font-mono-tech px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
                            color: 'var(--brand-primary)',
                          }}
                        >
                          {qr.shortcut}
                        </span>
                      </div>
                      <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {qr.body}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {/* Native Buttons Builder */}
              {buttonsOpen && (
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold">
                      Botones Nativos WhatsApp / Octuvia (máx. 3)
                    </span>
                    <button
                      type="button"
                      onClick={() => setButtonsOpen(false)}
                      className="cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {nativeButtons.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium"
                        style={{
                          borderColor: 'var(--brand-primary)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      >
                        {b.title}
                        <button
                          type="button"
                          onClick={() =>
                            setNativeButtons((prev) => prev.filter((item) => item.id !== b.id))
                          }
                          className="cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      maxLength={20}
                      placeholder="Texto del botón (ej. Ya pagué)"
                      value={buttonDraftTitle}
                      onChange={(e) => setButtonDraftTitle(e.target.value)}
                      className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    />
                    <button
                      type="button"
                      disabled={nativeButtons.length >= 3 || !buttonDraftTitle.trim()}
                      onClick={addNativeButton}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-40"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      Agregar
                    </button>
                  </div>
                  <input
                    maxLength={60}
                    placeholder="Pie de mensaje opcional (ej. NetCore ISP Soporte)"
                    value={footerDraft}
                    onChange={(e) => setFooterDraft(e.target.value)}
                    className="w-full rounded-lg border px-2.5 py-1 text-[11px] outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  />
                </div>
              )}

              {/* Media Attachment Bar */}
              {mediaOpen && (
                <div
                  className="rounded-xl border p-2.5 flex flex-col sm:flex-row gap-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as 'IMAGE' | 'DOCUMENT')}
                    className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <option value="IMAGE">Imagen</option>
                    <option value="DOCUMENT">Documento / PDF</option>
                  </select>
                  <input
                    type="url"
                    placeholder="URL pública del archivo o imagen (https://...)"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMediaUrl('');
                      setMediaOpen(false);
                    }}
                    className="px-2 text-xs cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Quitar
                  </button>
                </div>
              )}

              {/* Input Row */}
              <form onSubmit={handleSendOrEdit} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuickRepliesOpen((prev) => !prev)}
                  className="p-2 rounded-lg border cursor-pointer shrink-0"
                  style={{
                    borderColor: quickRepliesOpen ? 'var(--brand-primary)' : 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                  title="Respuestas rápidas (/)"
                >
                  <Zap className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                </button>
                <button
                  type="button"
                  onClick={() => setButtonsOpen((prev) => !prev)}
                  className="p-2 rounded-lg border cursor-pointer shrink-0"
                  style={{
                    borderColor:
                      buttonsOpen || nativeButtons.length > 0
                        ? 'var(--brand-primary)'
                        : 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                  title="Botones nativos interactivos"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMediaOpen((prev) => !prev)}
                  className="p-2 rounded-lg border cursor-pointer shrink-0"
                  style={{
                    borderColor: mediaOpen || mediaUrl ? 'var(--brand-primary)' : 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                  title="Adjuntar imagen o PDF"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <input
                  value={composerText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setComposerText(val);
                    if (val === '/') setQuickRepliesOpen(true);
                  }}
                  placeholder="Escribe un mensaje o / para respuestas rápidas..."
                  className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />

                <button
                  type="submit"
                  disabled={sending || !composerText.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--brand-primary-foreground)',
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{editingMsg ? 'Guardar' : 'Enviar'}</span>
                </button>
              </form>
            </div>
          </>
        )}
      </section>

      {/* OffCanvas 1: Multi-Channel Octuvia Accounts */}
      <ChannelsOffCanvas
        open={channelsOpen}
        onClose={() => setChannelsOpen(false)}
        channels={channels}
        onRefresh={loadChannelsAndQuickReplies}
      />

      {/* OffCanvas 2: Customer Registration & Payment History per Chat */}
      <ChatCustomerOffCanvas
        open={customerOpen}
        onClose={() => setCustomerOpen(false)}
        conversation={selectedConv}
        onLinked={loadConversations}
        onInsertMessage={(text) => setComposerText(text)}
      />

      {/* OffCanvas 3: Start New Chat */}
      <OffCanvas
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="Nueva Conversación"
        description="Inicia un chat desde cualquiera de tus cuentas de WhatsApp, Facebook, Instagram o TikTok."
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewChatOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="new-chat-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              Iniciar chat
            </button>
          </>
        }
      >
        <form id="new-chat-form" onSubmit={handleCreateChat} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Cuenta / Canal de salida</label>
            <select
              required
              value={newChatChannelId}
              onChange={(e) => setNewChatChannelId(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <option value="">Seleccionar canal...</option>
              {channels.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.label} ({CHANNEL_META[acc.channel].label})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nombre del contacto</label>
            <input
              required
              placeholder="Ej. Luis Mendoza"
              value={newChatName}
              onChange={(e) => setNewChatName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Teléfono o @usuario</label>
            <input
              required
              placeholder="+51 987 654 321 o @usuario"
              value={newChatHandle}
              onChange={(e) => setNewChatHandle(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Primer mensaje (opcional)</label>
            <textarea
              rows={3}
              placeholder="Hola, te escribimos de soporte NetCore ISP..."
              value={newChatInitialMsg}
              onChange={(e) => setNewChatInitialMsg(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
        </form>
      </OffCanvas>
    </div>
  );
}
