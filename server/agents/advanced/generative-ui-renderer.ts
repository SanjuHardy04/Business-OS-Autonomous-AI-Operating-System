import type { UiComponent, UiAction, UiStyle, ComponentType, ActionType } from './generative-ui-types';
import type { ButtonVariant, CardVariant, BadgeVariant, TextVariant, InputType, ChartKind, ListVariant, DividerVariant, ProgressVariant, Size, ContainerDirection } from './generative-ui-types';

// ─── Helpers ────────────────────────────────────────────────────

function esc(s: unknown): string {
  const str = String(s ?? '');
  return str.replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}

function kebabCase(s: string): string {
  return s.replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, '');
}

function px(val: unknown): string {
  const n = Number(val);
  return Number.isFinite(n) ? `${n}px` : String(val ?? '');
}

// ─── Stylesheet injection ───────────────────────────────────────

let stylesInjected = false;

function injectBaseStyles(): void {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.textContent = `
.gu-root { font-family: system-ui, -apple-system, sans-serif; line-height: 1.5; color: #1a1a2e; }
.gu-row { display: flex; flex-direction: row; gap: 8px; }
.gu-col { display: flex; flex-direction: column; gap: 8px; }
.gu-text-h1 { font-size: 1.75rem; font-weight: 700; margin: 0; }
.gu-text-h2 { font-size: 1.5rem; font-weight: 600; margin: 0; }
.gu-text-h3 { font-size: 1.25rem; font-weight: 600; margin: 0; }
.gu-text-h4 { font-size: 1.1rem; font-weight: 600; margin: 0; }
.gu-text-h5 { font-size: 1rem; font-weight: 600; margin: 0; }
.gu-text-h6 { font-size: 0.9rem; font-weight: 600; margin: 0; }
.gu-text-body { font-size: 0.875rem; margin: 0; }
.gu-text-caption { font-size: 0.75rem; color: #6b7280; margin: 0; }
.gu-text-label { font-size: 0.8125rem; font-weight: 500; margin: 0; }
.gu-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 6px 14px; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; border: 1px solid transparent; transition: background .15s, opacity .15s; }
.gu-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.gu-btn-primary { background: #2563eb; color: #fff; border-color: #2563eb; }
.gu-btn-primary:hover:not(:disabled) { background: #1d4ed8; }
.gu-btn-secondary { background: #f3f4f6; color: #374151; border-color: #d1d5db; }
.gu-btn-secondary:hover:not(:disabled) { background: #e5e7eb; }
.gu-btn-ghost { background: transparent; color: #374151; }
.gu-btn-ghost:hover:not(:disabled) { background: #f3f4f6; }
.gu-btn-danger { background: #ef4444; color: #fff; border-color: #ef4444; }
.gu-btn-danger:hover:not(:disabled) { background: #dc2626; }
.gu-input { padding: 6px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.875rem; outline: none; background: #fff; color: #1a1a2e; }
.gu-input:focus { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.15); }
.gu-input::placeholder { color: #9ca3af; }
textarea.gu-input { resize: vertical; min-height: 60px; }
select.gu-input { cursor: pointer; }
.gu-form { display: flex; flex-direction: column; gap: 8px; }
.gu-card { border-radius: 8px; overflow: hidden; }
.gu-card-default { border: 1px solid #e5e7eb; padding: 12px; }
.gu-card-elevated { border: 1px solid #e5e7eb; padding: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.07); }
.gu-card-outlined { border: 2px solid #e5e7eb; padding: 12px; }
.gu-table { width: 100%; border-collapse: collapse; font-size: 0.8125rem; }
.gu-table th { text-align: left; padding: 6px 8px; border-bottom: 2px solid #e5e7eb; font-weight: 600; background: #f9fafb; }
.gu-table td { padding: 6px 8px; border-bottom: 1px solid #f3f4f6; }
.gu-table tr:hover td { background: #f9fafb; }
.gu-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 9999px; font-size: 0.75rem; font-weight: 500; }
.gu-badge-info { background: #dbeafe; color: #1e40af; }
.gu-badge-success { background: #d1fae5; color: #065f46; }
.gu-badge-warning { background: #fef3c7; color: #92400e; }
.gu-badge-danger { background: #fee2e2; color: #991b1b; }
.gu-badge-neutral { background: #f3f4f6; color: #374151; }
.gu-progress { width: 100%; height: 8px; background: #e5e7eb; border-radius: 9999px; overflow: hidden; }
.gu-progress-bar { height: 100%; border-radius: 9999px; transition: width .3s; }
.gu-progress-primary .gu-progress-bar { background: #2563eb; }
.gu-progress-success .gu-progress-bar { background: #10b981; }
.gu-progress-warning .gu-progress-bar { background: #f59e0b; }
.gu-spinner { display: inline-block; width: 20px; height: 20px; border: 2px solid #e5e7eb; border-top-color: #2563eb; border-radius: 50%; animation: gu-spin .6s linear infinite; }
@keyframes gu-spin { to { transform: rotate(360deg); } }
.gu-spinner-sm { width: 14px; height: 14px; border-width: 1.5px; }
.gu-spinner-lg { width: 28px; height: 28px; border-width: 3px; }
.gu-divider { border: none; margin: 8px 0; }
.gu-divider-solid { border-top: 1px solid #e5e7eb; }
.gu-divider-dashed { border-top: 1px dashed #e5e7eb; }
.gu-divider-dotted { border-top: 1px dotted #e5e7eb; }
.gu-list { margin: 0; padding-left: 20px; font-size: 0.875rem; }
.gu-list-plain { list-style: none; padding-left: 0; }
.gu-chart { position: relative; }
.gu-bar-chart { display: flex; align-items: flex-end; gap: 4px; height: 150px; }
.gu-bar { flex: 1; min-width: 12px; border-radius: 4px 4px 0 0; transition: height .3s; position: relative; }
.gu-bar-label { position: absolute; bottom: -18px; left: 50%; transform: translateX(-50%); font-size: 0.6875rem; color: #6b7280; white-space: nowrap; }
.gu-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
` as string;
  document.head.append(style);
}

// ─── Renderer Class ─────────────────────────────────────────────

export class GenerativeUiRenderer {
  private root: HTMLElement;
  private containerEl: HTMLElement | null = null;
  private actionHandler: ((action: UiAction) => void) | null = null;
  private keys: Map<string, HTMLElement> = new Map();

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.classList.add('gu-root');
    injectBaseStyles();
  }

  mount(schema: UiComponent, actionHandler?: (action: UiAction) => void): void {
    this.actionHandler = actionHandler ?? null;
    this.keys.clear();
    this.root.innerHTML = '';
    this.containerEl = document.createElement('div');
    this.containerEl.className = 'gu-mount';
    this.renderChildren(schema, this.containerEl);
    this.root.append(this.containerEl);
  }

  update(schema: UiComponent): void {
    this.keys.clear();
    if (this.containerEl) {
      this.containerEl.innerHTML = '';
      this.renderChildren(schema, this.containerEl);
    } else {
      this.mount(schema);
    }
  }

  destroy(): void {
    this.root.innerHTML = '';
    this.containerEl = null;
    this.actionHandler = null;
    this.keys.clear();
  }

  // ─── Public access (for testing/external) ─────────────────────

  getActionHandler(): ((action: UiAction) => void) | null {
    return this.actionHandler;
  }

  // ─── Dispatch ─────────────────────────────────────────────────

  private dispatch(action: UiAction | undefined): void {
    if (action && this.actionHandler) {
      this.actionHandler(action);
    }
  }

  // ─── Render dispatch ──────────────────────────────────────────

  private renderChildren(schema: UiComponent, parent: HTMLElement): void {
    const el = this.renderComponent(schema);
    parent.append(el);
    if (schema.children) {
      for (const child of schema.children) {
        this.renderChildren(child, el);
      }
    }
  }

  private renderComponent(comp: UiComponent): HTMLElement {
    const el = this.createElementForType(comp.type, comp);
    this.applyStyle(el, comp.style);
    if (comp.key) this.keys.set(comp.key, el);
    return el;
  }

  private createElementForType(type: ComponentType, comp: UiComponent): HTMLElement {
    switch (type) {
      case 'container': return this.renderContainer(comp);
      case 'text': return this.renderText(comp);
      case 'button': return this.renderButton(comp);
      case 'input': return this.renderInput(comp);
      case 'form': return this.renderForm(comp);
      case 'table': return this.renderTable(comp);
      case 'chart': return this.renderChart(comp);
      case 'card': return this.renderCard(comp);
      case 'list': return this.renderList(comp);
      case 'badge': return this.renderBadge(comp);
      case 'progress': return this.renderProgress(comp);
      case 'spinner': return this.renderSpinner(comp);
      case 'divider': return this.renderDivider(comp);
      case 'icon': return this.renderIcon(comp);
      default: {
        const div = document.createElement('div');
        div.textContent = `[unknown: ${type}]`;
        return div;
      }
    }
  }

  // ─── Component Renderers ──────────────────────────────────────

  private renderContainer(comp: UiComponent): HTMLElement {
    const direction = comp.props?.direction as ContainerDirection ?? 'col';
    const el = document.createElement('div');
    el.className = `gu-${direction === 'row' ? 'row' : 'col'}`;
    return el;
  }

  private renderText(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as TextVariant) ?? 'body';
    const content = String(comp.props?.content ?? comp.props?.text ?? '');
    const tagMap: Record<string, string> = { h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6', body: 'p', caption: 'p', label: 'label' };
    const tag = tagMap[variant] ?? 'p';
    const el = document.createElement(tag);
    el.className = `gu-text-${variant}`;
    el.innerHTML = esc(content);
    return el;
  }

  private renderButton(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as ButtonVariant) ?? 'primary';
    const content = String(comp.props?.content ?? comp.props?.text ?? 'Button');
    const disabled = Boolean(comp.props?.disabled);
    const el = document.createElement('button');
    el.className = `gu-btn gu-btn-${variant}`;
    el.disabled = disabled;
    el.innerHTML = esc(content);
    if (comp.action) {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dispatch(comp.action);
      });
    }
    return el;
  }

  private renderInput(comp: UiComponent): HTMLElement {
    const inputType = (comp.props?.inputType as InputType) ?? 'text';
    const placeholder = String(comp.props?.placeholder ?? '');
    const value = String(comp.props?.value ?? '');
    const disabled = Boolean(comp.props?.disabled);
    const options = comp.props?.options as Array<{ label: string; value: string }> | undefined;

    if (inputType === 'select' && options) {
      const el = document.createElement('select');
      el.className = 'gu-input';
      el.disabled = disabled;
      for (const opt of options) {
        const optEl = document.createElement('option');
        optEl.value = esc(opt.value);
        optEl.textContent = opt.label;
        if (opt.value === value) optEl.selected = true;
        el.append(optEl);
      }
      el.addEventListener('change', () => { this.dispatch(comp.action); });
      return el;
    }

    if (inputType === 'checkbox') {
      const label = document.createElement('label');
      label.className = 'gu-input';
      label.style.display = 'inline-flex';
      label.style.alignItems = 'center';
      label.style.gap = '6px';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(comp.props?.checked ?? value === 'true');
      cb.disabled = disabled;
      cb.addEventListener('change', () => { this.dispatch(comp.action); });
      const text = document.createElement('span');
      text.innerHTML = esc(placeholder || '');
      label.append(cb, text);
      return label;
    }

    if (inputType === 'textarea') {
      const el = document.createElement('textarea');
      el.className = 'gu-input';
      el.placeholder = placeholder;
      el.value = value;
      el.disabled = disabled;
      el.addEventListener('change', () => { this.dispatch(comp.action); });
      return el;
    }

    const el = document.createElement('input');
    el.type = inputType === 'number' ? 'number' : inputType === 'email' ? 'email' : inputType === 'password' ? 'password' : inputType === 'date' ? 'date' : 'text';
    el.className = 'gu-input';
    el.placeholder = placeholder;
    if (inputType === 'number') el.value = value;
    else el.value = value;
    el.disabled = disabled;
    el.addEventListener('change', () => { this.dispatch(comp.action); });
    return el;
  }

  private renderForm(comp: UiComponent): HTMLElement {
    const el = document.createElement('form');
    el.className = 'gu-form';
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      this.dispatch(comp.action);
    });
    if (comp.props?.submitLabel) {
      const btn = document.createElement('button');
      btn.type = 'submit';
      btn.className = 'gu-btn gu-btn-primary';
      btn.innerHTML = esc(String(comp.props.submitLabel));
      el.append(btn);
    }
    return el;
  }

  private renderTable(comp: UiComponent): HTMLElement {
    const columns = comp.props?.columns as Array<{ key: string; label: string }> | undefined;
    const rows = comp.props?.rows as Array<Record<string, unknown>> | undefined;
    const el = document.createElement('table');
    el.className = 'gu-table';

    if (columns) {
      const thead = document.createElement('thead');
      const tr = document.createElement('tr');
      for (const col of columns) {
        const th = document.createElement('th');
        th.innerHTML = esc(col.label);
        tr.append(th);
      }
      thead.append(tr);
      el.append(thead);
    }

    if (rows) {
      const tbody = document.createElement('tbody');
      for (const row of rows) {
        const tr = document.createElement('tr');
        const cols = columns ?? Object.keys(row).map(k => ({ key: k, label: k }));
        for (const col of cols) {
          const td = document.createElement('td');
          td.innerHTML = esc(row[col.key]);
          tr.append(td);
        }
        tbody.append(tr);
      }
      el.append(tbody);
    }

    return el;
  }

  private renderChart(comp: UiComponent): HTMLElement {
    const chartKind = (comp.props?.chartKind as ChartKind) ?? 'bar';
    const labels = comp.props?.labels as string[] | undefined;
    const datasets = comp.props?.datasets as Array<{ label: string; data: number[]; color?: string }> | undefined;
    const el = document.createElement('div');
    el.className = 'gu-chart';

    if (chartKind === 'bar' && datasets && datasets.length > 0) {
      const ds = datasets[0];
      const max = Math.max(...ds.data, 1);
      const barContainer = document.createElement('div');
      barContainer.className = 'gu-bar-chart';
      for (let i = 0; i < ds.data.length; i++) {
        const bar = document.createElement('div');
        bar.className = 'gu-bar';
        const pct = (ds.data[i] / max) * 100;
        bar.style.height = `${Math.max(pct, 2)}%`;
        bar.style.backgroundColor = ds.color ?? '#2563eb';
        if (labels?.[i]) {
          const lbl = document.createElement('div');
          lbl.className = 'gu-bar-label';
          lbl.innerHTML = esc(labels[i]);
          bar.append(lbl);
        }
        barContainer.append(bar);
      }
      el.append(barContainer);
    }

    if (chartKind === 'line') {
      el.style.padding = '8px 0';
      el.innerHTML = `<svg viewBox="0 0 300 100" style="width:100%;height:100px;overflow:visible">${this.renderLineChartSVG(datasets, labels)}</svg>`;
    }

    if (chartKind === 'pie') {
      el.style.padding = '8px 0';
      el.innerHTML = `<svg viewBox="0 0 120 120" style="width:120px;height:120px;display:block;margin:0 auto">${this.renderPieChartSVG(datasets)}</svg>`;
    }

    return el;
  }

  private renderLineChartSVG(datasets?: Array<{ label: string; data: number[]; color?: string }>, labels?: string[]): string {
    if (!datasets || datasets.length === 0) return '';
    const ds = datasets[0];
    const data = ds.data;
    const len = data.length;
    if (len === 0) return '';
    const max = Math.max(...data, 1);
    const w = 300;
    const h = 100;
    const points = data.map((v, i) => `${((i / (len - 1 || 1)) * w).toFixed(1)},${(h - (v / max) * h * 0.85 - 5).toFixed(1)}`).join(' ');
    const color = ds.color ?? '#2563eb';
    let svg = `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`;
    svg += `<polyline points="${points}" fill="${color}" fill-opacity="0.08" stroke="none" transform="translate(0,0)"/>`;
    svg += data.map((v, i) => {
      const x = ((i / (len - 1 || 1)) * w).toFixed(1);
      const y = (h - (v / max) * h * 0.85 - 5).toFixed(1);
      return `<circle cx="${x}" cy="${y}" r="3" fill="${color}"/>`;
    }).join('');
    return svg;
  }

  private renderPieChartSVG(datasets?: Array<{ label: string; data: number[]; color?: string }>): string {
    if (!datasets || datasets.length === 0 || datasets[0].data.length === 0) return '';
    const data = datasets[0].data;
    const colors = datasets[0].color?.split(',') ?? ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
    const total = data.reduce((a, b) => a + b, 0);
    if (total === 0) return '';
    const cx = 60; const cy = 60; const r = 50;
    let cumulative = 0;
    let svg = '';
    for (let i = 0; i < data.length; i++) {
      const pct = data[i] / total;
      const angle = pct * 360;
      if (angle === 0) continue;
      const startAngle = (cumulative / total) * 360 - 90;
      const endAngle = ((cumulative + data[i]) / total) * 360 - 90;
      cumulative += data[i];
      const startRad = (startAngle * Math.PI) / 180;
      const endRad = (endAngle * Math.PI) / 180;
      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);
      const largeArc = angle > 180 ? 1 : 0;
      const color = colors[i % colors.length];
      svg += `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${largeArc},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${color}" stroke="#fff" stroke-width="1"/>`;
    }
    return svg;
  }

  private renderCard(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as CardVariant) ?? 'default';
    const el = document.createElement('div');
    el.className = `gu-card gu-card-${variant}`;
    if (comp.props?.title) {
      const title = document.createElement('div');
      title.innerHTML = esc(String(comp.props.title));
      title.style.fontWeight = '600';
      title.style.marginBottom = '8px';
      title.style.fontSize = '0.9375rem';
      el.append(title);
    }
    return el;
  }

  private renderList(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as ListVariant) ?? 'bullet';
    const items = comp.props?.items as string[] | undefined;
    const tag = variant === 'number' ? 'ol' : 'ul';
    const el = document.createElement(tag);
    el.className = `gu-list gu-list-${variant}`;
    if (items) {
      for (const item of items) {
        const li = document.createElement('li');
        li.innerHTML = esc(item);
        el.append(li);
      }
    }
    return el;
  }

  private renderBadge(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as BadgeVariant) ?? 'neutral';
    const content = String(comp.props?.content ?? comp.props?.text ?? '');
    const el = document.createElement('span');
    el.className = `gu-badge gu-badge-${variant}`;
    el.innerHTML = esc(content);
    return el;
  }

  private renderProgress(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as ProgressVariant) ?? 'primary';
    const value = Number(comp.props?.value ?? 0);
    const max = Number(comp.props?.max ?? 100);
    const pct = Math.min(Math.max((value / (max || 100)) * 100, 0), 100);
    const el = document.createElement('div');
    el.className = `gu-progress gu-progress-${variant}`;
    const bar = document.createElement('div');
    bar.className = 'gu-progress-bar';
    bar.style.width = `${pct}%`;
    el.append(bar);
    return el;
  }

  private renderSpinner(comp: UiComponent): HTMLElement {
    const size = (comp.props?.size as Size) ?? 'md';
    const el = document.createElement('div');
    el.className = `gu-spinner gu-spinner-${size}`;
    return el;
  }

  private renderDivider(comp: UiComponent): HTMLElement {
    const variant = (comp.props?.variant as DividerVariant) ?? 'solid';
    const el = document.createElement('hr');
    el.className = `gu-divider gu-divider-${variant}`;
    return el;
  }

  private renderIcon(comp: UiComponent): HTMLElement {
    const name = String(comp.props?.icon ?? comp.props?.name ?? 'circle');
    const size = (comp.props?.size as Size) ?? 'md';
    const color = String(comp.props?.color ?? '');
    const dim = size === 'sm' ? 14 : size === 'lg' ? 24 : 18;
    const el = document.createElement('span');
    el.className = 'gu-icon';
    el.style.width = `${dim}px`;
    el.style.height = `${dim}px`;
    if (color) el.style.color = color;
    el.innerHTML = this.getIconSVG(name, dim, color);
    return el;
  }

  private getIconSVG(name: string, dim: number, color: string): string {
    const stroke = color || 'currentColor';
    const svgs: Record<string, string> = {
      circle: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>`,
      check: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
      x: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
      arrowUp: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`,
      arrowDown: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>`,
      search: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
      alert: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
      info: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
      settings: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`,
      menu: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
      plus: `<svg width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    };
    return svgs[name] ?? svgs.circle;
  }

  // ─── Style Application ────────────────────────────────────────

  private applyStyle(el: HTMLElement, style?: UiStyle): void {
    if (!style) return;
    if (style.width) el.style.width = px(style.width);
    if (style.height) el.style.height = px(style.height);
    if (style.color) el.style.color = style.color;
    if (style.bgColor) el.style.backgroundColor = style.bgColor;
    if (style.fontSize) el.style.fontSize = px(style.fontSize);
    if (style.fontWeight) el.style.fontWeight = String(style.fontWeight);
    if (style.borderRadius) el.style.borderRadius = px(style.borderRadius);
    if (style.border) el.style.border = style.border;
    if (style.margin) el.style.margin = px(style.margin);
    if (style.padding) el.style.padding = px(style.padding);
    if (style.className) {
      const existing = el.className;
      el.className = existing ? `${existing} ${style.className}` : style.className;
    }
  }
}
