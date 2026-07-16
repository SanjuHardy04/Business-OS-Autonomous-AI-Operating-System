import { describe, test, expect } from 'bun:test';

import {
  renderTemplate,
  getTemplate,
  listTemplates,
  renderCustomTemplate,
} from '../templates';

describe('renderTemplate', () => {
  test('renders analyst template with variables', () => {
    const result = renderTemplate('analyst', {
      context: 'Q3 sales data shows 15% growth',
      focusAreas: 'revenue, customer acquisition',
    });
    expect(result).toContain('Q3 sales data shows 15% growth');
    expect(result).toContain('revenue, customer acquisition');
    expect(result).toContain('data analyst');
  });

  test('renders writer template with variables', () => {
    const result = renderTemplate('writer', {
      contentType: 'blog post',
      topic: 'AI in healthcare',
      tone: 'professional',
    });
    expect(result).toContain('blog post');
    expect(result).toContain('AI in healthcare');
    expect(result).toContain('professional');
  });

  test('renders coder template with variables', () => {
    const result = renderTemplate('coder', {
      task: 'build a REST API',
      language: 'TypeScript',
    });
    expect(result).toContain('build a REST API');
    expect(result).toContain('TypeScript');
  });

  test('renders researcher template', () => {
    const result = renderTemplate('researcher', {
      topic: 'renewable energy',
      aspects: 'cost, efficiency, scalability',
    });
    expect(result).toContain('renewable energy');
    expect(result).toContain('cost, efficiency, scalability');
  });

  test('renders assistant template', () => {
    const result = renderTemplate('assistant', { task: 'schedule meetings' });
    expect(result).toContain('schedule meetings');
  });

  test('renders critic template', () => {
    const result = renderTemplate('critic', {
      subject: 'marketing proposal',
      criteria: 'clarity, budget, timeline',
    });
    expect(result).toContain('marketing proposal');
    expect(result).toContain('clarity, budget, timeline');
  });

  test('preserves missing variables as-is', () => {
    const result = renderTemplate('analyst', { context: 'some data' });
    expect(result).toContain('some data');
    expect(result).toContain('{focusAreas}');
  });

  test('ignores extra variables not in template', () => {
    const result = renderTemplate('assistant', {
      task: 'help',
      extraVar: 'should be ignored',
    });
    expect(result).not.toContain('extraVar');
  });

  test('throws for unknown template', () => {
    expect(() => renderTemplate('nonexistent', {})).toThrow('Unknown template');
  });

  test('handles empty variables object', () => {
    const result = renderTemplate('assistant', { task: '' });
    expect(result).toBeTruthy();
  });
});

describe('getTemplate', () => {
  test('returns template metadata by name', () => {
    const t = getTemplate('analyst');
    expect(t).toBeDefined();
    expect(t!.name).toBe('analyst');
    expect(t!.description).toBeTruthy();
    expect(t!.template).toBeTruthy();
    expect(t!.variables).toContain('context');
  });

  test('returns undefined for unknown template', () => {
    expect(getTemplate('unknown')).toBeUndefined();
  });
});

describe('listTemplates', () => {
  test('returns all built-in templates', () => {
    const templates = listTemplates();
    expect(templates.length).toBeGreaterThanOrEqual(6);
    const names = templates.map(t => t.name);
    expect(names).toContain('analyst');
    expect(names).toContain('writer');
    expect(names).toContain('coder');
    expect(names).toContain('researcher');
    expect(names).toContain('assistant');
    expect(names).toContain('critic');
  });

  test('each template has required fields', () => {
    for (const t of listTemplates()) {
      expect(t.name).toBeTruthy();
      expect(t.description).toBeTruthy();
      expect(t.template).toBeTruthy();
      expect(Array.isArray(t.variables)).toBe(true);
    }
  });
});

describe('renderCustomTemplate', () => {
  test('substitutes variables in custom template', () => {
    const result = renderCustomTemplate(
      'Hello {name}, your role is {role}.',
      { name: 'Alice', role: 'analyst' },
    );
    expect(result).toBe('Hello Alice, your role is analyst.');
  });

  test('preserves missing variables in custom template', () => {
    const result = renderCustomTemplate(
      'Hello {name} from {city}.',
      { name: 'Bob' },
    );
    expect(result).toBe('Hello Bob from {city}.');
  });

  test('handles empty template string', () => {
    expect(renderCustomTemplate('', {})).toBe('');
  });

  test('handles template with no variables', () => {
    expect(renderCustomTemplate('Hello world', {})).toBe('Hello world');
  });
});
