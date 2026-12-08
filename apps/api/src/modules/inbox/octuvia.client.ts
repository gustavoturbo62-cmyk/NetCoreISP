/**
 * Official Octuvia API v1 Client (https://docs.octuvia.com / https://api.octuvia.com/v1)
 * Supports WhatsApp (multi-account), Facebook Messenger, Instagram, and TikTok.
 */

export interface OctuviaClientConfig {
  baseUrl?: string;
  apiKey: string;
}

export interface OctuviaButtonItem {
  id: string;
  title: string;
}

export class OctuviaClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: OctuviaClientConfig) {
    this.baseUrl = (config.baseUrl || 'https://api.octuvia.com/v1').replace(/\/+$/, '');
    this.apiKey = config.apiKey;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const msg =
          (data.message as string) ||
          ((data.error as Record<string, unknown> | undefined)?.message as string) ||
          `Octuvia API HTTP ${res.status}`;
        throw new Error(msg);
      }
      return data as T;
    } finally {
      clearTimeout(timeout);
    }
  }

  listAccounts() {
    return this.request<{ data?: unknown[]; accounts?: unknown[] }>('GET', '/accounts');
  }

  createWhatsAppConnectLink(payload: {
    reference?: string;
    locale?: 'es' | 'en' | 'pt';
    branding?: { brand_name?: string; primary_color?: string; logo_url?: string };
  }) {
    return this.request<{ id?: string; url?: string; connect_url?: string }>(
      'POST',
      '/whatsapp/connect-link',
      payload,
    );
  }

  connectWhatsAppCredentials(payload: {
    waba_id: string;
    phone_number_id: string;
    access_token: string;
    app_secret: string;
    pin?: string;
    name?: string;
    reference?: string;
  }) {
    return this.request<Record<string, unknown>>('POST', '/accounts/whatsapp/credentials', payload);
  }

  listTemplates(accountId: string) {
    return this.request<{ data?: unknown[]; templates?: unknown[] }>(
      'GET',
      `/accounts/${encodeURIComponent(accountId)}/templates`,
    );
  }

  sendConversationMessage(
    conversationId: string,
    payload: {
      type: 'text' | 'image' | 'document' | 'audio' | 'video' | 'interactive' | 'template';
      text?: { body: string };
      media?: { url: string; caption?: string; filename?: string };
      interactive?: {
        type: 'button';
        body: { text: string };
        footer?: { text: string };
        action: {
          buttons: { type: 'reply'; reply: { id: string; title: string } }[];
        };
      };
      template?: {
        id?: string;
        name?: string;
        language?: string;
        body_parameters?: string[];
      };
      reply_to?: string;
    },
  ) {
    return this.request<{ id?: string; message_id?: string; data?: { id?: string } }>(
      'POST',
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      payload,
    );
  }

  sendDirectMessage(payload: {
    account_id: string;
    to: string;
    type: 'text' | 'interactive';
    text?: { body: string };
    interactive?: unknown;
  }) {
    return this.request<{ id?: string; conversation_id?: string; data?: { id?: string } }>(
      'POST',
      '/messages',
      payload,
    );
  }

  addReaction(messageId: string, emoji: string) {
    return this.request<Record<string, unknown>>(
      'POST',
      `/messages/${encodeURIComponent(messageId)}/reactions`,
      { emoji },
    );
  }

  removeReaction(messageId: string) {
    return this.request<Record<string, unknown>>(
      'DELETE',
      `/messages/${encodeURIComponent(messageId)}/reactions`,
    );
  }
}
