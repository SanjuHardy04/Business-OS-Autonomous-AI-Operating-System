import type { AgentEvent, AgentEventKind } from './bus';

export interface StreamViewOptions {
  maxRows?: number;
}

const KIND_LABEL: Record<AgentEventKind, string> = {
  agent_start: 'START',
  agent_done: 'DONE',
  tool_call: 'TOOL',
  tool_result: 'RESULT',
  checkpoint: 'CKPT',
  error: 'ERROR',
};

export function formatEvent(event: AgentEvent): { time: string; label: string; agent: string; payload: string } {
  return {
    time: new Date(event.ts).toLocaleTimeString(),
    label: KIND_LABEL[event.kind],
    agent: event.agentId,
    payload: summarize(event.payload),
  };
}

export class StreamView {
  private readonly root: HTMLElement;
  private readonly opts: Required<StreamViewOptions>;
  private readonly rows: HTMLElement;

  constructor(root: HTMLElement, opts: StreamViewOptions = {}) {
    this.root = root;
    this.opts = { maxRows: opts.maxRows ?? 100 };
    this.root.classList.add('stream-view');
    this.root.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'stream-view__header';
    header.textContent = 'Agent Event Stream';
    this.rows = document.createElement('div');
    this.rows.className = 'stream-view__rows';
    this.root.append(header, this.rows);
  }

  render(event: AgentEvent): void {
    const row = document.createElement('div');
    row.className = `stream-row stream-row--${event.kind}`;
    const time = new Date(event.ts).toLocaleTimeString();
    const label = KIND_LABEL[event.kind];
    const payloadText = summarize(event.payload);
    row.innerHTML =
      `<span class="stream-row__time">${esc(time)}</span>` +
      `<span class="stream-row__kind">${esc(label)}</span>` +
      `<span class="stream-row__agent">${esc(event.agentId)}</span>` +
      `<span class="stream-row__payload">${esc(payloadText)}</span>`;
    this.rows.prepend(row);
    while (this.rows.childElementCount > this.opts.maxRows) {
      this.rows.lastElementChild?.remove();
    }
  }

  clear(): void {
    this.rows.innerHTML = '';
  }
}

function summarize(payload: Record<string, unknown>): string {
  const keys = Object.keys(payload);
  if (keys.length === 0) return '';
  return keys.map(k => `${k}=${JSON.stringify(payload[k])}`).join(' ');
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c] as string);
}
