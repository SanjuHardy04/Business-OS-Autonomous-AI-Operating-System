import type { SaaSAdapter } from '../engine';
import type { SaaSAuthConfig } from '../types';

export class SlackAdapter implements SaaSAdapter {
  readonly metadata = {
    id: 'slack',
    name: 'Slack',
    description: 'Slack workspace messaging and channel management',
    authType: 'api_key' as const,
    tools: [
      {
        name: 'send_message',
        description: 'Send a message to a Slack channel',
        inputSchema: {
          type: 'object',
          properties: {
            channel: { type: 'string', description: 'Channel ID or name (e.g. C12345 or #general)' },
            text: { type: 'string', description: 'Message text to send' },
          },
          required: ['channel', 'text'],
        },
      },
      {
        name: 'list_channels',
        description: 'List public channels in the workspace',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', description: 'Max channels to return (default 100)', default: 100 },
            cursor: { type: 'string', description: 'Pagination cursor' },
          },
        },
      },
      {
        name: 'get_channel_history',
        description: 'Get recent messages from a channel',
        inputSchema: {
          type: 'object',
          properties: {
            channel: { type: 'string', description: 'Channel ID' },
            limit: { type: 'number', description: 'Number of messages (default 10)', default: 10 },
          },
          required: ['channel'],
        },
      },
    ],
  };

  private _connected = false;
  private _apiKey = '';
  private _baseUrl = 'https://slack.com/api';

  async connect(auth: SaaSAuthConfig): Promise<void> {
    if (auth.type !== 'api_key') throw new Error('Slack requires api_key auth with a Bot Token');
    this._apiKey = auth.apiKey;
    this._connected = true;
  }

  async disconnect(): Promise<void> {
    this._apiKey = '';
    this._connected = false;
  }

  isConnected(): boolean {
    return this._connected;
  }

  async executeTool(toolName: string, args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    switch (toolName) {
      case 'send_message': return this.sendMessage(args);
      case 'list_channels': return this.listChannels(args);
      case 'get_channel_history': return this.getChannelHistory(args);
      default: return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  private async apiPost(path: string, body: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    try {
      const res = await fetch(`${this._baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this._apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const data = await res.json() as Record<string, any>;
      if (!data.ok) return { success: false, error: data.error || 'Slack API error' };
      return { success: true, content: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Slack request failed' };
    }
  }

  private async sendMessage(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const channel = String(args.channel || '');
    const text = String(args.text || '');
    if (!channel) return { success: false, error: 'channel is required' };
    if (!text) return { success: false, error: 'text is required' };
    return this.apiPost('/chat.postMessage', { channel, text });
  }

  private async listChannels(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    return this.apiPost('/conversations.list', {
      limit: args.limit || 100,
      cursor: args.cursor || undefined,
      exclude_archived: true,
    });
  }

  private async getChannelHistory(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const channel = String(args.channel || '');
    if (!channel) return { success: false, error: 'channel is required' };
    return this.apiPost('/conversations.history', {
      channel,
      limit: args.limit || 10,
    });
  }
}
