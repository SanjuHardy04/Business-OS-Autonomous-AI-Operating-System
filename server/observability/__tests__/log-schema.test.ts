import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { z } from 'zod';

const TEST_LOG_DIR = join(tmpdir(), `obs-schema-test-${Date.now()}`);

beforeEach(() => {
  if (!existsSync(TEST_LOG_DIR)) mkdirSync(TEST_LOG_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_LOG_DIR;
});

afterEach(() => {
  rmSync(TEST_LOG_DIR, { recursive: true, force: true });
  delete process.env.LOG_DIR;
  delete process.env.LOG_SCHEMA_VALIDATE;
});

function makeRegistry(): any {
  const { LogSchemaRegistry } = require('../log-schema');
  return new LogSchemaRegistry(TEST_LOG_DIR);
}

describe('LogSchema', () => {
  it('registers and retrieves a schema', () => {
    const registry = makeRegistry();
    const schema = z.object({ userId: z.string(), action: z.string() });
    registry.register('auth', schema);
    const retrieved = registry.getSchema('auth');
    expect(retrieved).toBeDefined();
    expect(retrieved).toBe(schema);
  });

  it('returns null for unregistered module', () => {
    const registry = makeRegistry();
    expect(registry.getSchema('unknown')).toBeNull();
  });

  it('overwrites existing schema on re-register', () => {
    const registry = makeRegistry();
    const schema1 = z.object({ a: z.string() });
    const schema2 = z.object({ b: z.number() });
    registry.register('mod', schema1);
    registry.register('mod', schema2);
    expect(registry.getSchema('mod')).toBe(schema2);
  });

  it('lists all registered modules', () => {
    const registry = makeRegistry();
    registry.register('auth', z.object({}));
    registry.register('db', z.object({}));
    registry.register('api', z.object({}));
    const modules = registry.listSchemas();
    expect(modules.sort()).toEqual(['api', 'auth', 'db']);
  });

  it('validates data matching schema', () => {
    const registry = makeRegistry();
    const schema = z.object({ userId: z.string() });
    registry.register('auth', schema);
    const result = registry.validate('auth', { userId: 'abc' });
    expect(result.valid).toBe(true);
    expect(result.errors).toBeNull();
  });

  it('returns validation errors for invalid data', () => {
    const registry = makeRegistry();
    const schema = z.object({ userId: z.string() });
    registry.register('auth', schema);
    const result = registry.validate('auth', { userId: 123 });
    expect(result.valid).toBe(false);
    expect(result.errors).not.toBeNull();
    expect(result.errors!.length).toBeGreaterThan(0);
  });

  it('returns valid=true for unregistered module', () => {
    const registry = makeRegistry();
    const result = registry.validate('unknown', { anything: 'goes' });
    expect(result.valid).toBe(true);
    expect(result.errors).toBeNull();
  });

  it('persists schemas to disk and reloads', () => {
    const registry = makeRegistry();
    const schema = z.object({ name: z.string() });
    registry.register('test', schema);
    registry.saveToDisk();

    const schemaPath = join(TEST_LOG_DIR, 'log-schemas.json');
    expect(existsSync(schemaPath)).toBe(true);

    const raw = readFileSync(schemaPath, 'utf-8');
    const data = JSON.parse(raw);
    expect(data.test).toBeDefined();
    expect(data.test.type).toBe('object');
  });

  it('loads persisted schemas from disk', () => {
    const registry1 = makeRegistry();
    const schema1 = z.object({ x: z.number() });
    registry1.register('mod1', schema1);
    registry1.saveToDisk();

    const registry2 = makeRegistry();
    registry2.loadFromDisk();
    const retrieved = registry2.getSchema('mod1');
    expect(retrieved).toBeDefined();

    const result = registry2.validate('mod1', { x: 42 });
    expect(result.valid).toBe(true);
  });

  it('survives missing persistence file', () => {
    const registry = makeRegistry();
    registry.loadFromDisk();
    expect(registry.listSchemas()).toEqual([]);
  });

  it('survives corrupt persistence file', () => {
    const schemaPath = join(TEST_LOG_DIR, 'log-schemas.json');
    require('fs').writeFileSync(schemaPath, 'not valid json');
    const registry = makeRegistry();
    registry.loadFromDisk();
    expect(registry.listSchemas()).toEqual([]);
  });

  it('returns schemas as plain objects for serialization', () => {
    const registry = makeRegistry();
    const schema = z.object({ id: z.string(), count: z.number().optional() });
    registry.register('test', schema);

    const obj = registry.getSchemaObject('test');
    expect(obj).toBeDefined();
    expect(obj!.type).toBe('object');
    expect(obj!.properties).toBeDefined();
    expect(obj!.properties!.id.type).toBe('string');
    expect(obj!.properties!.count.type).toBe('number');
  });

  it('returns null for getSchemaObject on unregistered module', () => {
    const registry = makeRegistry();
    expect(registry.getSchemaObject('unknown')).toBeNull();
  });

  it('validates with optional env flag LOG_SCHEMA_VALIDATE=true', () => {
    process.env.LOG_SCHEMA_VALIDATE = 'true';
    const registry = makeRegistry();
    const schema = z.object({ required: z.string() });
    registry.register('mod', schema);

    const invalid = registry.validate('mod', { required: 999 });
    expect(invalid.valid).toBe(false);

    const valid = registry.validate('mod', { required: 'yes' });
    expect(valid.valid).toBe(true);
  });

  it('persists and loads complex nested schemas', () => {
    const registry1 = makeRegistry();
    const schema = z.object({
      id: z.string(),
      metadata: z.object({
        tags: z.array(z.string()),
        count: z.number(),
      }),
    });
    registry1.register('complex', schema);
    registry1.saveToDisk();

    const registry2 = makeRegistry();
    registry2.loadFromDisk();
    const retrieved = registry2.getSchema('complex');
    expect(retrieved).toBeDefined();

    const validResult = registry2.validate('complex', { id: 'abc', metadata: { tags: ['a', 'b'], count: 3 } });
    expect(validResult.valid).toBe(true);

    const invalidResult = registry2.validate('complex', { id: 'abc', metadata: 'not-object' });
    expect(invalidResult.valid).toBe(false);
  });

  it('handles empty log directory gracefully', () => {
    const emptyDir = join(tmpdir(), `obs-schema-empty-${Date.now()}`);
    process.env.LOG_DIR = emptyDir;
    const { LogSchemaRegistry } = require('../log-schema');
    const registry = new LogSchemaRegistry(emptyDir);
    registry.loadFromDisk();
    expect(registry.listSchemas()).toEqual([]);
  });
});
