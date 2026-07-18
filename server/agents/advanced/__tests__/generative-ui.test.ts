import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { GenerativeUiEngine } from '../generative-ui';
import {
  UiComponentSchema,
  UiSessionSchema,
  UiStreamEventSchema,
  CreateSessionInputSchema,
  RenderInputSchema,
  ComponentTypeSchema,
  UiStyleSchema,
  UiActionSchema,
  ButtonVariantSchema,
  CardVariantSchema,
  BadgeVariantSchema,
  ProgressVariantSchema,
  ListVariantSchema,
  DividerVariantSchema,
  SizeSchema,
  ContainerDirectionSchema,
  TextVariantSchema,
  InputTypeSchema,
  ChartKindSchema,
  TableColumnSchema,
  ChartDatasetSchema,
  UiSessionStatusSchema,
} from '../generative-ui-types';

describe('ComponentTypeSchema', () => {
  it('accepts all 15 valid component types', () => {
    const types = ['container', 'text', 'button', 'input', 'form', 'table', 'chart', 'card', 'list', 'badge', 'progress', 'spinner', 'divider', 'icon'] as const;
    for (const t of types) {
      expect(ComponentTypeSchema.parse(t)).toBe(t);
    }
  });

  it('rejects invalid component types', () => {
    expect(() => ComponentTypeSchema.parse('invalid')).toThrow();
    expect(() => ComponentTypeSchema.parse('')).toThrow();
    expect(() => ComponentTypeSchema.parse(123)).toThrow();
    expect(() => ComponentTypeSchema.parse(null)).toThrow();
  });
});

describe('UiStyleSchema', () => {
  it('accepts empty style', () => {
    expect(UiStyleSchema.parse({})).toEqual({});
  });

  it('accepts full style with all fields', () => {
    const style = {
      width: '100px',
      height: '200px',
      color: '#ff0000',
      bgColor: '#0000ff',
      fontSize: '16px',
      fontWeight: 'bold',
      borderRadius: '8px',
      border: '1px solid black',
      margin: '10px',
      padding: '5px',
      className: 'my-class',
    };
    expect(UiStyleSchema.parse(style)).toEqual(style);
  });

  it('rejects non-string style values', () => {
    expect(() => UiStyleSchema.parse({ width: 100 })).toThrow();
    expect(() => UiStyleSchema.parse({ color: null })).toThrow();
  });
});

describe('UiActionSchema', () => {
  it('accepts emit action with payload', () => {
    const action = { type: 'emit' as const, payload: { event: 'click', value: 42 } };
    expect(UiActionSchema.parse(action)).toEqual(action);
  });

  it('defaults payload to empty object', () => {
    expect(UiActionSchema.parse({ type: 'navigate' })).toEqual({ type: 'navigate', payload: {} });
  });

  it('accepts all three action types', () => {
    expect(UiActionSchema.parse({ type: 'emit' }).type).toBe('emit');
    expect(UiActionSchema.parse({ type: 'navigate' }).type).toBe('navigate');
    expect(UiActionSchema.parse({ type: 'agent-request' }).type).toBe('agent-request');
  });

  it('rejects invalid action type', () => {
    expect(() => UiActionSchema.parse({ type: 'invalid' })).toThrow();
  });
});

describe('UiComponentSchema', () => {
  it('accepts minimal container', () => {
    const schema = { type: 'container', props: {} };
    expect(UiComponentSchema.parse(schema)).toEqual({ type: 'container', props: {} });
  });

  it('accepts text component with content', () => {
    const schema = { type: 'text', props: { content: 'Hello World', variant: 'h1' } };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.type).toBe('text');
    expect(parsed.props.content).toBe('Hello World');
  });

  it('accepts button with action', () => {
    const schema = {
      type: 'button',
      props: { label: 'Click Me', variant: 'primary' },
      action: { type: 'emit', payload: { action: 'submit' } },
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.props.label).toBe('Click Me');
    expect(parsed.action?.type).toBe('emit');
  });

  it('accepts nested container with children', () => {
    const schema = {
      type: 'container',
      props: { direction: 'col' },
      children: [
        { type: 'text', props: { content: 'Title' } },
        { type: 'button', props: { label: 'OK' } },
      ],
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.children).toHaveLength(2);
    expect(parsed.children![0].type).toBe('text');
    expect(parsed.children![1].type).toBe('button');
  });

  it('accepts deeply nested structure (3+ levels)', () => {
    const schema = {
      type: 'container',
      props: {},
      children: [{
        type: 'container',
        props: {},
        children: [{
          type: 'container',
          props: {},
          children: [{ type: 'text', props: { content: 'deep' } }],
        }],
      }],
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.children![0].children![0].children![0].props.content).toBe('deep');
  });

  it('accepts table with columns and rows', () => {
    const schema = {
      type: 'table',
      props: {
        columns: [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }],
        rows: [{ name: 'Alice', age: 30 }, { name: 'Bob', age: 25 }],
      },
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.props.columns).toHaveLength(2);
    expect(parsed.props.rows).toHaveLength(2);
  });

  it('accepts chart with datasets', () => {
    const schema = {
      type: 'chart',
      props: {
        chartType: 'bar',
        labels: ['Q1', 'Q2'],
        datasets: [{ label: 'Sales', data: [100, 200] }],
      },
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.props.chartType).toBe('bar');
    expect(parsed.props.datasets).toHaveLength(1);
  });

  it('accepts form with fields', () => {
    const schema = {
      type: 'form',
      props: {
        title: 'Contact',
        fields: [
          { type: 'text', name: 'email', label: 'Email' },
          { type: 'number', name: 'age', label: 'Age' },
        ],
        submitLabel: 'Send',
      },
      action: { type: 'emit', payload: {} },
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.props.fields).toHaveLength(2);
    expect(parsed.action?.type).toBe('emit');
  });

  it('accepts card with children', () => {
    const schema = {
      type: 'card',
      props: { title: 'My Card', variant: 'elevated' },
      children: [{ type: 'text', props: { content: 'Card body' } }],
    };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.props.title).toBe('My Card');
    expect(parsed.children).toHaveLength(1);
  });

  it('accepts badge, progress, spinner, divider, icon', () => {
    const components = [
      { type: 'badge', props: { label: 'Active', variant: 'success' } },
      { type: 'progress', props: { value: 75, label: 'Loading' } },
      { type: 'spinner', props: { size: 'md' } },
      { type: 'divider', props: { variant: 'dashed' } },
      { type: 'icon', props: { name: 'star', size: 'lg', color: '#FFD700' } },
    ];
    for (const c of components) {
      expect(() => UiComponentSchema.parse(c)).not.toThrow();
    }
  });

  it('accepts style on any component', () => {
    const schema = { type: 'text', props: { content: 'Hi' }, style: { color: 'red', fontSize: '20px' } };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.style?.color).toBe('red');
  });

  it('defaults props to empty object', () => {
    expect(UiComponentSchema.parse({ type: 'container' }).props).toEqual({});
  });

  it('rejects missing type', () => {
    expect(() => UiComponentSchema.parse({})).toThrow();
    expect(() => UiComponentSchema.parse({ props: {} })).toThrow();
  });

  it('rejects null type', () => {
    expect(() => UiComponentSchema.parse({ type: null })).toThrow();
  });

  it('rejects unknown type string', () => {
    expect(() => UiComponentSchema.parse({ type: 'widget' })).toThrow();
  });

  it('handles empty children array', () => {
    const schema = { type: 'container', props: {}, children: [] };
    const parsed = UiComponentSchema.parse(schema);
    expect(parsed.children).toEqual([]);
  });
});

describe('UiSessionSchema', () => {
  it('accepts valid session', () => {
    const session = {
      id: 'sess-1',
      agentId: 'agent-1',
      schema: null,
      status: 'active' as const,
      createdAt: 1000,
      updatedAt: 1000,
    };
    expect(UiSessionSchema.parse(session)).toEqual(session);
  });

  it('accepts session with schema', () => {
    const session = {
      id: 'sess-1',
      agentId: 'agent-1',
      schema: { type: 'text', props: { content: 'Hi' } },
      status: 'active',
      createdAt: 1000,
      updatedAt: 1001,
    };
    const parsed = UiSessionSchema.parse(session);
    expect(parsed.schema?.type).toBe('text');
  });

  it('defaults status to active and schema to null', () => {
    const parsed = UiSessionSchema.parse({
      id: 'sess-1',
      agentId: 'agent-1',
      createdAt: 1000,
      updatedAt: 1000,
    });
    expect(parsed.status).toBe('active');
    expect(parsed.schema).toBeNull();
  });

  it('rejects session without id', () => {
    expect(() => UiSessionSchema.parse({ agentId: 'a', createdAt: 0, updatedAt: 0 })).toThrow();
  });

  it('rejects session without agentId', () => {
    expect(() => UiSessionSchema.parse({ id: 's', createdAt: 0, updatedAt: 0 })).toThrow();
  });

  it('rejects empty id', () => {
    expect(() => UiSessionSchema.parse({ id: '', agentId: 'a', createdAt: 0, updatedAt: 0 })).toThrow();
  });

  it('rejects invalid status', () => {
    expect(() => UiSessionSchema.parse({ id: 's', agentId: 'a', status: 'unknown', createdAt: 0, updatedAt: 0 })).toThrow();
  });

  it('accepts all valid statuses', () => {
    const statuses = ['active', 'closed', 'error'] as const;
    for (const status of statuses) {
      const parsed = UiSessionSchema.parse({ id: 's', agentId: 'a', status, createdAt: 0, updatedAt: 0 });
      expect(parsed.status).toBe(status);
    }
  });
});

describe('CreateSessionInputSchema', () => {
  it('accepts valid input', () => {
    expect(CreateSessionInputSchema.parse({ agentId: 'agent-1' })).toEqual({ agentId: 'agent-1' });
  });

  it('rejects empty agentId', () => {
    expect(() => CreateSessionInputSchema.parse({ agentId: '' })).toThrow();
  });

  it('rejects missing agentId', () => {
    expect(() => CreateSessionInputSchema.parse({})).toThrow();
  });
});

describe('RenderInputSchema', () => {
  it('accepts valid render input', () => {
    const input = { sessionId: 'sess-1', schema: { type: 'text', props: { content: 'Hello' } } };
    expect(RenderInputSchema.parse(input).sessionId).toBe('sess-1');
  });

  it('rejects missing sessionId', () => {
    expect(() => RenderInputSchema.parse({ schema: { type: 'text', props: {} } })).toThrow();
  });

  it('rejects invalid schema in render input', () => {
    expect(() => RenderInputSchema.parse({ sessionId: 's', schema: { type: 'invalid' } })).toThrow();
  });
});

describe('UiStreamEventSchema', () => {
  it('accepts schema_update event', () => {
    const event = {
      type: 'schema_update',
      sessionId: 'sess-1',
      timestamp: 1000,
      data: { type: 'text', props: { content: 'Hi' } },
    };
    expect(UiStreamEventSchema.parse(event).type).toBe('schema_update');
  });

  it('accepts all event types', () => {
    const types = ['schema_update', 'session_closed', 'session_error', 'heartbeat'] as const;
    for (const t of types) {
      const e = UiStreamEventSchema.parse({ type: t, sessionId: 's', timestamp: 0 });
      expect(e.type).toBe(t);
    }
  });

  it('accepts event without data', () => {
    const e = UiStreamEventSchema.parse({ type: 'heartbeat', sessionId: 's', timestamp: 0 });
    expect(e.data).toBeUndefined();
  });
});

describe('TableColumnSchema', () => {
  it('accepts valid column', () => {
    expect(TableColumnSchema.parse({ key: 'name', label: 'Name' })).toEqual({ key: 'name', label: 'Name' });
  });

  it('rejects empty key', () => {
    expect(() => TableColumnSchema.parse({ key: '', label: 'Name' })).toThrow();
  });

  it('rejects empty label', () => {
    expect(() => TableColumnSchema.parse({ key: 'name', label: '' })).toThrow();
  });
});

describe('ChartDatasetSchema', () => {
  it('accepts valid dataset', () => {
    expect(ChartDatasetSchema.parse({ label: 'Sales', data: [100, 200] })).toEqual({ label: 'Sales', data: [100, 200] });
  });

  it('accepts dataset with color', () => {
    const ds = ChartDatasetSchema.parse({ label: 'Sales', data: [100], color: '#ff0000' });
    expect(ds.color).toBe('#ff0000');
  });

  it('rejects empty label', () => {
    expect(() => ChartDatasetSchema.parse({ label: '', data: [] })).toThrow();
  });

  it('rejects non-array data', () => {
    expect(() => ChartDatasetSchema.parse({ label: 'S', data: 'not-array' })).toThrow();
  });
});

describe('Enum schemas', () => {
  it('ButtonVariantSchema accepts all variants', () => {
    const variants = ['primary', 'secondary', 'ghost', 'danger'] as const;
    for (const v of variants) {
      expect(ButtonVariantSchema.parse(v)).toBe(v);
    }
  });

  it('CardVariantSchema accepts all variants', () => {
    const variants = ['default', 'elevated', 'outlined'] as const;
    for (const v of variants) {
      expect(CardVariantSchema.parse(v)).toBe(v);
    }
  });

  it('BadgeVariantSchema accepts all variants', () => {
    const variants = ['info', 'success', 'warning', 'danger', 'neutral'] as const;
    for (const v of variants) {
      expect(BadgeVariantSchema.parse(v)).toBe(v);
    }
  });

  it('rejects empty string for all enums', () => {
    expect(() => ButtonVariantSchema.parse('')).toThrow();
    expect(() => CardVariantSchema.parse('')).toThrow();
    expect(() => BadgeVariantSchema.parse('')).toThrow();
    expect(() => ComponentTypeSchema.parse('')).toThrow();
  });
});

// ─── Engine Tests ────────────────────────────────────────────

describe('GenerativeUiEngine', () => {
  let engine: GenerativeUiEngine;

  beforeEach(() => {
    engine = new GenerativeUiEngine();
  });

  afterEach(() => {
    engine.cleanup();
  });

  describe('createSession', () => {
    it('creates a session with valid agentId', () => {
      const session = engine.createSession('agent-1');
      expect(session.id).toBeTruthy();
      expect(session.agentId).toBe('agent-1');
      expect(session.status).toBe('active');
      expect(session.schema).toBeNull();
      expect(session.createdAt).toBeGreaterThan(0);
      expect(session.updatedAt).toBeGreaterThan(0);
    });

    it('creates unique session IDs for consecutive calls', () => {
      const s1 = engine.createSession('a');
      const s2 = engine.createSession('a');
      expect(s1.id).not.toBe(s2.id);
    });

    it('throws on empty agentId', () => {
      expect(() => engine.createSession('')).toThrow();
    });

    it('increments session count', () => {
      expect(engine.getSessionCount()).toBe(0);
      engine.createSession('a');
      expect(engine.getSessionCount()).toBe(1);
      engine.createSession('b');
      expect(engine.getSessionCount()).toBe(2);
    });
  });

  describe('render', () => {
    it('stores schema and returns updated session', () => {
      const session = engine.createSession('agent-1');
      const schema = { type: 'text' as const, props: { content: 'Hello' } };
      const updated = engine.render(session.id, schema);
      expect(updated.schema?.type).toBe('text');
      expect(updated.schema?.props.content).toBe('Hello');
      expect(updated.updatedAt).toBeGreaterThanOrEqual(updated.createdAt);
    });

    it('validates schema through Zod', () => {
      const session = engine.createSession('agent-1');
      expect(() => engine.render(session.id, { type: 'invalid' as any, props: {} })).toThrow();
    });

    it('throws 404 on non-existent session', () => {
      expect(() => engine.render('no-such-session', { type: 'text', props: {} })).toThrow('not found');
    });

    it('throws on destroyed session', () => {
      const session = engine.createSession('agent-1');
      engine.destroySession(session.id);
      expect(() => engine.render(session.id, { type: 'text', props: {} })).toThrow();
    });

    it('overwrites previous schema', () => {
      const session = engine.createSession('agent-1');
      engine.render(session.id, { type: 'text', props: { content: 'First' } });
      engine.render(session.id, { type: 'button', props: { label: 'Second' } });
      const updated = engine.getSession(session.id)!;
      expect(updated.schema?.type).toBe('button');
    });

    it('updates updatedAt on each render', () => {
      const session = engine.createSession('agent-1');
      const t1 = engine.render(session.id, { type: 'text', props: {} }).updatedAt;
      const t2 = engine.render(session.id, { type: 'button', props: {} }).updatedAt;
      expect(t2).toBeGreaterThanOrEqual(t1);
    });
  });

  describe('getSession / listSessions', () => {
    it('returns session by id', () => {
      const created = engine.createSession('a');
      const fetched = engine.getSession(created.id);
      expect(fetched?.id).toBe(created.id);
    });

    it('returns undefined for unknown id', () => {
      expect(engine.getSession('no-such')).toBeUndefined();
    });

    it('lists all sessions', () => {
      engine.createSession('a');
      engine.createSession('b');
      expect(engine.listSessions()).toHaveLength(2);
    });

    it('returns empty array when no sessions', () => {
      expect(engine.listSessions()).toEqual([]);
    });

    it('filters sessions by agent', () => {
      engine.createSession('alice');
      engine.createSession('bob');
      engine.createSession('alice');
      expect(engine.listSessionsByAgent('alice')).toHaveLength(2);
      expect(engine.listSessionsByAgent('charlie')).toHaveLength(0);
    });
  });

  describe('destroySession', () => {
    it('marks session as closed and removes it', () => {
      const session = engine.createSession('a');
      expect(engine.getSessionCount()).toBe(1);
      const result = engine.destroySession(session.id);
      expect(result).toBe(true);
      expect(engine.getSession(session.id)).toBeUndefined();
      expect(engine.getSessionCount()).toBe(0);
    });

    it('returns false for non-existent session', () => {
      expect(engine.destroySession('no-such')).toBe(false);
    });

    it('is idempotent on already destroyed session', () => {
      const session = engine.createSession('a');
      engine.destroySession(session.id);
      expect(engine.destroySession(session.id)).toBe(false);
    });
  });

  describe('stream', () => {
    it('returns a ReadableStream for valid session', () => {
      const session = engine.createSession('a');
      const stream = engine.stream(session.id);
      expect(stream).toBeInstanceOf(ReadableStream);
    });

    it('throws on non-existent session', () => {
      expect(() => engine.stream('no-such')).toThrow();
    });

    it('sends schema on connect when schema exists', async () => {
      const session = engine.createSession('a');
      engine.render(session.id, { type: 'text', props: { content: 'Hello' } });
      const stream = engine.stream(session.id);
      const reader = stream.getReader();
      const result = await reader.read();
      expect(result.done).toBe(false);
      if (result.value) {
        const text = new TextDecoder().decode(result.value);
        expect(text).toContain('schema_update');
        expect(text).toContain('Hello');
      }
      reader.cancel();
    });
  });

  describe('cleanup', () => {
    it('removes expired sessions', () => {
      const engine2 = new (GenerativeUiEngine as any)();
      const session = engine2.createSession('a');
      // Manually set updatedAt to old timestamp
      const entry = engine2['sessions'].get(session.id);
      if (entry) {
        entry.session.updatedAt = Date.now() - 6 * 60 * 1000;
      }
      engine2.cleanup();
      expect(engine2.getSession(session.id)).toBeUndefined();
    });

    it('does not remove active sessions', () => {
      const engine2 = new (GenerativeUiEngine as any)();
      engine2.createSession('a');
      engine2.cleanup();
      expect(engine2.getSessionCount()).toBe(1);
    });
  });
});
