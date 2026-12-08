import { Router } from 'express';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

const octuviaWebhookRouter = Router();

/**
 * Public Webhook Receiver for Octuvia API events:
 * POST /admin/api/v1/webhooks/octuvia
 * Handles: message.received, message.status, message.reaction, account.connected
 */
octuviaWebhookRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const eventType = String(payload.type ?? payload.event ?? '');
    const data = (payload.data ?? payload) as Record<string, unknown>;

    logger.info({ eventType }, 'Webhook Octuvia recibido');

    const externalAccountId = String(data.account_id ?? '');
    const channelAccount = externalAccountId
      ? await prisma.messagingChannelAccount.findFirst({
          where: { externalAccountId, isActive: true },
        })
      : await prisma.messagingChannelAccount.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        });

    if (!channelAccount) {
      sendSuccess(res, { received: true, matched: false });
      return;
    }

    if (eventType === 'message.received' || data.body || data.text) {
      const externalConvId = data.conversation_id ? String(data.conversation_id) : null;
      const contactHandle = String(data.from ?? data.contact_phone ?? data.sender_id ?? 'desconocido');
      const contactName = String(data.contact_name ?? data.sender_name ?? contactHandle);
      const textBody =
        typeof data.text === 'object' && data.text !== null
          ? String((data.text as Record<string, unknown>).body ?? '')
          : String(data.body ?? data.text ?? '[Archivo adjunto]');

      let conv = externalConvId
        ? await prisma.omnichannelConversation.findFirst({
            where: { tenantId: channelAccount.tenantId, externalConvId },
          })
        : await prisma.omnichannelConversation.findFirst({
            where: {
              tenantId: channelAccount.tenantId,
              channelAccountId: channelAccount.id,
              contactHandle,
            },
          });

      if (!conv) {
        // Auto-link to ISP Customer if phone matches
        const matchedCustomer = await prisma.customer.findFirst({
          where: {
            tenantId: channelAccount.tenantId,
            OR: [{ phone: { contains: contactHandle.slice(-8) } }, { whatsappPhone: { contains: contactHandle.slice(-8) } }],
          },
          select: { id: true },
        });

        conv = await prisma.omnichannelConversation.create({
          data: {
            tenantId: channelAccount.tenantId,
            channelAccountId: channelAccount.id,
            externalConvId,
            customerId: matchedCustomer?.id ?? null,
            contactName,
            contactHandle,
            unreadCount: 1,
            lastMessagePreview: textBody.slice(0, 120),
            lastMessageAt: new Date(),
          },
        });
      } else {
        await prisma.omnichannelConversation.update({
          where: { id: conv.id },
          data: {
            unreadCount: { increment: 1 },
            lastMessagePreview: textBody.slice(0, 120),
            lastMessageAt: new Date(),
          },
        });
      }

      await prisma.omnichannelMessage.create({
        data: {
          tenantId: channelAccount.tenantId,
          conversationId: conv.id,
          externalMessageId: data.message_id ? String(data.message_id) : null,
          direction: 'INBOUND',
          senderName: contactName,
          type: 'TEXT',
          body: textBody,
          status: 'DELIVERED',
        },
      });
    } else if (eventType === 'message.status' && data.message_id) {
      const rawStatus = String(data.status ?? '').toUpperCase();
      if (['SENT', 'DELIVERED', 'READ', 'FAILED'].includes(rawStatus)) {
        await prisma.omnichannelMessage.updateMany({
          where: { externalMessageId: String(data.message_id) },
          data: { status: rawStatus as 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' },
        });
      }
    }

    sendSuccess(res, { received: true, matched: true });
  }),
);

export { octuviaWebhookRouter };
