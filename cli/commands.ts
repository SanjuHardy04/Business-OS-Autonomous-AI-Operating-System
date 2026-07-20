import { CliRegistry, cliRegistry, type CliCommand } from './registry';
import { agentConfigStore } from '../server/agents/agent-config-store';
import { blueprintSystem } from '../server/agents/blueprint';
import { petEngine } from '../server/agents/pet/pet-engine';
import { trajectoryEngine } from '../server/agents/advanced/trajectory-engine';
import { catalogEngine } from '../server/agents/blueprint-catalog/blueprint-catalog-engine';
import { skillsEngine } from '../server/agents/skills/skills-engine';
import { tunnelEngine } from '../server/tunnel/tunnel-engine';
import { readFileSync, existsSync } from 'fs';
import { renderHelp, completions } from './completion';

function agentRows(): string {
  const configs = agentConfigStore.getAll();
  if (configs.length === 0) return 'No agents registered.';
  return configs
    .map(c => {
      const state = blueprintSystem.getState(c.id) ?? 'onboard';
      return `  ${c.id.padEnd(20)} ${state.padEnd(10)} ${c.model}`;
    })
    .join('\n');
}

const agentsCmd: CliCommand = {
  name: 'agents',
  description: 'List all registered agents',
  usage: 'aethos agents',
  args: [],
  run: () => ({ code: 0, output: agentRows() }),
};

const startCmd: CliCommand = {
  name: 'start',
  description: 'Start an agent by id',
  usage: 'aethos start <agentId>',
  args: [{ name: 'agentId', required: true, description: 'Agent id' }],
  run: async args => {
    const cfg = agentConfigStore.get(args.agentId);
    if (!cfg) return { code: 1, output: `Agent "${args.agentId}" not found` };
    blueprintSystem.transition(args.agentId, 'deploy');
    return { code: 0, output: `Started ${cfg.name} (${args.agentId})` };
  },
};

const statusCmd: CliCommand = {
  name: 'status',
  description: 'Show health status of all agents',
  usage: 'aethos status',
  args: [],
  run: () => {
    const configs = agentConfigStore.getAll();
    if (configs.length === 0) return { code: 0, output: 'No agents registered.' };
    const lines = configs.map(c => {
      const state = blueprintSystem.getState(c.id) ?? 'onboard';
      return `  ${c.id.padEnd(20)} ${state}`;
    });
    return { code: 0, output: `Agent status (${configs.length}):\n${lines.join('\n')}` };
  },
};

const deployCmd: CliCommand = {
  name: 'deploy',
  description: 'Deploy an agent from a blueprint id',
  usage: 'aethos deploy <blueprintId>',
  args: [{ name: 'blueprintId', required: true, description: 'Blueprint id' }],
  run: async args => {
    const cfg = agentConfigStore.get(args.blueprintId);
    if (!cfg) return { code: 1, output: `Blueprint "${args.blueprintId}" not found` };
    blueprintSystem.transition(args.blueprintId, 'deploy');
    return { code: 0, output: `Deployed ${cfg.name} from blueprint ${args.blueprintId}` };
  },
};

const snapshotCmd: CliCommand = {
  name: 'snapshot',
  description: 'Snapshot an agent state',
  usage: 'aethos snapshot <agentId>',
  args: [{ name: 'agentId', required: true, description: 'Agent id' }],
  run: async args => {
    const cfg = agentConfigStore.get(args.agentId);
    if (!cfg) return { code: 1, output: `Agent "${args.agentId}" not found` };
    const snap = blueprintSystem.snapshot(args.agentId, JSON.parse(JSON.stringify(cfg)));
    return { code: 0, output: `Snapshot taken for ${args.agentId} at ${snap.takenAt}` };
  },
};

const gcCmd: CliCommand = {
  name: 'gc',
  description: 'Garbage collect uninstalled/stopped agents',
  usage: 'aethos gc',
  args: [],
  run: () => {
    const configs = agentConfigStore.getAll();
    const removed = configs.filter(c => {
      const state = blueprintSystem.getState(c.id);
      return state === 'uninstall';
    });
    removed.forEach(c => agentConfigStore.delete(c.id));
    return { code: 0, output: `Garbage collected ${removed.length} agent(s)` };
  },
};

const helpCmd: CliCommand = {
  name: 'help',
  description: 'Show help for all commands or one command',
  usage: 'aethos help [command]',
  args: [{ name: 'command', required: false, description: 'Command to show help for' }],
  run: async args => {
    const text = renderHelp(registryRef, args.command || undefined);
    return { code: 0, output: text };
  },
};

const completeCmd: CliCommand = {
  name: 'complete',
  description: 'Return shell completions for a partial input',
  usage: 'aethos complete <partial-input>',
  args: [{ name: 'partial', required: false, description: 'Partial CLI input' }],
  run: async args => {
    const input = (args.partial ?? '').trim();
    const res = completions(registryRef, input);
    return { code: 0, output: res.suggestions.join('\n') };
  },
};

const petExportCmd: CliCommand = {
  name: 'pet-export',
  description: 'Export an agent as a portable PET JSON file',
  usage: 'aethos pet-export <agentId> [--output file.json]',
  args: [{ name: 'agentId', required: true, description: 'Agent id to export' }],
  run: async (args, flags) => {
    const agentId = args.agentId;
    try {
      const bundle = petEngine.exportAgent(agentId);
      const output = JSON.stringify(bundle, null, 2);
      const filePath = typeof flags.output === 'string' ? flags.output : '';
      if (filePath) {
        const { writeFileSync } = await import('fs');
        writeFileSync(filePath, output, 'utf-8');
        return { code: 0, output: `PET exported to ${filePath}` };
      }
      return { code: 0, output };
    } catch (e: any) {
      return { code: 1, output: `Export failed: ${e.message}` };
    }
  },
};

const petImportCmd: CliCommand = {
  name: 'pet-import',
  description: 'Import a PET JSON file and create an agent',
  usage: 'aethos pet-import <file.json> [--id agentId] [--name "Agent Name"]',
  args: [{ name: 'file', required: true, description: 'Path to PET JSON file' }],
  run: async (args, flags) => {
    const filePath = args.file;
    if (!existsSync(filePath)) {
      return { code: 1, output: `File not found: ${filePath}` };
    }
    try {
      const raw = readFileSync(filePath, 'utf-8');
      const data = JSON.parse(raw);
      const overrides: { id?: string; name?: string } = {};
      if (typeof flags.id === 'string') overrides.id = flags.id;
      if (typeof flags.name === 'string') overrides.name = flags.name;
      const result = petEngine.importPet(data, overrides);
      return { code: 0, output: `Imported agent "${result.agentId}" from PET` };
    } catch (e: any) {
      return { code: 1, output: `Import failed: ${e.message}` };
    }
  },
};

const trajectoryListCmd: CliCommand = {
  name: 'trajectory-list',
  description: 'List recorded agent trajectories',
  usage: 'aethos trajectory-list [--agentId id] [--limit n] [--text search]',
  args: [],
  run: async (_args, flags) => {
    const result = trajectoryEngine.listTrajectories({
      agentId: typeof flags.agentId === 'string' ? flags.agentId : undefined,
      text: typeof flags.text === 'string' ? flags.text : undefined,
      limit: typeof flags.limit === 'string' ? parseInt(flags.limit, 10) : 20,
      offset: typeof flags.offset === 'string' ? parseInt(flags.offset, 10) : 0,
    });
    if (result.total === 0) return { code: 0, output: 'No trajectories recorded.' };
    const lines = result.trajectories.map(t =>
      `  ${t.id.slice(0, 8)}  ${t.agentId.padEnd(16)} ${t.stats.totalEvents.toString().padStart(3)} events  ${t.task.slice(0, 40)}`
    );
    return { code: 0, output: `Trajectories (${result.total}):\n${lines.join('\n')}` };
  },
};

const trajectoryGetCmd: CliCommand = {
  name: 'trajectory-get',
  description: 'Show a single trajectory by id',
  usage: 'aethos trajectory-get <id>',
  args: [{ name: 'id', required: true, description: 'Trajectory id' }],
  run: async args => {
    const t = trajectoryEngine.getTrajectory(args.id);
    if (!t) return { code: 1, output: `Trajectory "${args.id}" not found` };
    return { code: 0, output: JSON.stringify(t, null, 2) };
  },
};

const trajectoryReplayCmd: CliCommand = {
  name: 'trajectory-replay',
  description: 'Replay a trajectory step by step',
  usage: 'aethos trajectory-replay <id> [--auto] [--speed n]',
  args: [{ name: 'id', required: true, description: 'Trajectory id' }],
  run: async (args, flags) => {
    const t = trajectoryEngine.getTrajectory(args.id);
    if (!t) return { code: 1, output: `Trajectory "${args.id}" not found` };

    const mode = flags.auto === true ? 'auto' : 'step';
    const speed = typeof flags.speed === 'string' ? parseFloat(flags.speed) : 1;
    const result = trajectoryEngine.createReplaySession(args.id, mode, speed);
    if (!result) return { code: 1, output: 'Failed to create replay session' };

    const { session } = result;
    let outputLines = [`Replaying trajectory ${args.id.slice(0, 8)} — ${t.events.length} events (${mode} mode)\n`];
    const allSteps = trajectoryEngine.replayAuto(session.id) ?? [];
    for (const step of allSteps) {
      const label = `[${step.currentPosition}/${step.totalEvents}] ${step.event.type}`;
      const detail = JSON.stringify(step.event.data).slice(0, 120);
      outputLines.push(`  ${label.padEnd(30)} ${detail}`);
    }
    outputLines.push(`\n✓ Replay complete`);
    return { code: 0, output: outputLines.join('\n') };
  },
};

const trajectoryExportCmd: CliCommand = {
  name: 'trajectory-export',
  description: 'Export a trajectory as JSON to a file',
  usage: 'aethos trajectory-export <id> [--output file.json]',
  args: [{ name: 'id', required: true, description: 'Trajectory id' }],
  run: async (args, flags) => {
    const t = trajectoryEngine.getTrajectory(args.id);
    if (!t) return { code: 1, output: `Trajectory "${args.id}" not found` };
    const json = JSON.stringify(t, null, 2);
    if (typeof flags.output === 'string' && flags.output) {
      const { writeFileSync } = await import('fs');
      writeFileSync(flags.output, json, 'utf-8');
      return { code: 0, output: `Trajectory exported to ${flags.output}` };
    }
    return { code: 0, output: json };
  },
};

const trajectoryDeleteCmd: CliCommand = {
  name: 'trajectory-delete',
  description: 'Delete a trajectory by id',
  usage: 'aethos trajectory-delete <id>',
  args: [{ name: 'id', required: true, description: 'Trajectory id' }],
  run: async args => {
    const deleted = trajectoryEngine.deleteTrajectory(args.id);
    if (!deleted) return { code: 1, output: `Trajectory "${args.id}" not found` };
    return { code: 0, output: `Trajectory ${args.id.slice(0, 8)} deleted` };
  },
};

const trajectoryHealthCmd: CliCommand = {
  name: 'trajectory-health',
  description: 'Show trajectory engine health',
  usage: 'aethos trajectory-health',
  args: [],
  run: () => {
    const h = trajectoryEngine.getHealth();
    return { code: 0, output: `Trajectory Engine: ${h.status}
  Trajectories: ${h.trajectoryCount}
  Total events: ${h.totalEvents}
  Oldest:      ${h.oldestTrajectory ? h.oldestTrajectory.slice(0, 8) : 'N/A'}
  Newest:      ${h.newestTrajectory ? h.newestTrajectory.slice(0, 8) : 'N/A'}` };
  },
};

const blueprintListCmd: CliCommand = {
  name: 'blueprint-list',
  description: 'List available agent blueprints from the catalog',
  usage: 'aethos blueprint-list [--category name]',
  args: [],
  run: async (_args, flags) => {
    const category = typeof flags.category === 'string' ? flags.category : undefined;
    const entries = catalogEngine.list(category);
    if (entries.length === 0) return { code: 0, output: 'No blueprints found.' };
    const lines = entries.map(e => `  ${e.id.padEnd(30)} ${e.name.padEnd(22)} ${e.description.slice(0, 50)}`);
    return { code: 0, output: `Blueprints (${entries.length}):\n${lines.join('\n')}` };
  },
};

const blueprintSearchCmd: CliCommand = {
  name: 'blueprint-search',
  description: 'Search blueprints by keyword',
  usage: 'aethos blueprint-search <query> [--category name] [--tag name]',
  args: [{ name: 'query', required: true, description: 'Search keyword' }],
  run: async (args, flags) => {
    const result = catalogEngine.search({
      query: args.query,
      category: typeof flags.category === 'string' ? flags.category : undefined,
      tag: typeof flags.tag === 'string' ? flags.tag : undefined,
    });
    if (result.total === 0) return { code: 0, output: 'No blueprints match your search.' };
    const lines = result.items.map(e => `  ${e.id.padEnd(30)} ${e.name.padEnd(22)} ${e.description.slice(0, 50)}`);
    return { code: 0, output: `Found ${result.total} blueprint(s):\n${lines.join('\n')}` };
  },
};

const blueprintDeployCmd: CliCommand = {
  name: 'blueprint-deploy',
  description: 'Deploy an agent from a catalog blueprint',
  usage: 'aethos blueprint-deploy <name> [--agentId id]',
  args: [{ name: 'name', required: true, description: 'Blueprint name or id' }],
  run: async (args, flags) => {
    const name = args.name;
    const agentId = typeof flags.agentId === 'string' ? flags.agentId : undefined;
    const result = catalogEngine.deploy({ name, agentId: agentId || undefined });
    if (result.status === 'deployed') {
      return { code: 0, output: `Deployed "${result.name}" as agent "${result.agentId}"` };
    }
    return { code: 1, output: `Deploy failed: ${result.warnings.join(', ')}` };
  },
};

const blueprintRecommendCmd: CliCommand = {
  name: 'blueprint-recommend',
  description: 'Get blueprint recommendations for a task description',
  usage: 'aethos blueprint-recommend <task> [--limit n]',
  args: [{ name: 'task', required: true, description: 'Task description' }],
  run: async (args, flags) => {
    const limit = typeof flags.limit === 'string' ? parseInt(flags.limit, 10) : 3;
    const recs = catalogEngine.recommend(args.task, Math.min(limit, 10));
    if (recs.length === 0) return { code: 0, output: 'No recommendations available.' };
    const lines = recs.map(r => `  ${r.blueprintId.padEnd(30)} ${(r.confidence * 100).toFixed(0).padStart(3)}%  ${r.reason.slice(0, 55)}`);
    return { code: 0, output: `Recommendations:\n${lines.join('\n')}` };
  },
};

const skillListCmd: CliCommand = {
  name: 'skill-list',
  description: 'List available skills from the skills catalog',
  usage: 'aethos skill-list [--category name]',
  args: [],
  run: async (_args, flags) => {
    const category = typeof flags.category === 'string' ? flags.category : undefined;
    const skills = skillsEngine.list(category);
    if (skills.length === 0) return { code: 0, output: 'No skills found.' };
    const lines = skills.map(s => `  ${s.manifest.id.padEnd(28)} ${s.manifest.name.padEnd(20)} ${s.manifest.description.slice(0, 50)}`);
    return { code: 0, output: `Skills (${skills.length}):\n${lines.join('\n')}` };
  },
};

const skillSearchCmd: CliCommand = {
  name: 'skill-search',
  description: 'Search skills by keyword',
  usage: 'aethos skill-search <query> [--category name] [--tag name]',
  args: [{ name: 'query', required: true, description: 'Search keyword' }],
  run: async (args, flags) => {
    const result = skillsEngine.search({
      query: args.query,
      category: typeof flags.category === 'string' ? flags.category : undefined,
      tag: typeof flags.tag === 'string' ? flags.tag : undefined,
    });
    if (result.total === 0) return { code: 0, output: 'No skills match your search.' };
    const lines = result.items.map(s => `  ${s.manifest.id.padEnd(28)} ${s.manifest.name.padEnd(20)} ${s.manifest.description.slice(0, 50)}`);
    return { code: 0, output: `Found ${result.total} skill(s):\n${lines.join('\n')}` };
  },
};

const skillInstallCmd: CliCommand = {
  name: 'skill-install',
  description: 'Install a skill on an agent',
  usage: 'aethos skill-install <skillId> --agentId <agentId>',
  args: [{ name: 'skillId', required: true, description: 'Skill id' }],
  run: async (args, flags) => {
    const agentId = typeof flags.agentId === 'string' ? flags.agentId : '';
    if (!agentId) return { code: 2, output: 'Missing required flag: --agentId <id>\nUsage: aethos skill-install <skillId> --agentId <agentId>' };
    const result = skillsEngine.install(agentId, args.skillId);
    if (result.status === 'installed') {
      return { code: 0, output: `Installed "${result.skillName}" on agent "${result.agentId}" (${result.installedTools.length} tools added)` };
    }
    return { code: 1, output: `Install failed: ${result.warnings.join(', ')}` };
  },
};

const skillUninstallCmd: CliCommand = {
  name: 'skill-uninstall',
  description: 'Uninstall a skill from an agent',
  usage: 'aethos skill-uninstall <skillId> --agentId <agentId>',
  args: [{ name: 'skillId', required: true, description: 'Skill id' }],
  run: async (args, flags) => {
    const agentId = typeof flags.agentId === 'string' ? flags.agentId : '';
    if (!agentId) return { code: 2, output: 'Missing required flag: --agentId <id>\nUsage: aethos skill-uninstall <skillId> --agentId <agentId>' };
    const result = skillsEngine.uninstall(agentId, args.skillId);
    if (result.status === 'uninstalled') {
      return { code: 0, output: `Uninstalled "${result.skillName}" from agent "${result.agentId}"` };
    }
    return { code: 1, output: `Uninstall failed: ${result.warnings.join(', ')}` };
  },
};

const tunnelCmd: CliCommand = {
  name: 'tunnel',
  description: 'Open an SSH tunnel to an agent dashboard',
  usage: 'aethos tunnel <agentId> [--port n] [--key path]',
  args: [{ name: 'agentId', required: false, description: 'Agent id' }],
  run: async (args, flags) => {
    if (flags.help === true || !args.agentId) {
      return { code: 0, output: `Usage: aethos tunnel <agentId> [--port n] [--key path]\n\nOpen an SSH tunnel to an agent dashboard.` };
    }

    const agentId = args.agentId;
    const port = typeof flags.port === 'string' ? parseInt(flags.port, 10) : undefined;
    const keyPath = typeof flags.key === 'string' ? flags.key : undefined;

    if (port !== undefined && (isNaN(port) || port < 1024 || port > 65535)) {
      return { code: 1, output: `Invalid port: ${flags.port}. Must be between 1024-65535.` };
    }

    const config: any = { agentId };
    if (port) config.port = port;
    if (keyPath) config.keyPath = keyPath;

    const record = await tunnelEngine.startTunnel(agentId, config);
    const status = record.status;
    const portInfo = record.port ? ` on port ${record.port}` : '';
    const msg = `Tunnel for "${agentId}": ${status}${portInfo}${record.pid ? ` (PID ${record.pid})` : ''}${record.errorMessage ? `\nError: ${record.errorMessage}` : ''}`;
    return { code: status === 'error' ? 1 : 0, output: msg };
  },
};

let registryRef: CliRegistry = cliRegistry;

export function registerAgentCommands(registry: CliRegistry = cliRegistry): void {
  registryRef = registry;
  for (const cmd of [agentsCmd, startCmd, statusCmd, deployCmd, snapshotCmd, gcCmd, helpCmd, completeCmd, petExportCmd, petImportCmd, trajectoryListCmd, trajectoryGetCmd, trajectoryReplayCmd, trajectoryExportCmd, trajectoryDeleteCmd, trajectoryHealthCmd, blueprintListCmd, blueprintSearchCmd, blueprintDeployCmd, blueprintRecommendCmd, skillListCmd, skillSearchCmd, skillInstallCmd, skillUninstallCmd, tunnelCmd]) {
    registry.register(cmd);
  }
}
