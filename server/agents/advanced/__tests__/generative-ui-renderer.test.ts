import { describe, it, expect, beforeAll, afterEach } from 'bun:test';
import { Window } from 'happy-dom';
import { GenerativeUiRenderer } from '../generative-ui-renderer';
import type { UiComponent, UiAction } from '../generative-ui-types';

const win = new Window();
const doc = win.document;

// @ts-expect-error: happy-dom Window as global
globalThis.document = doc;
// @ts-expect-error
globalThis.window = win;

afterEach(() => {
  doc.body.innerHTML = '';
});

function createRoot(): any {
  const root = doc.createElement('div');
  root.id = 'test-root';
  doc.body.append(root);
  return root;
}

describe('GenerativeUiRenderer', () => {

  // ─── Lifecycle ────────────────────────────────────────────────

  describe('lifecycle', () => {
    it('mounts a schema into the root', () => {
      const root = createRoot();
      const renderer = new GenerativeUiRenderer(root);
      const schema: UiComponent = { type: 'text', props: { variant: 'body', content: 'Hello' } };
      renderer.mount(schema);
      expect(root.querySelector('.gu-text-body')).not.toBeNull();
      expect(root.textContent?.trim()).toBe('Hello');
    });

    it('updates the schema', () => {
      const root = createRoot();
      const renderer = new GenerativeUiRenderer(root);
      renderer.mount({ type: 'text', props: { variant: 'body', content: 'Before' } });
      renderer.update({ type: 'text', props: { variant: 'body', content: 'After' } });
      expect(root.textContent?.trim()).toBe('After');
    });

    it('destroys and clears the root', () => {
      const root = createRoot();
      const renderer = new GenerativeUiRenderer(root);
      renderer.mount({ type: 'text', props: { content: 'Hello' } });
      renderer.destroy();
      expect(root.innerHTML).toBe('');
    });

    it('starts fresh on mount after destroy', () => {
      const root = createRoot();
      const renderer = new GenerativeUiRenderer(root);
      renderer.mount({ type: 'text', props: { content: 'First' } });
      renderer.destroy();
      renderer.mount({ type: 'text', props: { content: 'Second' } });
      expect(root.textContent?.trim()).toBe('Second');
    });

    it('fires action handler on button click', () => {
      const root = createRoot();
      const renderer = new GenerativeUiRenderer(root);
      const actions: UiAction[] = [];
      const schema: UiComponent = { type: 'button', props: { content: 'Click', variant: 'primary' }, action: { type: 'emit', payload: { event: 'test' } } };
      renderer.mount(schema, (a) => actions.push(a));
      root.querySelector('button')?.click();
      expect(actions.length).toBe(1);
      expect(actions[0].type).toBe('emit');
    });
  });

  // ─── Container ────────────────────────────────────────────────

  describe('container', () => {
    it('renders a column container by default', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: {}, children: [
        { type: 'text', props: { content: 'A' } },
        { type: 'text', props: { content: 'B' } },
      ] });
      const col = root.querySelector('.gu-col');
      expect(col).not.toBeNull();
      expect(col?.querySelectorAll('p').length).toBe(2);
    });

    it('renders a row container', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: { direction: 'row' }, children: [{ type: 'text', props: { content: 'A' } }] });
      expect(root.querySelector('.gu-row')).not.toBeNull();
    });
  });

  // ─── Text ─────────────────────────────────────────────────────

  describe('text', () => {
    it('renders all variants', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: {}, children: [
        { type: 'text', props: { variant: 'h1', content: 'H1' } },
        { type: 'text', props: { variant: 'h2', content: 'H2' } },
        { type: 'text', props: { variant: 'body', content: 'Body' } },
        { type: 'text', props: { variant: 'caption', content: 'Cap' } },
        { type: 'text', props: { variant: 'label', content: 'Lbl' } },
      ] });
      expect(root.querySelector('h1')?.textContent).toBe('H1');
      expect(root.querySelector('h2')?.textContent).toBe('H2');
      expect(root.querySelector('.gu-text-body')?.textContent).toBe('Body');
    });
  });

  // ─── Button ───────────────────────────────────────────────────

  describe('button', () => {
    it('renders all variants', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: {}, children: [
        { type: 'button', props: { content: 'Primary', variant: 'primary' } },
        { type: 'button', props: { content: 'Secondary', variant: 'secondary' } },
        { type: 'button', props: { content: 'Ghost', variant: 'ghost' } },
        { type: 'button', props: { content: 'Danger', variant: 'danger' } },
      ] });
      expect(root.querySelectorAll('button').length).toBe(4);
    });

    it('respects disabled prop', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'button', props: { content: 'X', disabled: true } });
      expect((root.querySelector('button') as HTMLButtonElement)?.disabled).toBeTrue();
    });
  });

  // ─── Input ────────────────────────────────────────────────────

  describe('input', () => {
    it('renders text input', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'input', props: { inputType: 'text', placeholder: 'Name' } });
      const input = root.querySelector('input');
      expect(input).not.toBeNull();
      expect((input as HTMLInputElement).placeholder).toBe('Name');
    });

    it('renders select with options', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'input', props: { inputType: 'select', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] } });
      const sel = root.querySelector('select');
      expect(sel).not.toBeNull();
      expect(sel?.options.length).toBe(2);
    });

    it('renders checkbox', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'input', props: { inputType: 'checkbox', checked: true } });
      const cb = root.querySelector('input[type="checkbox"]') as HTMLInputElement;
      expect(cb).not.toBeNull();
      expect(cb.checked).toBeTrue();
    });

    it('renders textarea', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'input', props: { inputType: 'textarea', placeholder: 'Bio' } });
      expect(root.querySelector('textarea')).not.toBeNull();
    });

    it('respects disabled prop', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'input', props: { inputType: 'text', disabled: true } });
      expect((root.querySelector('input') as HTMLInputElement).disabled).toBeTrue();
    });
  });

  // ─── Form ─────────────────────────────────────────────────────

  describe('form', () => {
    it('renders form with submit button', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'form', props: { submitLabel: 'Go' }, children: [{ type: 'input', props: { inputType: 'text', placeholder: 'Name' } }] });
      expect(root.querySelector('form')).not.toBeNull();
      expect(root.querySelector('button[type="submit"]')?.textContent).toBe('Go');
      expect(root.querySelector('input')).not.toBeNull();
    });

    it('prevents default submit and dispatches action', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      const actions: UiAction[] = [];
      const formSchema: UiComponent = { type: 'form', props: { submitLabel: 'Go' }, action: { type: 'emit', payload: { form: 'submitted' } } };
      r.mount(formSchema, (a) => actions.push(a));
      const formEl = root.querySelector('form');
      const event = new win.Event('submit', { cancelable: true });
      formEl?.dispatchEvent(event);
      expect(actions.length).toBe(1);
      expect(actions[0].type).toBe('emit');
    });
  });

  // ─── Table ────────────────────────────────────────────────────

  describe('table', () => {
    it('renders table with columns and rows', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'table', props: { columns: [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }], rows: [{ name: 'Alice', age: 30 }, { name: 'Bob', age: 25 }] } });
      const table = root.querySelector('table');
      expect(table).not.toBeNull();
      expect(table?.querySelectorAll('th').length).toBe(2);
      expect(table?.querySelectorAll('td').length).toBe(4);
      expect(table?.querySelector('th')?.textContent).toBe('Name');
    });
  });

  // ─── Chart ────────────────────────────────────────────────────

  describe('chart', () => {
    it('renders bar chart', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'chart', props: { chartKind: 'bar', labels: ['A', 'B'], datasets: [{ label: 'S1', data: [10, 20] }] } });
      expect(root.querySelector('.gu-bar-chart')).not.toBeNull();
      expect(root.querySelectorAll('.gu-bar').length).toBe(2);
    });

    it('renders line chart as SVG', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'chart', props: { chartKind: 'line', labels: ['A', 'B'], datasets: [{ label: 'S1', data: [10, 20] }] } });
      expect(root.querySelector('svg')).not.toBeNull();
    });

    it('renders pie chart as SVG', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'chart', props: { chartKind: 'pie', datasets: [{ label: 'S1', data: [30, 70] }] } });
      expect(root.querySelector('svg')).not.toBeNull();
    });
  });

  // ─── Card ─────────────────────────────────────────────────────

  describe('card', () => {
    it('renders all variants', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: {}, children: [
        { type: 'card', props: { variant: 'default', title: 'Default' } },
        { type: 'card', props: { variant: 'elevated', title: 'Elevated' } },
        { type: 'card', props: { variant: 'outlined', title: 'Outlined' } },
      ] });
      expect(root.querySelectorAll('.gu-card').length).toBe(3);
    });
  });

  // ─── List ─────────────────────────────────────────────────────

  describe('list', () => {
    it('renders bullet, number, and plain lists', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: {}, children: [
        { type: 'list', props: { variant: 'bullet', items: ['A', 'B'] } },
        { type: 'list', props: { variant: 'number', items: ['1', '2'] } },
        { type: 'list', props: { variant: 'plain', items: ['X'] } },
      ] });
      expect(root.querySelectorAll('ul').length).toBe(2);
      expect(root.querySelectorAll('ol').length).toBe(1);
      expect(root.querySelectorAll('li').length).toBe(5);
    });
  });

  // ─── Badge ────────────────────────────────────────────────────

  describe('badge', () => {
    it('renders all variants', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'container', props: {}, children: ['info', 'success', 'warning', 'danger', 'neutral'].map(v => ({ type: 'badge', props: { variant: v, content: v } } as UiComponent)) });
      expect(root.querySelectorAll('.gu-badge').length).toBe(5);
    });
  });

  // ─── Progress ─────────────────────────────────────────────────

  describe('progress', () => {
    it('renders progress bar at correct width', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'progress', props: { value: 50, max: 100 } });
      const bar = root.querySelector('.gu-progress-bar') as HTMLElement;
      expect(bar).not.toBeNull();
      expect(bar.style.width).toBe('50%');
    });

    it('clamps between 0 and 100', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'progress', props: { value: 200, max: 100 } });
      const bar = root.querySelector('.gu-progress-bar') as HTMLElement;
      expect(bar.style.width).toBe('100%');
    });
  });

  // ─── Spinner ──────────────────────────────────────────────────

  describe('spinner', () => {
    it('renders with default size', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'spinner', props: {} });
      expect(root.querySelector('.gu-spinner')).not.toBeNull();
    });
  });

  // ─── Divider ──────────────────────────────────────────────────

  describe('divider', () => {
    it('renders hr with variant class', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'divider', props: { variant: 'dashed' } });
      const hr = root.querySelector('hr');
      expect(hr).not.toBeNull();
      expect(hr?.className).toContain('gu-divider-dashed');
    });
  });

  // ─── Icon ─────────────────────────────────────────────────────

  describe('icon', () => {
    it('renders SVG icon', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'icon', props: { icon: 'check', size: 'md' } });
      expect(root.querySelector('svg')).not.toBeNull();
    });
  });

  // ─── Style Application ────────────────────────────────────────

  describe('style', () => {
    it('applies all style properties', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'text', props: { content: 'Styled' }, style: { color: '#f00', bgColor: '#eee', fontSize: '20px', fontWeight: '700', padding: '10px', margin: '5px', borderRadius: '4px', border: '1px solid' } });
      const el = root.querySelector('.gu-text-body') as HTMLElement;
      expect(el.style.color).toBe('#f00');
      expect(el.style.backgroundColor).toBe('#eee');
      expect(el.style.fontSize).toBe('20px');
      expect(el.style.fontWeight).toBe('700');
      expect(el.style.padding).toBe('10px');
      expect(el.style.margin).toBe('5px');
      expect(el.style.borderRadius).toBe('4px');
      expect(el.style.border).toBe('1px solid');
    });
  });

  // ─── Action Dispatch ──────────────────────────────────────────

  describe('action dispatch', () => {
    it('dispatches emit action', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      const actions: UiAction[] = [];
      r.mount({ type: 'button', props: { content: 'Go' }, action: { type: 'emit', payload: { event: 'clicked' } } }, (a) => actions.push(a));
      root.querySelector('button')?.click();
      expect(actions.length).toBe(1);
      expect(actions[0].type).toBe('emit');
      expect(actions[0].payload).toEqual({ event: 'clicked' });
    });

    it('dispatches navigate action', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      const actions: UiAction[] = [];
      r.mount({ type: 'button', props: { content: 'Go' }, action: { type: 'navigate', payload: { to: '/page2' } } }, (a) => actions.push(a));
      root.querySelector('button')?.click();
      expect(actions[0].type).toBe('navigate');
    });

    it('dispatches agent-request action', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      const actions: UiAction[] = [];
      r.mount({ type: 'button', props: { content: 'Ask' }, action: { type: 'agent-request', payload: { prompt: 'analyze' } } }, (a) => actions.push(a));
      root.querySelector('button')?.click();
      expect(actions[0].type).toBe('agent-request');
    });

    it('does not fire when action is undefined', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      const actions: UiAction[] = [];
      r.mount({ type: 'button', props: { content: 'Safe' } }, (a) => actions.push(a));
      root.querySelector('button')?.click();
      expect(actions.length).toBe(0);
    });
  });

  // ─── XSS Safety ───────────────────────────────────────────────

  describe('XSS safety', () => {
    it('escapes HTML in text content', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'text', props: { content: '<script>alert("xss")</script>' } });
      expect(root.innerHTML).not.toContain('<script>');
      expect(root.innerHTML).toContain('&lt;');
    });

    it('escapes HTML in button content', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({ type: 'button', props: { content: '<img onerror="evil()" src=x>' } });
      expect(root.innerHTML).not.toContain('<img');
      expect(root.innerHTML).toContain('&lt;');
    });
  });

  // ─── Complex Nested Schema ────────────────────────────────────

  describe('complex nested schema', () => {
    it('renders a dashboard card with table, badges, and progress', () => {
      const root = createRoot();
      const r = new GenerativeUiRenderer(root);
      r.mount({
        type: 'card',
        props: { variant: 'elevated', title: 'Dashboard' },
        children: [
          { type: 'container', props: { direction: 'row' }, children: [
            { type: 'badge', props: { variant: 'success', content: 'Active' } },
            { type: 'badge', props: { variant: 'info', content: 'New' } },
          ] },
          { type: 'table', props: { columns: [{ key: 'k', label: 'Key' }, { key: 'v', label: 'Value' }], rows: [{ k: 'Users', v: '120' }, { k: 'Revenue', v: '$4K' }] } },
          { type: 'progress', props: { value: 75, max: 100, variant: 'success' } },
        ],
      });
      expect(root.querySelector('.gu-card-elevated')).not.toBeNull();
      expect(root.querySelectorAll('.gu-badge').length).toBe(2);
      expect(root.querySelectorAll('td').length).toBe(4);
      expect(root.querySelector('.gu-progress-bar')).not.toBeNull();
    });
  });
});
