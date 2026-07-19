import type { SaaSAdapter } from '../engine';
import type { SaaSAuthConfig } from '../types';

export class GitHubAdapter implements SaaSAdapter {
  readonly metadata = {
    id: 'github',
    name: 'GitHub',
    description: 'GitHub repository and issue management via Personal Access Token',
    authType: 'api_key' as const,
    tools: [
      {
        name: 'list_repos',
        description: 'List repositories for the authenticated user',
        inputSchema: {
          type: 'object',
          properties: {
            per_page: { type: 'number', description: 'Results per page (default 30)', default: 30 },
            page: { type: 'number', description: 'Page number', default: 1 },
            sort: { type: 'string', description: 'Sort: created, updated, pushed, full_name (default created)', default: 'created' },
          },
        },
      },
      {
        name: 'get_repo',
        description: 'Get repository details',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner (user or org)' },
            repo: { type: 'string', description: 'Repository name' },
          },
          required: ['owner', 'repo'],
        },
      },
      {
        name: 'create_issue',
        description: 'Create a GitHub issue',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            title: { type: 'string', description: 'Issue title' },
            body: { type: 'string', description: 'Issue body text' },
            labels: { type: 'array', items: { type: 'string' }, description: 'Label names' },
          },
          required: ['owner', 'repo', 'title'],
        },
      },
      {
        name: 'list_issues',
        description: 'List issues for a repository',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            state: { type: 'string', description: 'open, closed, all (default open)', default: 'open' },
            per_page: { type: 'number', description: 'Results per page (default 30)', default: 30 },
          },
          required: ['owner', 'repo'],
        },
      },
    ],
  };

  private _connected = false;
  private _apiKey = '';
  private _baseUrl = 'https://api.github.com';

  async connect(auth: SaaSAuthConfig): Promise<void> {
    if (auth.type !== 'api_key') throw new Error('GitHub requires api_key auth with a Personal Access Token');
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
      case 'list_repos': return this.listRepos(args);
      case 'get_repo': return this.getRepo(args);
      case 'create_issue': return this.createIssue(args);
      case 'list_issues': return this.listIssues(args);
      default: return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  private headers(): Record<string, string> {
    return {
      'Authorization': `Bearer ${this._apiKey}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'business-os-saas-bridge',
    };
  }

  private async apiGet(path: string): Promise<{ success: boolean; content?: unknown; error?: string }> {
    try {
      const res = await fetch(`${this._baseUrl}${path}`, { headers: this.headers() });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText })) as Record<string, any>;
        return { success: false, error: err.message || `GitHub API error: ${res.status}` };
      }
      const data = await res.json();
      return { success: true, content: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'GitHub request failed' };
    }
  }

  private async apiPost(path: string, body: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    try {
      const res = await fetch(`${this._baseUrl}${path}`, {
        method: 'POST',
        headers: { ...this.headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText })) as Record<string, any>;
        return { success: false, error: err.message || `GitHub API error: ${res.status}` };
      }
      const data = await res.json();
      return { success: true, content: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'GitHub request failed' };
    }
  }

  private async listRepos(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const params = new URLSearchParams();
    if (args.per_page) params.set('per_page', String(args.per_page));
    if (args.page) params.set('page', String(args.page));
    if (args.sort) params.set('sort', String(args.sort));
    return this.apiGet(`/user/repos?${params.toString()}`);
  }

  private async getRepo(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const owner = String(args.owner || '');
    const repo = String(args.repo || '');
    if (!owner || !repo) return { success: false, error: 'owner and repo are required' };
    return this.apiGet(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  }

  private async createIssue(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const owner = String(args.owner || '');
    const repo = String(args.repo || '');
    const title = String(args.title || '');
    if (!owner || !repo) return { success: false, error: 'owner and repo are required' };
    if (!title) return { success: false, error: 'title is required' };
    return this.apiPost(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`, {
      title,
      body: args.body || undefined,
      labels: args.labels || undefined,
    });
  }

  private async listIssues(args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    const owner = String(args.owner || '');
    const repo = String(args.repo || '');
    if (!owner || !repo) return { success: false, error: 'owner and repo are required' };
    const params = new URLSearchParams();
    if (args.state) params.set('state', String(args.state));
    if (args.per_page) params.set('per_page', String(args.per_page));
    return this.apiGet(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?${params.toString()}`);
  }
}
