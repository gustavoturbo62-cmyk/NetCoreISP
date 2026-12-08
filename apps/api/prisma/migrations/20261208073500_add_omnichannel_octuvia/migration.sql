-- CreateEnum
CREATE TYPE "ChannelProvider" AS ENUM ('WHATSAPP', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK');

-- CreateEnum
CREATE TYPE "ChannelAccountStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'PENDING');

-- CreateEnum
CREATE TYPE "ConversationStatus" AS ENUM ('OPEN', 'RESOLVED', 'SNOOZED');

-- CreateEnum
CREATE TYPE "MessageDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO', 'INTERACTIVE', 'TEMPLATE');

-- CreateEnum
CREATE TYPE "MessageDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateTable
CREATE TABLE "MessagingChannelAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "channel" "ChannelProvider" NOT NULL,
    "label" TEXT NOT NULL,
    "accountIndex" INTEGER NOT NULL DEFAULT 1,
    "externalAccountId" TEXT,
    "phoneOrHandle" TEXT,
    "apiBaseUrl" TEXT NOT NULL DEFAULT 'https://api.octuvia.com/v1',
    "apiKeyEnc" TEXT,
    "webhookSecretEnc" TEXT,
    "status" "ChannelAccountStatus" NOT NULL DEFAULT 'CONNECTED',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessagingChannelAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OmnichannelConversation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "channelAccountId" TEXT NOT NULL,
    "externalConvId" TEXT,
    "customerId" TEXT,
    "contactName" TEXT NOT NULL,
    "contactHandle" TEXT NOT NULL,
    "contactAvatarUrl" TEXT,
    "status" "ConversationStatus" NOT NULL DEFAULT 'OPEN',
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastMessagePreview" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedToId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OmnichannelConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OmnichannelMessage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "externalMessageId" TEXT,
    "direction" "MessageDirection" NOT NULL,
    "senderName" TEXT,
    "type" "MessageType" NOT NULL DEFAULT 'TEXT',
    "body" TEXT NOT NULL,
    "mediaUrl" TEXT,
    "interactivePayload" JSONB,
    "replyToId" TEXT,
    "reactions" JSONB NOT NULL DEFAULT '[]',
    "status" "MessageDeliveryStatus" NOT NULL DEFAULT 'SENT',
    "isEdited" BOOLEAN NOT NULL DEFAULT false,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OmnichannelMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickReplyTemplate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "shortcut" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "buttons" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickReplyTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MessagingChannelAccount_tenantId_channel_idx" ON "MessagingChannelAccount"("tenantId", "channel");

-- CreateIndex
CREATE INDEX "OmnichannelConversation_tenantId_lastMessageAt_idx" ON "OmnichannelConversation"("tenantId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "OmnichannelConversation_channelAccountId_idx" ON "OmnichannelConversation"("channelAccountId");

-- CreateIndex
CREATE INDEX "OmnichannelMessage_conversationId_createdAt_idx" ON "OmnichannelMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "OmnichannelMessage_tenantId_idx" ON "OmnichannelMessage"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "QuickReplyTemplate_tenantId_shortcut_key" ON "QuickReplyTemplate"("tenantId", "shortcut");

-- CreateIndex
CREATE INDEX "QuickReplyTemplate_tenantId_idx" ON "QuickReplyTemplate"("tenantId");

-- AddForeignKey
ALTER TABLE "MessagingChannelAccount" ADD CONSTRAINT "MessagingChannelAccount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OmnichannelConversation" ADD CONSTRAINT "OmnichannelConversation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OmnichannelConversation" ADD CONSTRAINT "OmnichannelConversation_channelAccountId_fkey" FOREIGN KEY ("channelAccountId") REFERENCES "MessagingChannelAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OmnichannelConversation" ADD CONSTRAINT "OmnichannelConversation_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OmnichannelMessage" ADD CONSTRAINT "OmnichannelMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OmnichannelMessage" ADD CONSTRAINT "OmnichannelMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "OmnichannelConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickReplyTemplate" ADD CONSTRAINT "QuickReplyTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
