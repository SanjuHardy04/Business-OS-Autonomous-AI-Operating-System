import { describe, test, expect } from 'bun:test';
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { parseFile } from '../parser';

const TMP_DIR = join(import.meta.dirname, '__tmp_parser__');

function writeFixture(name: string, content: string): string {
  if (!existsSync(TMP_DIR)) mkdirSync(TMP_DIR, { recursive: true });
  const fp = join(TMP_DIR, name);
  writeFileSync(fp, content, 'utf-8');
  return fp;
}

function cleanFixtures(): void {
  if (existsSync(TMP_DIR)) rmSync(TMP_DIR, { recursive: true, force: true });
}

describe('parseFile', () => {
  test('extracts a class declaration', () => {
    const fp = writeFixture('class-test.ts', `
export class MyService {
  private name: string;
  doSomething(): void {}
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.entities.length).toBeGreaterThanOrEqual(1);
    const cls = result!.entities.find(e => e.name === 'MyService');
    expect(cls).toBeDefined();
    expect(cls!.type).toBe('class');
    expect(cls!.exported).toBe(true);
    expect(cls!.metadata.methods).toContain('doSomething');
    expect(cls!.metadata.properties).toContain('name');
    cleanFixtures();
  });

  test('extracts abstract class', () => {
    const fp = writeFixture('abstract-test.ts', `
export abstract class BaseAgent {
  abstract run(): void;
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const cls = result!.entities.find(e => e.type === 'class');
    expect(cls).toBeDefined();
    expect(cls!.metadata.isAbstract).toBe(true);
    cleanFixtures();
  });

  test('extracts function declarations', () => {
    const fp = writeFixture('func-test.ts', `
export function greet(name: string): string {
  return "Hello " + name;
}

function helper(): void {}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.entities.length).toBeGreaterThanOrEqual(2);
    const greet = result!.entities.find(e => e.name === 'greet');
    expect(greet).toBeDefined();
    expect(greet!.type).toBe('function');
    expect(greet!.exported).toBe(true);
    const helper = result!.entities.find(e => e.name === 'helper');
    expect(helper).toBeDefined();
    expect(helper!.exported).toBe(false);
    cleanFixtures();
  });

  test('detects async function', () => {
    const fp = writeFixture('async-test.ts', `
export async function fetchData(): Promise<string> {
  return "data";
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const fn = result!.entities.find(e => e.name === 'fetchData');
    expect(fn).toBeDefined();
    expect(fn!.metadata.isAsync).toBe(true);
    cleanFixtures();
  });

  test('extracts interface declarations', () => {
    const fp = writeFixture('interface-test.ts', `
export interface Config {
  port: number;
  host: string;
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const iface = result!.entities.find(e => e.name === 'Config');
    expect(iface).toBeDefined();
    expect(iface!.type).toBe('interface');
    expect(iface!.exported).toBe(true);
    expect(iface!.metadata.properties).toContain('port');
    expect(iface!.metadata.properties).toContain('host');
    cleanFixtures();
  });

  test('extracts type alias declarations', () => {
    const fp = writeFixture('type-test.ts', `
export type Result<T> = { success: boolean; data: T };
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const t = result!.entities.find(e => e.name === 'Result');
    expect(t).toBeDefined();
    expect(t!.type).toBe('type');
    expect(t!.exported).toBe(true);
    expect(t!.metadata.typeParams).toContain('T');
    cleanFixtures();
  });

  test('extracts enum declarations', () => {
    const fp = writeFixture('enum-test.ts', `
export enum Status {
  Active, Inactive, Pending
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const en = result!.entities.find(e => e.name === 'Status');
    expect(en).toBeDefined();
    expect(en!.type).toBe('enum');
    expect(en!.exported).toBe(true);
    expect(en!.metadata.enumMembers).toContain('Active');
    expect(en!.metadata.enumMembers).toContain('Inactive');
    cleanFixtures();
  });

  test('extracts variable declarations', () => {
    const fp = writeFixture('var-test.ts', `
export const MAX_RETRIES = 3;
let counter = 0;
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const maxR = result!.entities.find(e => e.name === 'MAX_RETRIES');
    expect(maxR).toBeDefined();
    expect(maxR!.type).toBe('variable');
    expect(maxR!.exported).toBe(true);
    const cnt = result!.entities.find(e => e.name === 'counter');
    expect(cnt).toBeDefined();
    expect(cnt!.exported).toBe(false);
    cleanFixtures();
  });

  test('extracts imports', () => {
    const fp = writeFixture('imports-test.ts', `
import { Hono } from 'hono';
import { z } from 'zod';
import { existsSync } from 'fs';
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.imports.length).toBe(3);
    expect(result!.imports[0].source).toBe('hono');
    expect(result!.imports[0].namedImports).toContain('Hono');
    expect(result!.imports[1].source).toBe('zod');
    expect(result!.imports[2].source).toBe('fs');
    cleanFixtures();
  });

  test('extracts default imports', () => {
    const fp = writeFixture('default-import-test.ts', `
import fs from 'fs';
import path, { join } from 'path';
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.imports.length).toBe(2);
    expect(result!.imports[0].defaultImport).toBe('fs');
    expect(result!.imports[1].defaultImport).toBe('path');
    expect(result!.imports[1].namedImports).toContain('join');
    cleanFixtures();
  });

  test('extracts named exports', () => {
    const fp = writeFixture('named-export-test.ts', `
export { MyService } from './my-service';
export { Config } from './config';
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.exports.length).toBe(2);
    expect(result!.exports[0].name).toBe('MyService');
    expect(result!.exports[0].isDefault).toBe(false);
    cleanFixtures();
  });

  test('extracts default export function', () => {
    const fp = writeFixture('default-export-test.ts', `
export default function handleRequest(): void {}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.exports.length).toBeGreaterThanOrEqual(1);
    const defExport = result!.exports.find(e => e.isDefault);
    expect(defExport).toBeDefined();
    expect(defExport!.name).toBe('handleRequest');
    cleanFixtures();
  });

  test('extracts generic class with type parameters', () => {
    const fp = writeFixture('generic-test.ts', `
export class Container<T, U> {
  items: T[] = [];
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const cls = result!.entities.find(e => e.name === 'Container');
    expect(cls).toBeDefined();
    expect(cls!.metadata.typeParams).toContain('T');
    expect(cls!.metadata.typeParams).toContain('U');
    cleanFixtures();
  });

  test('handles empty file', () => {
    const fp = writeFixture('empty.ts', ``);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.entities.length).toBe(0);
    expect(result!.imports.length).toBe(0);
    cleanFixtures();
  });

  test('returns null for missing file', () => {
    const result = parseFile('/nonexistent/file.ts');
    expect(result).toBeNull();
  });

  test('handles file with only comments', () => {
    const fp = writeFixture('comments.ts', `
// This is a comment
/* Block comment */
// Another comment
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.entities.length).toBe(0);
    cleanFixtures();
  });

  test('extracts interface extending another', () => {
    const fp = writeFixture('extends-test.ts', `
interface Base { id: string }
export interface Extended extends Base {
  name: string;
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    const ext = result!.entities.find(e => e.name === 'Extended');
    expect(ext).toBeDefined();
    expect(ext!.type).toBe('interface');
    expect(ext!.exported).toBe(true);
    expect(ext!.metadata.properties).toContain('name');
    cleanFixtures();
  });

  test('extracts types from .tsx file', () => {
    const fp = writeFixture('component.tsx', `
export interface Props {
  title: string;
}
export function MyComponent(props: Props): JSX.Element {
  return <div>{props.title}</div>;
}
`);
    const result = parseFile(fp);
    expect(result).not.toBeNull();
    expect(result!.entities.length).toBeGreaterThanOrEqual(2);
    const iface = result!.entities.find(e => e.name === 'Props');
    expect(iface).toBeDefined();
    expect(iface!.type).toBe('interface');
    const fn = result!.entities.find(e => e.name === 'MyComponent');
    expect(fn).toBeDefined();
    expect(fn!.type).toBe('function');
    cleanFixtures();
  });
});
