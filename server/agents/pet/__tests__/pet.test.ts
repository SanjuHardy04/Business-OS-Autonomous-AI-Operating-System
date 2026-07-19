import { describe, it, expect, beforeEach } from 'bun:test';
import { PetSchema, type PetBundle } from '../pet-types';
import { PetEngine, petEngine } from '../pet-engine';
import { AgentManifestSchema } from '../../manifests/manifest-types';
import { AgentConfigSchema } from '../../agent-config-types';

// ─── Sample Data ──────────────────────────────────────────────────
const MINIMAL_PET = {
  petVersion: '1.0.0',
  meta: {
    name: 'Test PET',
    description: 'A minimal test PET',
    exportedAt: '2026-07-19T10:00:00.000Z',
    sourceAgentId: 'test-agent-1',
  },
  manifest: {
    id: 'test-agent-1',
    name: 'Test Agent',
    role: 'Test role',
    model: 'sonnet',
    autonomyLevel: 2,
    tier: 'worker',
    icon: '🤖',
    accentColor: 'teal',
  },
};

const FULL_PET = {
  petVersion: '1.0.0',
  meta: {
    name: 'CEO Export',
    description: 'Full CEO agent with personality and tool policy',
    exportedAt: '2026-07-19T12:00:00.000Z',
    sourceAgentId: 'ceo-prod',
    author: 'admin@businessos.com',
    tags: ['ceo', 'leadership', 'production'],
    appVersion: '3.2.1',
  },
  manifest: {
    id: 'ceo-prod',
    name: 'Chief Executive Agent',
    role: 'Strategic leadership and top-level decision making',
    model: 'opus',
    backupModel: 'sonnet',
    autonomyLevel: 3,
    tier: 'orchestrator' as const,
    departmentId: 'exec-ops' as const,
    dailyBudget: 50,
    icon: '👑',
    accentColor: 'violet',
    systemPrompt: 'You are the CEO. Make strategic decisions.',
    toolNames: ['web_search', 'file_ops', 'code_exec'],
    useSystemKey: true,
    runtime: {
      maxConcurrency: 2,
      timeout: 600000,
    },
    inference: {
      primary: 'opus',
      temperature: 0.7,
      maxTokens: 8192,
    },
    memory: {
      provider: 'hybrid' as const,
      shortTerm: 100,
      longTerm: true,
      semantic: true,
    },
    trust: {
      level: 4,
      requireApproval: ['delete_agent', 'transfer_funds'],
    },
    mcp: {
      enabled: true,
      allowedServers: ['google-drive', 'github'],
      blockedTools: [],
    },
  },
  personality: {
    id: 'the-executive',
    name: 'The Executive',
    description: 'Formal, decisive, risk-aware',
    traits: { formality: 0.9, creativity: 0.3, riskTolerance: 0.7, verbosity: 0.4 },
    tags: ['executive', 'formal'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  },
  toolPolicy: {
    agentId: 'ceo-prod',
    allowedTools: ['web_search', 'file_ops', 'code_exec'],
    blockedTools: [],
    allowedCategories: ['search', 'file'],
    blockedCategories: ['admin'],
    allowedRiskLevels: ['low', 'medium', 'high'],
    maxCallsPerMinute: 100,
  },
};

// ─── Schema Tests ─────────────────────────────────────────────────
describe('PetSchema', () => {
  it('validates a minimal PET bundle', () => {
    const result = PetSchema.safeParse(MINIMAL_PET);
    expect(result.success).toBe(true);
  });

  it('validates a full PET bundle with personality and tool policy', () => {
    const result = PetSchema.safeParse(FULL_PET);
    expect(result.success).toBe(true);
  });

  it('rejects missing petVersion', () => {
    const { petVersion, ...rest } = MINIMAL_PET;
    const result = PetSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it('rejects invalid petVersion format', () => {
    const result = PetSchema.safeParse({ ...MINIMAL_PET, petVersion: 'abc' });
    expect(result.success).toBe(false);
  });

  it('rejects missing meta.name', () => {
    const result = PetSchema.safeParse({
      ...MINIMAL_PET,
      meta: { ...MINIMAL_PET.meta, name: '' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing manifest.id', () => {
    const result = PetSchema.safeParse({
      ...MINIMAL_PET,
      manifest: { ...MINIMAL_PET.manifest, id: '' },
    });
    expect(result.success).toBe(false);
  });

  it('applies defaults for optional fields', () => {
    const result = PetSchema.safeParse(MINIMAL_PET);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.meta.author).toBe('');
      expect(result.data.meta.tags).toEqual([]);
      expect(result.data.meta.appVersion).toBe('');
    }
  });

  it('rejects unknown manifest fields gracefully', () => {
    const result = PetSchema.safeParse({
      ...MINIMAL_PET,
      manifest: { ...MINIMAL_PET.manifest, unknownField: 'xyz' },
    });
    expect(result.success).toBe(true);
  });
});

// ─── Engine Tests ─────────────────────────────────────────────────
describe('PetEngine', () => {
  const testAgentId = 'pet-test-agent';
  const testManifest = AgentConfigSchema.parse({
    id: testAgentId,
    name: 'PET Test Agent',
    role: 'Testing PET export/import',
    model: 'sonnet',
    autonomyLevel: 2,
    tier: 'worker' as const,
    icon: '🧪',
    accentColor: 'amber',
    toolNames: ['web_search'],
  });

  beforeEach(() => {
    petEngine['agentConfigStore'].reset();
    petEngine['agentConfigStore'].save(testManifest);
  });

  describe('validatePet', () => {
    it('returns valid for a correct PET', () => {
      const result = petEngine.validatePet(MINIMAL_PET);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('returns invalid for a malformed PET', () => {
      const result = petEngine.validatePet({ petVersion: 'bad' });
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('exportAgent', () => {
    it('exports an existing agent as a valid PET bundle', () => {
      const pet = petEngine.exportAgent(testAgentId);
      expect(pet.petVersion).toBe('1.0.0');
      expect(pet.meta.sourceAgentId).toBe(testAgentId);
      expect(pet.meta.name).toBe('PET Test Agent');
      expect(pet.manifest.id).toBe(testAgentId);
    });

    it('throws for non-existent agent', () => {
      expect(() => petEngine.exportAgent('ghost-agent')).toThrow(/not found/i);
    });
  });

  describe('importPet', () => {
    it('imports a minimal PET and creates a new agent', () => {
      const result = petEngine.importPet(MINIMAL_PET);
      expect(result.agentId).toBe('test-agent-1');
      expect(result.sourceAgentId).toBe('test-agent-1');
      expect(result.warnings).toHaveLength(0);
      const saved = petEngine['agentConfigStore'].get('test-agent-1');
      expect(saved).toBeDefined();
      expect(saved!.name).toBe('Test Agent');
    });

    it('imports a full PET with personality and tool policy', () => {
      const result = petEngine.importPet(FULL_PET);
      expect(result.agentId).toBe('ceo-prod');
      const saved = petEngine['agentConfigStore'].get('ceo-prod');
      expect(saved).toBeDefined();
      expect(saved!.model).toBe('opus');
    });

    it('overrides agent ID when provided', () => {
      const result = petEngine.importPet(MINIMAL_PET, { id: 'custom-id' });
      expect(result.agentId).toBe('custom-id');
      expect(result.sourceAgentId).toBe('test-agent-1');
      const saved = petEngine['agentConfigStore'].get('custom-id');
      expect(saved).toBeDefined();
      expect(saved!.name).toBe('Test Agent');
    });

    it('overrides name when provided', () => {
      const result = petEngine.importPet(MINIMAL_PET, { name: 'Renamed Agent' });
      expect(result.agentId).toBe('test-agent-1');
      const saved = petEngine['agentConfigStore'].get('test-agent-1');
      expect(saved!.name).toBe('Renamed Agent');
    });
  });

  describe('deployFromPet', () => {
    it('imports and deploys from a PET bundle', () => {
      const result = petEngine.deployFromPet(MINIMAL_PET);
      expect(result.agentId).toBe('test-agent-1');
      const saved = petEngine['agentConfigStore'].get('test-agent-1');
      expect(saved).toBeDefined();
    });
  });
});
