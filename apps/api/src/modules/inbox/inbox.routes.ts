import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requireTenant } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { decryptSecret, encryptSecret } from '../../utils/crypto.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';
import { OctuviaClient } from './octuvia.client.js';

const inboxRouter = Router();
inboxRouter.use(requireAuth, requireTenant);

const DEFAULT_QUICK_REPLIES = [
  {
    shortcut: '/pago',
    title: 'Datos de pago y cuentas',
    body: 'Hola 👋 Puedes realizar tu pago por transferencia o Yape/Plin y enviarnos tu comprobante por este medio para reconexión inmediata.',
    buttons: [
      { id: 'btn_paid', title: 'Ya pagué' },
      { id: 'btn_invoice', title: 'Ver mi factura' },
    ],
  },
  {
    shortcut: '/saldo',
    title: 'Consulta de estado de cuenta',
    body: 'Con gusto reviso tu estado de cuenta. Por favor compárteme tu DNI o código de abonado (ej. CLI-0001).',
    buttons: null,
  },
  {
    shortcut: '/soporte',
    title: 'Diagnóstico técnico rápido',
    body: 'Para ayudarte con tu conexión, indícanos si la luz LOS de tu router/ONT está en rojo o parpadeando, y reinicia el equipo 30 segundos.',
    buttons: [
      { id: 'btn_los_red', title: 'Luz LOS roja' },
      { id: 'btn_slow', title: 'Internet lento' },
      { id: 'btn_ok', title: 'Ya volvió' },
    ],
  },
  {
    shortcut: '/reconexion',
    title: 'Confirmación de reconexión',
    body: '✅ ¡Pago verificado! Tu servicio de internet ha sido reconectado automáticamente. Reinicia tu router si aún no navegas.',
    buttons: null,
  },
];

// ============================================================================
// CHANNELS (WhatsApp #1/#2/#3+, Facebook, Instagram, TikTok via Octuvia)
// ============================================================================

const createChannelSchema = z.object({
  channel: z.enum(['WHATSAPP', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK']),
  label: z.string().trim().min(2).max(100),
  phoneOrHandle: z.string().trim().max(120).optional().nullable(),
  externalAccountId: z.string().trim().max(120).optional().nullable(),
  apiBaseUrl: z.string().trim().url().default('https://api.octuvia.com/v1'),
  apiKey: z.string().trim().optional().nullable(),
  webhookSecret: z.string().trim().optional().nullable(),
});

inboxRouter.get(
  '/channels',
  asyncHandler(async (req, res) => {
    const channels = await prisma.messagingChannelAccount.findMany({
      where: { tenantId: req.tenantId! },
      include: { _count: { select: { conversations: true } } },
      orderBy: [{ channel: 'asc' }, { accountIndex: 'asc' }],
    });

    sendSuccess(res, {
      channels: channels.map((c) => ({
        id: c.id,
        channel: c.channel,
        label: c.label,
        accountIndex: c.accountIndex,
        externalAccountId: c.externalAccountId,
        phoneOrHandle: c.phoneOrHandle,
        apiBaseUrl: c.apiBaseUrl,
        hasApiKey: Boolean(c.apiKeyEnc),
        status: c.status,
        isActive: c.isActive,
        conversationCount: c._count.conversations,
      })),
    });
  }),
);

inboxRouter.post(
  '/channels',
  asyncHandler(async (req, res) => {
    const body = createChannelSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const existingCount = await prisma.messagingChannelAccount.count({
      where: { tenantId, channel: body.channel },
    });

    const channel = await prisma.messagingChannelAccount.create({
      data: {
        tenantId,
        channel: body.channel,
        label: body.label,
        accountIndex: existingCount + 1,
        phoneOrHandle: body.phoneOrHandle || null,
        externalAccountId: body.externalAccountId || null,
        apiBaseUrl: body.apiBaseUrl,
        apiKeyEnc: body.apiKey ? encryptSecret(body.apiKey) : null,
        webhookSecretEnc: body.webhookSecret ? encryptSecret(body.webhookSecret) : null,
        status: 'CONNECTED',
      },
    });

    await recordAudit({
      tenantId,
      userId: req.auth!.sub,
      action: 'inbox.channel.created',
      entity: 'MessagingChannelAccount',
      entityId: channel.id,
      metadata: { channel: channel.channel, accountIndex: channel.accountIndex },
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        channel: {
          id: channel.id,
          channel: channel.channel,
          label: channel.label,
          accountIndex: channel.accountIndex,
          phoneOrHandle: channel.phoneOrHandle,
          externalAccountId: channel.externalAccountId,
          hasApiKey: Boolean(channel.apiKeyEnc),
          status: channel.status,
        },
      },
      201,
    );
  }),
);

inboxRouter.post(
  '/channels/:id/whatsapp-connect-link',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const channel = await prisma.messagingChannelAccount.findFirst({
      where: { id, tenantId: req.tenantId! },
    });
    if (!channel) throw new AppError(404, 'NOT_FOUND', 'Canal no encontrado');
    if (!channel.apiKeyEnc) {
      throw new AppError(
        400,
        'API_KEY_REQUIRED',
        'Configura primero tu API Key de Octuvia (octuvia_live_...) en este canal.',
      );
    }

    const client = new OctuviaClient({
      baseUrl: channel.apiBaseUrl,
      apiKey: decryptSecret(channel.apiKeyEnc),
    });

    const link = await client.createWhatsAppConnectLink({
      reference: channel.id,
      locale: 'es',
    });

    sendSuccess(res, { connectLink: link });
  }),
);

inboxRouter.post(
  '/channels/:id/sync-octuvia',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const channel = await prisma.messagingChannelAccount.findFirst({
      where: { id, tenantId: req.tenantId! },
    });
    if (!channel) throw new AppError(404, 'NOT_FOUND', 'Canal no encontrado');
    if (!channel.apiKeyEnc) {
      throw new AppError(400, 'API_KEY_REQUIRED', 'Este canal no tiene API Key de Octuvia');
    }

    const client = new OctuviaClient({
      baseUrl: channel.apiBaseUrl,
      apiKey: decryptSecret(channel.apiKeyEnc),
    });

    const result = await client.listAccounts();
    const accounts = (result.data ?? result.accounts ?? []) as Record<string, unknown>[];
    sendSuccess(res, { accountsCount: accounts.length, accounts });
  }),
);

inboxRouter.delete(
  '/channels/:id',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.messagingChannelAccount.deleteMany({ where: { id, tenantId: req.tenantId! } });
    sendSuccess(res, { deletedId: id });
  }),
);

// ============================================================================
// CONVERSATIONS
// ============================================================================

const createConversationSchema = z.object({
  channelAccountId: z.string().min(1),
  contactName: z.string().trim().min(1).max(140),
  contactHandle: z.string().trim().min(2).max(120),
  customerId: z.string().optional().nullable(),
  initialMessage: z.string().trim().max(2000).optional(),
});

inboxRouter.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const tenantId = req.tenantId!;
    const channel = req.query.channel ? String(req.query.channel) : undefined;
    const channelAccountId = req.query.channelAccountId
      ? String(req.query.channelAccountId)
      : undefined;
    const search = String(req.query.search || '').trim();

    const conversations = await prisma.omnichannelConversation.findMany({
      where: {
        tenantId,
        ...(channelAccountId ? { channelAccountId } : {}),
        ...(channel && ['WHATSAPP', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK'].includes(channel)
          ? { channelAccount: { channel: channel as 'WHATSAPP' | 'FACEBOOK' | 'INSTAGRAM' | 'TIKTOK' } }
          : {}),
        ...(search
          ? {
              OR: [
                { contactName: { contains: search, mode: 'insensitive' } },
                { contactHandle: { contains: search, mode: 'insensitive' } },
                { lastMessagePreview: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        channelAccount: {
          select: { id: true, channel: true, label: true, accountIndex: true, phoneOrHandle: true },
        },
        customer: {
          select: { id: true, code: true, fullName: true },
        },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
    });

    sendSuccess(res, { conversations });
  }),
);

inboxRouter.post(
  '/conversations',
  asyncHandler(async (req, res) => {
    const body = createConversationSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const channel = await prisma.messagingChannelAccount.findFirst({
      where: { id: body.channelAccountId, tenantId },
    });
    if (!channel) throw new AppError(404, 'CHANNEL_NOT_FOUND', 'Canal no encontrado');

    const conversation = await prisma.omnichannelConversation.create({
      data: {
        tenantId,
        channelAccountId: channel.id,
        contactName: body.contactName,
        contactHandle: body.contactHandle,
        customerId: body.customerId || null,
        lastMessagePreview: body.initialMessage || 'Conversación iniciada',
        lastMessageAt: new Date(),
        ...(body.initialMessage
          ? {
              messages: {
                create: {
                  tenantId,
                  direction: 'OUTBOUND',
                  senderName: req.auth!.email,
                  type: 'TEXT',
                  body: body.initialMessage,
                  status: 'SENT',
                },
              },
            }
          : {}),
      },
      include: {
        channelAccount: {
          select: { id: true, channel: true, label: true, accountIndex: true, phoneOrHandle: true },
        },
        customer: { select: { id: true, code: true, fullName: true } },
      },
    });

    sendSuccess(res, { conversation }, 201);
  }),
);

inboxRouter.patch(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const body = z
      .object({
        customerId: z.string().nullable().optional(),
        status: z.enum(['OPEN', 'RESOLVED', 'SNOOZED']).optional(),
        markRead: z.boolean().optional(),
      })
      .parse(req.body);

    const existing = await prisma.omnichannelConversation.findFirst({
      where: { id, tenantId: req.tenantId! },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Conversación no encontrada');

    const updated = await prisma.omnichannelConversation.update({
      where: { id: existing.id },
      data: {
        ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.markRead ? { unreadCount: 0 } : {}),
      },
      include: {
        channelAccount: {
          select: { id: true, channel: true, label: true, accountIndex: true },
        },
        customer: { select: { id: true, code: true, fullName: true } },
      },
    });

    sendSuccess(res, { conversation: updated });
  }),
);

// Customer ISP Profile + Payment History inside Chat OffCanvas
inboxRouter.get(
  '/conversations/:id/customer-context',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const tenantId = req.tenantId!;

    const conv = await prisma.omnichannelConversation.findFirst({
      where: { id, tenantId },
    });
    if (!conv) throw new AppError(404, 'NOT_FOUND', 'Conversación no encontrada');

    if (!conv.customerId) {
      sendSuccess(res, { customer: null });
      return;
    }

    const customer = await prisma.customer.findFirst({
      where: { id: conv.customerId, tenantId },
      include: {
        services: {
          include: {
            internetPlan: true,
            routerNode: { select: { id: true, name: true, host: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        invoices: {
          include: { payments: true },
          orderBy: { createdAt: 'desc' },
          take: 12,
        },
      },
    });

    sendSuccess(res, { customer });
  }),
);

// ============================================================================
// MESSAGES (Send, Reply, Native Buttons, Media, Edit, Delete, Reactions)
// ============================================================================

const sendMessageSchema = z.object({
  type: z.enum(['TEXT', 'IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO', 'INTERACTIVE', 'TEMPLATE']).default('TEXT'),
  body: z.string().trim().min(1).max(4000),
  mediaUrl: z.string().trim().url().optional().nullable(),
  replyToId: z.string().optional().nullable(),
  buttons: z
    .array(z.object({ id: z.string().min(1), title: z.string().trim().min(1).max(20) }))
    .max(3)
    .optional(),
  footerText: z.string().trim().max(60).optional(),
});

inboxRouter.get(
  '/conversations/:id/messages',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const tenantId = req.tenantId!;

    const messages = await prisma.omnichannelMessage.findMany({
      where: { conversationId: id, tenantId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    await prisma.omnichannelConversation.updateMany({
      where: { id, tenantId, unreadCount: { gt: 0 } },
      data: { unreadCount: 0 },
    });

    sendSuccess(res, { messages });
  }),
);

inboxRouter.post(
  '/conversations/:id/messages',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const body = sendMessageSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const conv = await prisma.omnichannelConversation.findFirst({
      where: { id, tenantId },
      include: { channelAccount: true },
    });
    if (!conv) throw new AppError(404, 'NOT_FOUND', 'Conversación no encontrada');

    const effectiveType = body.buttons && body.buttons.length > 0 ? 'INTERACTIVE' : body.type;
    const interactivePayload =
      body.buttons && body.buttons.length > 0
        ? {
            type: 'button',
            buttons: body.buttons,
            footer: body.footerText || null,
          }
        : undefined;

    let externalMessageId: string | null = null;
    let deliveryStatus: 'SENT' | 'DELIVERED' | 'FAILED' = 'SENT';

    // Dispatch to live Octuvia API if API Key & external conversation/account ID are configured
    if (conv.channelAccount.apiKeyEnc && (conv.externalConvId || conv.channelAccount.externalAccountId)) {
      try {
        const client = new OctuviaClient({
          baseUrl: conv.channelAccount.apiBaseUrl,
          apiKey: decryptSecret(conv.channelAccount.apiKeyEnc),
        });

        let replyToExt: string | undefined;
        if (body.replyToId) {
          const refMsg = await prisma.omnichannelMessage.findUnique({
            where: { id: body.replyToId },
            select: { externalMessageId: true },
          });
          replyToExt = refMsg?.externalMessageId ?? undefined;
        }

        if (conv.externalConvId) {
          const octuviaRes = await client.sendConversationMessage(conv.externalConvId, {
            type: effectiveType.toLowerCase() as 'text' | 'interactive' | 'image' | 'document',
            ...(effectiveType === 'INTERACTIVE' && body.buttons
              ? {
                  interactive: {
                    type: 'button',
                    body: { text: body.body },
                    ...(body.footerText ? { footer: { text: body.footerText } } : {}),
                    action: {
                      buttons: body.buttons.map((b) => ({
                        type: 'reply',
                        reply: { id: b.id, title: b.title },
                      })),
                    },
                  },
                }
              : effectiveType === 'IMAGE' || effectiveType === 'DOCUMENT'
                ? { media: { url: body.mediaUrl || '', caption: body.body } }
                : { text: { body: body.body } }),
            ...(replyToExt ? { reply_to: replyToExt } : {}),
          });
          externalMessageId = octuviaRes.id ?? octuviaRes.message_id ?? octuviaRes.data?.id ?? null;
          deliveryStatus = 'DELIVERED';
        }
      } catch {
        // Keep local message persisted even if remote Octuvia sandbox rejects test IDs
        deliveryStatus = 'SENT';
      }
    }

    const message = await prisma.omnichannelMessage.create({
      data: {
        tenantId,
        conversationId: conv.id,
        externalMessageId,
        direction: 'OUTBOUND',
        senderName: req.auth!.email,
        type: effectiveType,
        body: body.body,
        mediaUrl: body.mediaUrl || null,
        interactivePayload: interactivePayload ? (interactivePayload as object) : undefined,
        replyToId: body.replyToId || null,
        status: deliveryStatus,
      },
    });

    await prisma.omnichannelConversation.update({
      where: { id: conv.id },
      data: {
        lastMessagePreview: body.body.slice(0, 120),
        lastMessageAt: new Date(),
      },
    });

    sendSuccess(res, { message }, 201);
  }),
);

inboxRouter.put(
  '/messages/:messageId',
  asyncHandler(async (req, res) => {
    const messageId = getParam(req.params.messageId, 'messageId');
    const { body } = z.object({ body: z.string().trim().min(1).max(4000) }).parse(req.body);

    const existing = await prisma.omnichannelMessage.findFirst({
      where: { id: messageId, tenantId: req.tenantId! },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Mensaje no encontrado');
    if (existing.isDeleted) {
      throw new AppError(400, 'MESSAGE_DELETED', 'No se puede editar un mensaje eliminado');
    }

    const message = await prisma.omnichannelMessage.update({
      where: { id: existing.id },
      data: { body, isEdited: true, editedAt: new Date() },
    });

    sendSuccess(res, { message });
  }),
);

inboxRouter.delete(
  '/messages/:messageId',
  asyncHandler(async (req, res) => {
    const messageId = getParam(req.params.messageId, 'messageId');
    const existing = await prisma.omnichannelMessage.findFirst({
      where: { id: messageId, tenantId: req.tenantId! },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Mensaje no encontrado');

    const message = await prisma.omnichannelMessage.update({
      where: { id: existing.id },
      data: {
        body: 'Este mensaje fue eliminado',
        isDeleted: true,
        interactivePayload: undefined,
        mediaUrl: null,
      },
    });

    sendSuccess(res, { message });
  }),
);

inboxRouter.post(
  '/messages/:messageId/reactions',
  asyncHandler(async (req, res) => {
    const messageId = getParam(req.params.messageId, 'messageId');
    const { emoji } = z.object({ emoji: z.string().trim().min(1).max(16) }).parse(req.body);

    const existing = await prisma.omnichannelMessage.findFirst({
      where: { id: messageId, tenantId: req.tenantId! },
      include: { conversation: { include: { channelAccount: true } } },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Mensaje no encontrado');

    if (existing.externalMessageId && existing.conversation.channelAccount.apiKeyEnc) {
      try {
        const client = new OctuviaClient({
          baseUrl: existing.conversation.channelAccount.apiBaseUrl,
          apiKey: decryptSecret(existing.conversation.channelAccount.apiKeyEnc),
        });
        await client.addReaction(existing.externalMessageId, emoji);
      } catch {
        // Non-blocking remote reaction sync
      }
    }

    const currentReactions = Array.isArray(existing.reactions)
      ? (existing.reactions as { emoji: string; by: string }[])
      : [];
    const actor = req.auth!.email;
    const filtered = currentReactions.filter((r) => r.by !== actor);
    const alreadySame = currentReactions.some((r) => r.by === actor && r.emoji === emoji);
    const nextReactions = alreadySame ? filtered : [...filtered, { emoji, by: actor }];

    const message = await prisma.omnichannelMessage.update({
      where: { id: existing.id },
      data: { reactions: nextReactions as object },
    });

    sendSuccess(res, { message });
  }),
);

// ============================================================================
// QUICK REPLIES (/pago, /saldo, /soporte, etc.)
// ============================================================================

inboxRouter.get(
  '/quick-replies',
  asyncHandler(async (req, res) => {
    const tenantId = req.tenantId!;
    let templates = await prisma.quickReplyTemplate.findMany({
      where: { tenantId },
      orderBy: { shortcut: 'asc' },
    });

    if (templates.length === 0) {
      await prisma.quickReplyTemplate.createMany({
        data: DEFAULT_QUICK_REPLIES.map((t) => ({
          tenantId,
          shortcut: t.shortcut,
          title: t.title,
          body: t.body,
          buttons: t.buttons ? (t.buttons as object) : undefined,
        })),
        skipDuplicates: true,
      });
      templates = await prisma.quickReplyTemplate.findMany({
        where: { tenantId },
        orderBy: { shortcut: 'asc' },
      });
    }

    sendSuccess(res, { quickReplies: templates });
  }),
);

inboxRouter.post(
  '/quick-replies',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        shortcut: z
          .string()
          .trim()
          .min(2)
          .max(30)
          .transform((s) => (s.startsWith('/') ? s.toLowerCase() : `/${s.toLowerCase()}`)),
        title: z.string().trim().min(2).max(100),
        body: z.string().trim().min(2).max(2000),
      })
      .parse(req.body);

    const quickReply = await prisma.quickReplyTemplate.create({
      data: {
        tenantId: req.tenantId!,
        shortcut: body.shortcut,
        title: body.title,
        body: body.body,
      },
    });
    sendSuccess(res, { quickReply }, 201);
  }),
);

inboxRouter.delete(
  '/quick-replies/:id',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.quickReplyTemplate.deleteMany({ where: { id, tenantId: req.tenantId! } });
    sendSuccess(res, { deletedId: id });
  }),
);

export { inboxRouter };
