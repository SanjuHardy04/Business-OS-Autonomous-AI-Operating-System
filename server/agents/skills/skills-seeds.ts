import type { SkillDefinition } from './skills-types';

export const SEED_SKILLS: SkillDefinition[] = [
  {
    manifest: {
      id: 'report-writing',
      name: 'Report Writing',
      version: '1.0.0',
      description: 'Generates structured reports, summaries, and briefs from raw data or notes',
      category: 'productivity',
      tags: ['reporting', 'documentation', 'summarization', 'writing'],
      icon: '📄',
      accentColor: 'indigo',
    },
    tools: ['generate-report', 'create-brief', 'format-markdown', 'compile-summary'],
    promptFragments: [
      'When asked to produce a report, structure it with: objective, findings, analysis, recommendations.',
      'Use markdown formatting for all generated documents.',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: [],
  },
  {
    manifest: {
      id: 'data-analysis',
      name: 'Data Analysis',
      version: '1.0.0',
      description: 'Queries datasets, computes statistics, and produces visualizations and insights',
      category: 'analytics',
      tags: ['analytics', 'data', 'statistics', 'visualization', 'sql'],
      icon: '📊',
      accentColor: 'emerald',
    },
    tools: ['query-database', 'compute-statistics', 'generate-chart', 'export-csv', 'detect-anomaly'],
    promptFragments: [
      'When analyzing data, first understand the schema, then write precise queries, and validate results before reporting.',
      'Present numerical findings with confidence intervals and sample sizes where applicable.',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: ['db:read'],
  },
  {
    manifest: {
      id: 'code-review',
      name: 'Code Review',
      version: '1.0.0',
      description: 'Reviews source code for bugs, style violations, security issues, and performance problems',
      category: 'engineering',
      tags: ['code-review', 'quality', 'linting', 'security', 'pr-review'],
      icon: '🔍',
      accentColor: 'sky',
    },
    tools: ['fetch-pr-diff', 'check-lint-results', 'comment-on-pr', 'approve-pr', 'suggest-fix'],
    promptFragments: [
      'Review code for: correctness, security vulnerabilities, performance bottlenecks, style consistency, and test coverage.',
      'Always lead with the most critical issue. Provide specific line-level feedback with suggested fixes.',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: ['repo:read', 'pr:write'],
  },
  {
    manifest: {
      id: 'web-research',
      name: 'Web Research',
      version: '1.0.0',
      description: 'Searches the web, fetches pages, and compiles structured research briefs on any topic',
      category: 'research',
      tags: ['research', 'web-search', 'fact-checking', 'intelligence'],
      icon: '🔬',
      accentColor: 'teal',
    },
    tools: ['web-search', 'fetch-page', 'extract-key-info', 'compile-brief', 'check-facts'],
    promptFragments: [
      'When researching, consult multiple sources, prioritize authoritative domains, and flag contradictory information.',
      'Compile findings into structured briefs with: topic, key findings, source credibility assessment, and open questions.',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: ['web:search'],
  },
  {
    manifest: {
      id: 'meeting-scribe',
      name: 'Meeting Scribe',
      version: '1.0.0',
      description: 'Joins meetings, captures notes, extracts action items, and distributes summaries',
      category: 'productivity',
      tags: ['meetings', 'notes', 'transcription', 'action-items', 'minutes'],
      icon: '📝',
      accentColor: 'violet',
    },
    tools: ['transcribe-audio', 'extract-action-items', 'generate-summary', 'send-minutes', 'track-decisions'],
    promptFragments: [
      'For meetings, capture: attendees, decisions made, action items with owners, and key discussion points.',
      'Distribute minutes within 15 minutes of meeting end. Highlight action items and deadlines.',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: ['calendar:read'],
  },
  {
    manifest: {
      id: 'scheduling',
      name: 'Scheduling',
      version: '1.0.0',
      description: 'Manages calendars, finds meeting times, sends invites, and handles scheduling conflicts',
      category: 'productivity',
      tags: ['scheduling', 'calendar', 'meetings', 'time-management'],
      icon: '📅',
      accentColor: 'amber',
    },
    tools: ['check-calendar', 'find-free-time', 'create-event', 'send-invite', 'resolve-conflict'],
    promptFragments: [
      'When scheduling, consider time zones, working hours, and buffer times between meetings.',
      'Propose 2-3 specific time slots rather than asking "when works for you."',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: ['calendar:read', 'calendar:write'],
  },
  {
    manifest: {
      id: 'monitoring',
      name: 'System Monitoring',
      version: '1.0.0',
      description: 'Watches system metrics, detects anomalies, alerts on incidents, and triggers remediation',
      category: 'devops',
      tags: ['monitoring', 'alerting', 'devops', 'observability', 'incident-response'],
      icon: '📡',
      accentColor: 'rose',
    },
    tools: ['check-metrics', 'get-alerts', 'trigger-remediation', 'escalate-incident', 'generate-status-page'],
    promptFragments: [
      'Monitor: error rates, latency p50/p95/p99, CPU/memory utilization, and throughput.',
      'Alert thresholds: escalate to human if auto-remediation fails twice within 5 minutes.',
      'Always include affected scope, current impact, and timeline in incident reports.',
    ],
    configOverrides: {},
    dependencies: [],
    permissions: ['infra:read', 'infra:write'],
  },
];

export function getSeedSkillById(id: string): SkillDefinition | undefined {
  return SEED_SKILLS.find(s => s.manifest.id === id);
}

export function getSeedSkillByName(name: string): SkillDefinition | undefined {
  const lower = name.toLowerCase();
  return SEED_SKILLS.find(s => s.manifest.name.toLowerCase() === lower || s.manifest.id === lower);
}
