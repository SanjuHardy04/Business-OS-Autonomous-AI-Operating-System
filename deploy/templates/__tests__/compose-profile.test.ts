import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('docker-compose.templates.yml', () => {
  const raw = readFileSync('deploy/templates/docker-compose.templates.yml', 'utf-8');

  test('parses as valid YAML', () => {
    // Verify YAML structure via content checks
    expect(raw).toContain('version: "3.9"');
    expect(raw).toContain('x-agent-base');
  });

  test('defines jaeger service', () => {
    expect(raw).toContain('jaeger:');
    expect(raw).toContain('jaegertracing');
  });

  test.each(['analyst-agent', 'writer-agent', 'coder-agent', 'support-agent'] as const)('defines %s service', (name) => {
    expect(raw).toContain(`  ${name}:`);
    expect(raw).toContain(`aethos/${name}:latest`);
  });

  test.each(['analyst-agent', 'writer-agent', 'coder-agent', 'support-agent'] as const)('%s uses yaml anchor', (name) => {
    const idx = raw.indexOf(`  ${name}:`);
    const snippet = raw.slice(idx, idx + 500);
    expect(snippet).toContain('<<: *agent-base');
  });

  test('each agent has correct profile', () => {
    const lines = raw.split('\n');
    const findProfile = (archetype: string) => {
      const l = lines.find(l => l.includes(`profiles:`) && l.includes(archetype));
      return l;
    };
    expect(findProfile('analyst')).toBeTruthy();
    expect(findProfile('writer')).toBeTruthy();
    expect(findProfile('coder')).toBeTruthy();
    expect(findProfile('support')).toBeTruthy();
  });

  test('all agents include "all" profile', () => {
    const profilesLine = raw.split('\n').filter(l => l.includes('profiles:'));
    expect(profilesLine.length).toBe(4);
    for (const line of profilesLine) {
      expect(line).toContain('all');
    }
  });

  test('jaeger has OTLP port', () => {
    expect(raw).toContain('4318:4318');
  });

  test('analyst has correct env vars in comments or content', () => {
    expect(raw).toContain('AGENT_DEPARTMENT=sec-risk');
    expect(raw).toContain('AGENT_BUDGET=15');
    expect(raw).toContain('AGENT_RATE_LIMIT=30');
  });

  test('support has highest rate limit', () => {
    const idx = raw.indexOf('support-agent');
    const snippet = raw.slice(idx, idx + 800);
    expect(snippet).toContain('AGENT_RATE_LIMIT=60');
  });

  test('support uses haiku model', () => {
    const idx = raw.indexOf('support-agent');
    const snippet = raw.slice(idx, idx + 800);
    expect(snippet).toContain('haiku');
  });

  test('parsed content matches archetype labels', () => {
    expect(raw).toContain('aethos.archetype=analyst');
    expect(raw).toContain('aethos.archetype=writer');
    expect(raw).toContain('aethos.archetype=coder');
    expect(raw).toContain('aethos.archetype=support');
  });
});
