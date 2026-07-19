import { CliRegistry, cliRegistry, type CliCommand } from './registry';
import { agentConfigStore } from '../server/agents/agent-config-store';
import { blueprintSystem } from '../server/agents/blueprint';
import { petEngine } from '../server/agents/pet/pet-engine';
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

let registryRef: CliRegistry = cliRegistry;

export function registerAgentCommands(registry: CliRegistry = cliRegistry): void {
  registryRef = registry;
  for (const cmd of [agentsCmd, startCmd, statusCmd, deployCmd, snapshotCmd, gcCmd, helpCmd, completeCmd, petExportCmd, petImportCmd]) {
    registry.register(cmd);
  }
}
