export type ChannelProvider = 'WHATSAPP' | 'FACEBOOK' | 'INSTAGRAM' | 'TIKTOK';

export interface ChannelAccountItem {
  id: string;
  channel: ChannelProvider;
  label: string;
  accountIndex: number;
  externalAccountId: string | null;
  phoneOrHandle: string | null;
  apiBaseUrl: string;
  hasApiKey: boolean;
  status: string;
  isActive: boolean;
  conversationCount: number;
}

export interface ConversationItem {
  id: string;
  channelAccountId: string;
  externalConvId: string | null;
  customerId: string | null;
  contactName: string;
  contactHandle: string;
  status: 'OPEN' | 'RESOLVED' | 'SNOOZED';
  unreadCount: number;
  lastMessagePreview: string | null;
  lastMessageAt: string;
  channelAccount: {
    id: string;
    channel: ChannelProvider;
    label: string;
    accountIndex: number;
    phoneOrHandle?: string | null;
  };
  customer: {
    id: string;
    code: string;
    fullName: string;
  } | null;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  externalMessageId: string | null;
  direction: 'INBOUND' | 'OUTBOUND';
  senderName: string | null;
  type: 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'VIDEO' | 'INTERACTIVE' | 'TEMPLATE';
  body: string;
  mediaUrl: string | null;
  interactivePayload?: {
    type?: string;
    buttons?: { id: string; title: string }[];
    footer?: string | null;
  } | null;
  replyToId: string | null;
  reactions: { emoji: string; by: string }[];
  status: 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  isEdited: boolean;
  isDeleted: boolean;
  editedAt: string | null;
  createdAt: string;
}

export interface QuickReplyItem {
  id: string;
  shortcut: string;
  title: string;
  body: string;
  buttons?: { id: string; title: string }[] | null;
}

export const CHANNEL_META: Record<
  ChannelProvider,
  { label: string; short: string; color: string }
> = {
  WHATSAPP: { label: 'WhatsApp', short: 'WA', color: '#16A34A' },
  FACEBOOK: { label: 'Facebook', short: 'FB', color: '#2563EB' },
  INSTAGRAM: { label: 'Instagram', short: 'IG', color: '#E11D48' },
  TIKTOK: { label: 'TikTok', short: 'TT', color: '#111827' },
};

export const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
