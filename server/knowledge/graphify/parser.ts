import { existsSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';
import { logger } from '../../observability/logger';
import type { GraphNodeType, GraphNodeMetadata } from './types';

export interface ParsedEntity {
  type: GraphNodeType;
  name: string;
  lineStart: number;
  lineEnd: number;
  exported: boolean;
  defaultExport: boolean;
  metadata: GraphNodeMetadata;
}

export interface ParsedImport {
  source: string;
  namedImports: string[];
  defaultImport: string | null;
}

export interface ParsedExport {
  name: string;
  isDefault: boolean;
}

export interface ParseResult {
  filePath: string;
  entities: ParsedEntity[];
  imports: ParsedImport[];
  exports: ParsedExport[];
}

function log(level: string, msg: string, extra?: unknown) {
  const ts_ = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('graphify-parser', `[${ts_}] [${level}] ${msg}${extraStr}`);
}

function isExported(node: ts.Declaration): boolean {
  return (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;
}

function isDefaultExport(node: ts.Declaration): boolean {
  return (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Default) !== 0;
}

function isAsync(node: ts.FunctionLikeDeclaration): boolean {
  return !!(node.modifiers?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword));
}

function getTypeParamNames(node: { typeParameters?: ts.NodeArray<ts.TypeParameterDeclaration> }): string[] {
  return node.typeParameters?.map(tp => tp.name.text) ?? [];
}

function getPropertyNames(node: ts.InterfaceDeclaration | ts.ClassLikeDeclaration): string[] {
  return node.members
    .filter(m => ts.isPropertySignature(m) || ts.isPropertyDeclaration(m))
    .map(m => (m.name as ts.Identifier)?.text ?? '')
    .filter(Boolean);
}

function getMethodNames(node: ts.ClassLikeDeclaration): string[] {
  return node.members
    .filter(m => ts.isMethodDeclaration(m))
    .map(m => (m.name as ts.Identifier)?.text ?? '')
    .filter(Boolean);
}

function getExtendsNames(node: ts.InterfaceDeclaration | ts.ClassLikeDeclaration): string[] {
  const clauses = node.heritageClauses ?? ts.factory.createNodeArray();
  const extendsClause = clauses.find(c => c.token === ts.SyntaxKind.ExtendsKeyword);
  if (!extendsClause) return [];
  return extendsClause.types.map(t => {
    const name = t.expression as ts.Identifier;
    return name.text;
  });
}

function getImplementsNames(node: ts.ClassLikeDeclaration): string[] {
  const clauses = node.heritageClauses ?? ts.factory.createNodeArray();
  const implClause = clauses.find(c => c.token === ts.SyntaxKind.ImplementsKeyword);
  if (!implClause) return [];
  return implClause.types.map(t => {
    const name = t.expression as ts.Identifier;
    return name.text;
  });
}

function getEnumMembers(node: ts.EnumDeclaration): string[] {
  return node.members.map(m => (m.name as ts.Identifier)?.text ?? '').filter(Boolean);
}

function getLineNumber(sourceFile: ts.SourceFile, pos: number): number {
  return sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
}

function visitNode(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  entities: ParsedEntity[],
): void {
  const lineStart = getLineNumber(sourceFile, node.getStart(sourceFile));
  const lineEnd = getLineNumber(sourceFile, node.getEnd());

  if (ts.isClassDeclaration(node) && node.name) {
    entities.push({
      type: 'class',
      name: node.name.text,
      lineStart,
      lineEnd,
      exported: isExported(node),
      defaultExport: isDefaultExport(node),
      metadata: {
        methods: getMethodNames(node),
        properties: getPropertyNames(node),
        typeParams: getTypeParamNames(node),
        isAbstract: !!(node.modifiers?.some(m => m.kind === ts.SyntaxKind.AbstractKeyword)),
        isAsync: false,
        enumMembers: [],
      },
    });
  }

  if (ts.isFunctionDeclaration(node) && node.name) {
    entities.push({
      type: 'function',
      name: node.name.text,
      lineStart,
      lineEnd,
      exported: isExported(node),
      defaultExport: isDefaultExport(node),
      metadata: {
        methods: [],
        properties: [],
        typeParams: getTypeParamNames(node),
        isAbstract: false,
        isAsync: isAsync(node),
        enumMembers: [],
      },
    });
  }

  if (ts.isInterfaceDeclaration(node) && node.name) {
    entities.push({
      type: 'interface',
      name: node.name.text,
      lineStart,
      lineEnd,
      exported: isExported(node),
      defaultExport: isDefaultExport(node),
      metadata: {
        methods: [],
        properties: getPropertyNames(node),
        typeParams: getTypeParamNames(node),
        isAbstract: false,
        isAsync: false,
        enumMembers: [],
      },
    });
  }

  if (ts.isTypeAliasDeclaration(node) && node.name) {
    entities.push({
      type: 'type',
      name: node.name.text,
      lineStart,
      lineEnd,
      exported: isExported(node),
      defaultExport: isDefaultExport(node),
      metadata: {
        methods: [], properties: [],
        typeParams: getTypeParamNames(node),
        isAbstract: false, isAsync: false, enumMembers: [],
      },
    });
  }

  if (ts.isEnumDeclaration(node) && node.name) {
    entities.push({
      type: 'enum',
      name: node.name.text,
      lineStart,
      lineEnd,
      exported: isExported(node),
      defaultExport: isDefaultExport(node),
      metadata: {
        methods: [], properties: [], typeParams: [],
        isAbstract: false, isAsync: false,
        enumMembers: getEnumMembers(node),
      },
    });
  }

  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
    const parent = node.parent;
    const isExport = ts.isVariableStatement(parent.parent)
      && isExported(parent.parent as unknown as ts.Declaration);
    entities.push({
      type: 'variable',
      name: node.name.text,
      lineStart,
      lineEnd,
      exported: isExport,
      defaultExport: false,
      metadata: {
        methods: [], properties: [], typeParams: [],
        isAbstract: false, isAsync: false, enumMembers: [],
      },
    });
  }

  ts.forEachChild(node, child => visitNode(child, sourceFile, entities));
}

function extractImports(
  sourceFile: ts.SourceFile,
): ParsedImport[] {
  const imports: ParsedImport[] = [];
  ts.forEachChild(sourceFile, node => {
    if (ts.isImportDeclaration(node)) {
      const moduleSpecifier = (node.moduleSpecifier as ts.StringLiteral).text;
      const namedImports: string[] = [];
      let defaultImport: string | null = null;

      if (node.importClause) {
        if (node.importClause.name) {
          defaultImport = node.importClause.name.text;
        }
        if (node.importClause.namedBindings) {
          const bindings = node.importClause.namedBindings;
          if (ts.isNamedImports(bindings)) {
            for (const el of bindings.elements) {
              namedImports.push((el.name as ts.Identifier).text);
            }
          }
        }
      }

      imports.push({ source: moduleSpecifier, namedImports, defaultImport });
    }
  });
  return imports;
}

function extractExports(
  sourceFile: ts.SourceFile,
): ParsedExport[] {
  const exports: ParsedExport[] = [];
  ts.forEachChild(sourceFile, node => {
    if (ts.isExportDeclaration(node)) {
      if (node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const spec of node.exportClause.elements) {
          exports.push({ name: spec.name.text, isDefault: false });
        }
      }
    }
    if (
      (ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node))
      && node.name && isDefaultExport(node as ts.Declaration)
    ) {
      exports.push({ name: node.name.text, isDefault: true });
    }
  });
  return exports;
}

export function parseFile(filePath: string): ParseResult | null {
  try {
    if (!existsSync(filePath)) {
      log('WARN', `File not found: ${filePath}`);
      return null;
    }

    const sourceText = readFileSync(filePath, 'utf-8');
    const sourceFile = ts.createSourceFile(
      filePath,
      sourceText,
      ts.ScriptTarget.Latest,
      true,
    );

    const sourceDiagnostics = (sourceFile as unknown as { parseDiagnostics?: ts.Diagnostic[] }).parseDiagnostics;
    if (sourceDiagnostics?.length) {
      const errors = sourceDiagnostics.filter(d => d.category === ts.DiagnosticCategory.Error);
      if (errors.length > 0) {
        log('WARN', `Parse errors in ${filePath}`, {
          count: errors.length,
          first: errors[0].messageText,
        });
      }
    }

    const entities: ParsedEntity[] = [];
    ts.forEachChild(sourceFile, node => visitNode(node, sourceFile, entities));

    const imports = extractImports(sourceFile);
    const exports = extractExports(sourceFile);

    return { filePath, entities, imports, exports };
  } catch (err) {
    log('ERROR', `Failed to parse ${filePath}`, {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export function parseDirectory(
  dirPath: string,
  projectRoot: string,
  excludePatterns: string[] = ['**/node_modules/**', '**/dist/**', '**/__tests__/**', '**/*.d.ts'],
  maxFileSize: number = 100_000,
): ParseResult[] {
  const results: ParseResult[] = [];

  function shouldExclude(filePath: string): boolean {
    const rel = relative(projectRoot, filePath).replace(/\\/g, '/');
    for (const pattern of excludePatterns) {
      const regex = new RegExp(
        '^' + pattern
          .replace(/\*\*/g, '.*')
          .replace(/\*/g, '[^/]*')
          .replace(/\?/g, '.')
          .replace(/\./g, '\\.')
          .replace(/\//g, '[/\\\\]') + '$',
      );
      if (regex.test(rel)) return true;
    }
    return false;
  }

  function walk(dir: string): void {
    let entries: string[];
    try {
      entries = require('fs').readdirSync(dir);
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = join(dir, entry);
      try {
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
          if (!shouldExclude(fullPath)) walk(fullPath);
        } else if (
          stat.isFile()
          && (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx'))
          && !fullPath.endsWith('.d.ts')
          && stat.size <= maxFileSize
        ) {
          if (!shouldExclude(fullPath)) {
            const result = parseFile(fullPath);
            if (result) results.push(result);
          }
        }
      } catch {
        // skip inaccessible files
      }
    }
  }

  walk(dirPath);
  return results;
}
