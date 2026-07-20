import type {
  WorkflowDefinition,
  CreateWorkflowInput,
  UpdateWorkflowInput,
  AvailableNodeType,
} from './workflow-types'
import { validateDag } from '../pipelines/dag-engine'

let counter = 0
function generateId(): string {
  counter++
  return `wf_${Date.now()}_${counter}`
}

class WorkflowStore {
  private workflows: Map<string, WorkflowDefinition> = new Map()

  list(): WorkflowDefinition[] {
    return Array.from(this.workflows.values())
  }

  get(id: string): WorkflowDefinition | undefined {
    return this.workflows.get(id)
  }

  create(input: CreateWorkflowInput): WorkflowDefinition {
    validateDag(input.definition)
    const id = generateId()
    const now = Date.now()
    const workflow: WorkflowDefinition = {
      id,
      name: input.name,
      description: input.description ?? '',
      tags: input.tags ?? [],
      status: 'draft',
      definition: { ...input.definition, id },
      createdAt: now,
      updatedAt: now,
    }
    this.workflows.set(id, workflow)
    return workflow
  }

  update(id: string, input: UpdateWorkflowInput): WorkflowDefinition | undefined {
    const existing = this.workflows.get(id)
    if (!existing) return undefined

    if (input.definition) {
      validateDag(input.definition)
    }

    const updated: WorkflowDefinition = {
      ...existing,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      tags: input.tags ?? existing.tags,
      status: input.status ?? existing.status,
      definition: input.definition ?? existing.definition,
      updatedAt: Date.now(),
    }
    this.workflows.set(id, updated)
    return updated
  }

  delete(id: string): boolean {
    return this.workflows.delete(id)
  }

  getAvailableNodeTypes(): AvailableNodeType[] {
    return [
      {
        id: 'agent-execute',
        label: 'Agent',
        type: 'agent',
        description: 'Execute a task with a configured agent',
        configSchema: {
          agentId: { type: 'string', description: 'ID of the agent to execute' },
          input: { type: 'object', description: 'Input to pass to the agent' },
        },
      },
      {
        id: 'pipeline-sequential',
        label: 'Sequential Pipeline',
        type: 'pipeline',
        description: 'Run agents in sequence (output of one feeds next)',
        configSchema: {
          agents: { type: 'array', description: 'Ordered list of agent IDs' },
        },
      },
      {
        id: 'tool-call',
        label: 'Tool Call',
        type: 'tool',
        description: 'Execute a specific tool',
        configSchema: {
          toolName: { type: 'string', description: 'Name of the tool to execute' },
          args: { type: 'object', description: 'Tool arguments' },
        },
      },
      {
        id: 'switch',
        label: 'Switch/Condition',
        type: 'pipeline',
        description: 'Route to different branches based on condition',
        configSchema: {
          expression: { type: 'string', description: 'Condition expression' },
          cases: { type: 'array', description: 'List of case targets' },
        },
      },
    ]
  }

  clear(): void {
    this.workflows.clear()
  }
}

export const workflowStore = new WorkflowStore()
