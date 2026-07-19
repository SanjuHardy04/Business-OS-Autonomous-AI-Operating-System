import type { SaaSAdapter } from '../engine';
import type { SaaSAuthConfig } from '../types';

export class GmailAdapter implements SaaSAdapter {
  readonly metadata = {
    id: 'gmail',
    name: 'Gmail',
    description: 'Gmail email sending and inbox management via OAuth2',
    authType: 'oauth2' as const,
    tools: [
      {
        name: 'send_email',
        description: 'Send an email via Gmail',
        inputSchema: {
          type: 'object',
          properties: {
            to: { type: 'string', description: 'Recipient email address' },
            subject: { type: 'string', description: 'Email subject' },
            body: { type: 'string', description: 'Email body text' },
            cc: { type: 'string', description: 'CC recipient' },
            bcc: { type: 'string', description: 'BCC recipient' },
          },
          required: ['to', 'subject', 'body'],
        },
      },
      {
        name: 'list_threads',
        description: 'List email threads in the inbox',
        inputSchema: {
          type: 'object',
          properties: {
            maxResults: { type: 'number', description: 'Max threads to return (default 20)', default: 20 },
            query: { type: 'string', description: 'Gmail search query (e.g. "from:someone@example.com")' },
          },
        },
      },
      {
        name: 'get_thread',
        description: 'Get all messages in a thread',
        inputSchema: {
          type: 'object',
          properties: {
            threadId: { type: 'string', description: 'Gmail thread ID' },
          },
          required: ['threadId'],
        },
      },
    ],
  };

  private _connected = false;
  private _auth: SaaSAuthConfig | null = null;
  private _baseUrl = 'https://gmail.googleapis.com/gmail/v1/users/me';

  async connect(auth: SaaSAuthConfig): Promise<void> {
    if (auth.type !== 'oauth2') throw new Error('Gmail requires oauth2 auth');
    this._auth = auth;
    this._connected = true;
  }

  async disconnect(): Promise<void> {
    this._auth = null;
    this._connected = false;
  }

  isConnected(): boolean {
    return this._connected;
  }

  async executeTool(toolName: string, args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    switch (toolName) {
      case 'send_email': return this.sendEmail(args);
      case 'list_threads': return this.listThreads(args);
      case 'get_thread': return this.getThread(args);
      default: return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  private get accessToken(): string {
    if (!this._auth || this._auth.type !== 'oauth2') throw new Error('Not authenticated');
    return this._auth.accessToken || '';
  }

  private headers(): Record<string, string> {
    return {
      'Authorization': `Bearer ${this.accessToken}`,
      'Content-Type': 'application/json',
    };
  }

  private async apiGet(path: string): Promise<{ success: boolean; content?: unknown; error?: string }> {
    try {
      const res = await fetch(`${this._baseUrl}${path}`, { headers: this.headers() });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: res.statusText } })) as Record<string, any>;
        return { success: false, error: err.error?.message || `Gmail API error: ${res.status}` };
      }
      const data = await res.json();
      return { success: true, content: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gmail request failed' };
    }
  }

  private async apiPost(path: string, body: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    try {
      const res = await fetch(`${this._baseUrl}${path}`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: res.statusText } })) as Record<string, any>;
        return { success: false, error: err.error?.message || `Gmail API error: ${res.status}` };
      }
      const data = await res.json();
      return { success: true, content: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gmail request failed' };
    }
  }

  private async sendEmail(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const to = String(args.to || '');
    const subject = String(args.subject || '');
    const body = String(args.body || '');
    if (!to || !subject || !body) return { success: false, error: 'to, subject, and body are required' };

    const emailLines = [
      `To: ${to}`,
      `Subject: ${subject}`,
      args.cc ? `Cc: ${args.cc}` : '',
      args.bcc ? `Bcc: ${args.bcc}` : '',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      '',
      body,
    ].filter(Boolean);

    const email = emailLines.join('\r\n');
    const encoded = Buffer.from(email).toString('base64url');
    return this.apiPost('/messages/send', { raw: encoded });
  }

  private async listThreads(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const params = new URLSearchParams();
    params.set('maxResults', String(args.maxResults || 20));
    if (args.query) params.set('q', String(args.query));
    return this.apiGet(`/threads?${params.toString()}`);
  }

  private async getThread(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const threadId = String(args.threadId || '');
    if (!threadId) return { success: false, error: 'threadId is required' };
    return this.apiGet(`/threads/${encodeURIComponent(threadId)}`);
  }
}
