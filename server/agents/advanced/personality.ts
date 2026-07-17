import { z } from 'zod';

// ─── Trait Schema ────────────────────────────────────────────────
export const TRAIT_NAMES = ['formality', 'creativity', 'riskTolerance', 'verbosity'] as const;
export type TraitName = typeof TRAIT_NAMES[number];

export const PersonalityTraitsSchema = z.object({
  formality: z.number().min(0).max(1),
  creativity: z.number().min(0).max(1),
  riskTolerance: z.number().min(0).max(1),
  verbosity: z.number().min(0).max(1),
});
export type PersonalityTraits = z.infer<typeof PersonalityTraitsSchema>;

export const DEFAULT_TRAITS: PersonalityTraits = {
  formality: 0.5,
  creativity: 0.5,
  riskTolerance: 0.5,
  verbosity: 0.5,
};

// ─── Profile Schema ──────────────────────────────────────────────
export const PersonalityProfileSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Profile ID must be lowercase alphanumeric with dashes'),
  name: z.string().min(1).max(128),
  description: z.string().max(512).default(''),
  traits: PersonalityTraitsSchema,
  tags: z.array(z.string().min(1)).default([]),
  createdAt: z.string().default(() => new Date().toISOString()),
  updatedAt: z.string().default(() => new Date().toISOString()),
});
export type PersonalityProfile = z.infer<typeof PersonalityProfileSchema>;

// ─── Assignment Schema ────────────────────────────────────────────
export const PersonalityAssignmentSchema = z.object({
  agentId: z.string().min(1).max(64),
  profileId: z.string().min(1).max(64),
  assignedAt: z.string(),
});
export type PersonalityAssignment = z.infer<typeof PersonalityAssignmentSchema>;

// ─── Config Schema ────────────────────────────────────────────────
export const PersonalityConfigSchema = z.object({
  maxProfiles: z.number().int().positive().default(100),
  defaultFormality: z.number().min(0).max(1).default(0.5),
  defaultCreativity: z.number().min(0).max(1).default(0.5),
  defaultRiskTolerance: z.number().min(0).max(1).default(0.5),
  defaultVerbosity: z.number().min(0).max(1).default(0.5),
  enabled: z.boolean().default(true),
});
export type PersonalityConfig = z.infer<typeof PersonalityConfigSchema>;

export const DEFAULT_PERSONALITY_CONFIG: PersonalityConfig = {
  maxProfiles: 100,
  defaultFormality: 0.5,
  defaultCreativity: 0.5,
  defaultRiskTolerance: 0.5,
  defaultVerbosity: 0.5,
  enabled: true,
};

// ─── Create / Update Input Types ────────────────────────────────
export interface CreatePersonalityProfileInput {
  id: string;
  name: string;
  description?: string;
  traits: PersonalityTraits;
  tags?: string[];
}

export interface UpdatePersonalityProfileInput {
  name?: string;
  description?: string;
  traits?: Partial<PersonalityTraits>;
  tags?: string[];
}

// ─── Trait → Prompt Label Mapping ───────────────────────────────
const TRAIT_PROMPT_MAP: Record<TraitName, { high: string; low: string; descriptorHigh: string; descriptorLow: string }> = {
  formality: {
    high: 'Use formal, professional language. Avoid slang, contractions, and casual expressions. Address the user with respect.',
    low: 'Use casual, conversational language. Feel free to use contractions, slang, and relaxed expressions.',
    descriptorHigh: 'Formal',
    descriptorLow: 'Casual',
  },
  creativity: {
    high: 'Be creative and exploratory. Suggest novel approaches, think outside the box, and propose innovative solutions. Divergent thinking is encouraged.',
    low: 'Be conservative and data-driven. Stick to proven approaches and established patterns. Prioritize accuracy and predictability over novelty.',
    descriptorHigh: 'Creative',
    descriptorLow: 'Conservative',
  },
  riskTolerance: {
    high: 'Be bold and decisive. Recommend ambitious actions and aggressive strategies. It is better to seize opportunities than to play it safe.',
    low: 'Be cautious and risk-averse. Prioritize safety, compliance, and proven methods. Thoroughly assess downsides before recommending action.',
    descriptorHigh: 'Bold',
    descriptorLow: 'Cautious',
  },
  verbosity: {
    high: 'Be thorough and detailed. Provide comprehensive explanations, elaborate on reasoning, and include supporting context.',
    low: 'Be concise and direct. Provide brief, to-the-point answers. Avoid unnecessary elaboration.',
    descriptorHigh: 'Verbose',
    descriptorLow: 'Concise',
  },
};

// ─── Personality Engine ──────────────────────────────────────────
export class PersonalityEngine {
  private config: PersonalityConfig;
  private profiles = new Map<string, PersonalityProfile>();
  private assignments = new Map<string, PersonalityAssignment>();

  constructor(config?: Partial<PersonalityConfig>) {
    this.config = PersonalityConfigSchema.parse(config ?? {});
  }

  // ─── Config ──────────────────────────────────────────────────
  getConfig(): PersonalityConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<PersonalityConfig>): PersonalityConfig {
    this.config = PersonalityConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  // ─── Profile CRUD ────────────────────────────────────────────
  createProfile(input: CreatePersonalityProfileInput): PersonalityProfile {
    if (this.profiles.has(input.id)) {
      throw new Error(`Profile already exists: ${input.id}`);
    }
    if (this.profiles.size >= this.config.maxProfiles) {
      throw new Error(`Max profiles reached (${this.config.maxProfiles})`);
    }

    const now = new Date().toISOString();
    const profile: PersonalityProfile = {
      id: input.id,
      name: input.name,
      description: input.description ?? '',
      traits: input.traits,
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
    };

    this.profiles.set(input.id, profile);
    return { ...profile };
  }

  getProfile(id: string): PersonalityProfile | undefined {
    return this.profiles.get(id);
  }

  listProfiles(): PersonalityProfile[] {
    return Array.from(this.profiles.values());
  }

  updateProfile(id: string, input: UpdatePersonalityProfileInput): PersonalityProfile {
    const existing = this.profiles.get(id);
    if (!existing) {
      throw new Error(`Profile not found: ${id}`);
    }

    const updated: PersonalityProfile = {
      ...existing,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      traits: input.traits ? { ...existing.traits, ...input.traits } : existing.traits,
      tags: input.tags ?? existing.tags,
      updatedAt: new Date().toISOString(),
    };

    this.profiles.set(id, updated);
    return { ...updated };
  }

  deleteProfile(id: string): boolean {
    this.assignments.forEach((assignment, agentId) => {
      if (assignment.profileId === id) this.assignments.delete(agentId);
    });
    return this.profiles.delete(id);
  }

  // ─── Assignment ──────────────────────────────────────────────
  assignProfile(agentId: string, profileId: string): PersonalityAssignment {
    if (!this.profiles.has(profileId)) {
      throw new Error(`Profile not found: ${profileId}`);
    }

    const assignment: PersonalityAssignment = {
      agentId,
      profileId,
      assignedAt: new Date().toISOString(),
    };

    this.assignments.set(agentId, assignment);
    return { ...assignment };
  }

  unassignProfile(agentId: string): boolean {
    return this.assignments.delete(agentId);
  }

  getAgentProfile(agentId: string): PersonalityProfile | undefined {
    const assignment = this.assignments.get(agentId);
    if (!assignment) return undefined;
    return this.profiles.get(assignment.profileId);
  }

  getAgentProfileId(agentId: string): string | undefined {
    return this.assignments.get(agentId)?.profileId;
  }

  listAssignments(): PersonalityAssignment[] {
    return Array.from(this.assignments.values());
  }

  // ─── Prompt Influence ──────────────────────────────────────
  buildPromptInfluence(profileId: string): string {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new Error(`Profile not found: ${profileId}`);
    }

    const lines: string[] = [];
    lines.push(`[Personality: ${profile.name}]`);
    if (profile.description) {
      lines.push(`Description: ${profile.description}`);
    }

    const traits = profile.traits;
    const descriptors: string[] = [];

    for (const trait of TRAIT_NAMES) {
      const value = traits[trait];
      const map = TRAIT_PROMPT_MAP[trait];
      if (value >= 0.7) {
        lines.push(`  ${map.high}`);
        descriptors.push(map.descriptorHigh);
      } else if (value <= 0.3) {
        lines.push(`  ${map.low}`);
        descriptors.push(map.descriptorLow);
      } else {
        lines.push(`  ${trait === 'formality' ? 'Balanced tone.' : trait === 'creativity' ? 'Balanced creativity.' : trait === 'riskTolerance' ? 'Balanced risk approach.' : 'Moderate detail level.'}`);
        descriptors.push('Balanced');
      }
    }

    lines.push(`\nStyle: ${descriptors.join(', ')}.`);
    return lines.join('\n');
  }

  renderAgentPrompt(agentId: string, basePrompt: string): string {
    const profile = this.getAgentProfile(agentId);
    if (!profile) return basePrompt;
    const influence = this.buildPromptInfluence(profile.id);
    return `${basePrompt}\n\n--- Personality Profile ---\n${influence}`;
  }

  // ─── Health & Stats ──────────────────────────────────────────
  getHealth(): { status: string; profileCount: number; assignmentCount: number; maxProfiles: number; enabled: boolean } {
    return {
      status: 'healthy',
      profileCount: this.profiles.size,
      assignmentCount: this.assignments.size,
      maxProfiles: this.config.maxProfiles,
      enabled: this.config.enabled,
    };
  }

  getStats(): { totalProfiles: number; totalAssignments: number } {
    return {
      totalProfiles: this.profiles.size,
      totalAssignments: this.assignments.size,
    };
  }

  // ─── Data ────────────────────────────────────────────────────
  exportData(): { profiles: PersonalityProfile[]; assignments: PersonalityAssignment[]; config: PersonalityConfig } {
    return {
      profiles: Array.from(this.profiles.values()).map(p => ({ ...p })),
      assignments: Array.from(this.assignments.values()).map(a => ({ ...a })),
      config: { ...this.config },
    };
  }

  importData(data: { profiles?: PersonalityProfile[]; assignments?: PersonalityAssignment[]; config?: Partial<PersonalityConfig> }): void {
    if (data.config) {
      this.updateConfig(data.config);
    }
    if (data.profiles) {
      for (const p of data.profiles) {
        this.profiles.set(p.id, p);
      }
    }
    if (data.assignments) {
      for (const a of data.assignments) {
        this.assignments.set(a.agentId, a);
      }
    }
  }
}

export const agentPersonalityEngine = new PersonalityEngine();
