import type { Tool } from '../types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ValidationRule {
  type?: 'string' | 'number' | 'boolean' | 'array' | 'object';
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  maximum?: number;
  minimum?: number;
  enum?: unknown[];
  pattern?: string;
  properties?: Record<string, ValidationRule>;
  items?: ValidationRule;
  description?: string;
}

const PATH_TRAVERSAL_PATTERNS = [
  /\.\.\//,
  /\.\.\\/,
  /\.\.%2f/i,
  /\.\.%5c/i,
  /~\/\.\./,
  /\/etc\/(passwd|shadow|hosts)/i,
  /^\/var\//,
  /^\/root\//,
  /^C:\\/i,
  /^\/proc\//,
];

const DANGEROUS_PATTERNS = [
  /<script[\s>]/i,
  /javascript:/i,
  /onerror\s*=/i,
  /onload\s*=/i,
  /\(\)\s*\{/,
  /process\.env/i,
  /require\(/,
  /import\(/,
  /eval\(/i,
  /exec\(/i,
  /spawn\(/i,
  /child_process/i,
  /`.*\$\{.*`/,
];

export function detectPathTraversal(value: string): boolean {
  return PATH_TRAVERSAL_PATTERNS.some(p => p.test(value));
}

export function detectDangerousPatterns(value: string): boolean {
  return DANGEROUS_PATTERNS.some(p => p.test(value));
}

export function findPathTraversalInArgs(
  args: Record<string, unknown>,
  pathKeys?: string[],
): string[] {
  const errors: string[] = [];
  const keys = pathKeys || ['path', 'filePath', 'file', 'directory', 'dir', 'filename', 'source', 'destination', 'target', 'src', 'dest'];
  for (const key of keys) {
    const val = args[key];
    if (typeof val === 'string' && detectPathTraversal(val)) {
      errors.push(`Path traversal detected in "${key}": "${val}"`);
    }
  }
  return errors;
}

export function validateType(value: unknown, expectedType: string, key: string): string | null {
  switch (expectedType) {
    case 'string':
      if (typeof value !== 'string') return `"${key}" must be a string, got ${typeof value}`;
      break;
    case 'number':
      if (typeof value !== 'number') return `"${key}" must be a number, got ${typeof value}`;
      break;
    case 'boolean':
      if (typeof value !== 'boolean') return `"${key}" must be a boolean, got ${typeof value}`;
      break;
    case 'array':
      if (!Array.isArray(value)) return `"${key}" must be an array, got ${typeof value}`;
      break;
    case 'object':
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return `"${key}" must be an object, got ${typeof value}`;
      }
      break;
  }
  return null;
}

export function validateArgsAgainstSchema(
  args: Record<string, unknown>,
  schema: Record<string, ValidationRule>,
  path: string = '',
): string[] {
  const errors: string[] = [];

  for (const [key, rule] of Object.entries(schema)) {
    const fullKey = path ? `${path}.${key}` : key;
    const value = args[key];

    if (value === undefined || value === null) {
      if (rule.required) {
        errors.push(`Missing required parameter "${fullKey}"`);
      }
      continue;
    }

    if (rule.type) {
      const typeErr = validateType(value, rule.type, fullKey);
      if (typeErr) {
        errors.push(typeErr);
        continue;
      }
    }

    if (typeof value === 'string') {
      if (rule.maxLength !== undefined && value.length > rule.maxLength) {
        errors.push(`"${fullKey}" exceeds max length ${rule.maxLength} (${value.length})`);
      }
      if (rule.minLength !== undefined && value.length < rule.minLength) {
        errors.push(`"${fullKey}" is below min length ${rule.minLength} (${value.length})`);
      }
      if (rule.pattern && !new RegExp(rule.pattern).test(value)) {
        errors.push(`"${fullKey}" does not match pattern ${rule.pattern}`);
      }
    }

    if (typeof value === 'number') {
      if (rule.maximum !== undefined && value > rule.maximum) {
        errors.push(`"${fullKey}" exceeds maximum ${rule.maximum} (${value})`);
      }
      if (rule.minimum !== undefined && value < rule.minimum) {
        errors.push(`"${fullKey}" is below minimum ${rule.minimum} (${value})`);
      }
    }

    if (rule.enum !== undefined && !rule.enum.includes(value)) {
      errors.push(`"${fullKey}" must be one of [${rule.enum.join(', ')}], got "${value}"`);
    }

    if (rule.type === 'array' && Array.isArray(value) && rule.items) {
      value.forEach((item, i) => {
        const itemErrors = validateArgsAgainstSchema(
          typeof item === 'object' && item !== null ? item as Record<string, unknown> : {},
          rule.items?.properties || {},
          `${fullKey}[${i}]`,
        );
        errors.push(...itemErrors);
      });
    }
    if (rule.type === 'object' && rule.properties && typeof value === 'object' && value !== null) {
      const objErrors = validateArgsAgainstSchema(
        value as Record<string, unknown>,
        rule.properties,
        fullKey,
      );
      errors.push(...objErrors);
    }
  }

  return errors;
}

export function validateToolArgs(
  args: Record<string, unknown>,
  tool: Pick<Tool, 'name' | 'parameters'>,
  options?: {
    maxStringLength?: number;
    checkPathTraversal?: boolean;
    checkDangerousPatterns?: boolean;
    pathKeys?: string[];
  },
): ValidationResult {
  const errors: string[] = [];
  const maxLen = options?.maxStringLength ?? 10000;

  const schema = (tool.parameters || {}) as Record<string, ValidationRule>;

  const schemaErrors = validateArgsAgainstSchema(args, schema);
  errors.push(...schemaErrors);

  for (const [key, val] of Object.entries(args)) {
    if (typeof val === 'string') {
      if (val.length > maxLen) {
        errors.push(`"${key}" exceeds max string length ${maxLen} (${val.length})`);
      }
      if (options?.checkPathTraversal !== false && detectPathTraversal(val)) {
        errors.push(`Path traversal detected in "${key}": "${val}"`);
      }
      if (options?.checkDangerousPatterns && detectDangerousPatterns(val)) {
        errors.push(`Dangerous pattern detected in "${key}"`);
      }
    }
  }

  const ptErrors = findPathTraversalInArgs(args, options?.pathKeys);
  errors.push(...ptErrors);

  return { valid: errors.length === 0, errors };
}
