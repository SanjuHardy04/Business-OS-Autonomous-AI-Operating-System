import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { homedir } from 'os';
import { observabilityConfig } from './config';

interface ValidationResult {
  valid: boolean;
  errors: string[] | null;
}

function getLogDir(): string {
  return observabilityConfig.LOG_DIR || process.env.LOG_DIR || join(homedir(), '.business-os', 'logs');
}

function getZod(): any {
  return require('zod');
}

export class LogSchemaRegistry {
  private schemas = new Map<string, any>();
  private persistencePath: string;

  constructor(persistenceDir?: string) {
    const dir = persistenceDir || getLogDir();
    this.persistencePath = join(dir, 'log-schemas.json');
  }

  register(module: string, schema: any): void {
    this.schemas.set(module, schema);
  }

  getSchema(module: string): any {
    return this.schemas.get(module) || null;
  }

  listSchemas(): string[] {
    return Array.from(this.schemas.keys());
  }

  validate(module: string, data: unknown): ValidationResult {
    const schema = this.schemas.get(module);
    if (!schema) return { valid: true, errors: null };

    const result = schema.safeParse(data);
    if (result.success) return { valid: true, errors: null };

    return {
      valid: false,
      errors: result.error.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`),
    };
  }

  getSchemaObject(module: string): Record<string, unknown> | null {
    const schema = this.schemas.get(module);
    if (!schema) return null;
    return describeZodSchema(schema);
  }

  saveToDisk(): void {
    try {
      const obj: Record<string, unknown> = {};
      for (const [module, schema] of this.schemas) {
        obj[module] = describeZodSchema(schema);
      }
      const dir = dirname(this.persistencePath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      writeFileSync(this.persistencePath, JSON.stringify(obj, null, 2), 'utf-8');
    } catch {
      // best-effort persistence
    }
  }

  loadFromDisk(): void {
    try {
      if (!existsSync(this.persistencePath)) return;
      const raw = readFileSync(this.persistencePath, 'utf-8');
      const data = JSON.parse(raw);
      if (typeof data !== 'object' || data === null) return;
      for (const [module, desc] of Object.entries(data)) {
        const schema = zodSchemaFromDescription(desc as Record<string, unknown>);
        if (schema) this.schemas.set(module, schema);
      }
    } catch {
      // best-effort load
    }
  }
}

function describeZodSchema(schema: any): Record<string, unknown> {
  const description: Record<string, unknown> = {};
  try {
    const def = schema._def;
    if (!def) { description.type = 'unknown'; return description; }

    const type: string = def.type || 'unknown';
    description.type = type;

    if (type === 'object' && def.shape) {
      const shape = typeof def.shape === 'function' ? def.shape() : def.shape;
      const properties: Record<string, unknown> = {};
      for (const [key, fieldSchema] of Object.entries(shape)) {
        properties[key] = describeZodSchema(fieldSchema);
      }
      description.properties = properties;
    }

    if (type === 'array' && def.element) {
      description.items = describeZodSchema(def.element);
    }

    if (type === 'optional' && def.innerType) {
      Object.assign(description, describeZodSchema(def.innerType));
      description.optional = true;
      if (!description.type || description.type === 'optional') {
        description.type = 'unknown';
      }
    }
  } catch {
    description.type = 'unknown';
  }
  return description;
}

function zodSchemaFromDescription(desc: Record<string, unknown>): any | null {
  try {
    const z = getZod();
    const type = desc.type as string;

    if (type === 'object' && desc.properties) {
      const shape: Record<string, any> = {};
      for (const [key, prop] of Object.entries(desc.properties as Record<string, unknown>)) {
        const inner = zodSchemaFromDescription(prop as Record<string, unknown>);
        shape[key] = inner || z.unknown();
      }
      return z.object(shape);
    }

    if (type === 'string') return z.string();
    if (type === 'number') return z.number();
    if (type === 'boolean') return z.boolean();
    if (type === 'array' && desc.items) {
      const inner = zodSchemaFromDescription(desc.items as Record<string, unknown>);
      return z.array(inner || z.unknown());
    }

    return null;
  } catch {
    return null;
  }
}

export function shouldValidateSchema(): boolean {
  return process.env.LOG_SCHEMA_VALIDATE === 'true';
}
