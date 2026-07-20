import type { DAGDefinition, DAGExecution } from '../pipelines/dag-engine'

export type WorkflowStatus = 'draft' | 'active' | 'archived'

export interface WorkflowDefinition {
  id: string
  name: string
  description: string
  tags: string[]
  status: WorkflowStatus
  definition: DAGDefinition
  createdAt: number
  updatedAt: number
}

export interface CreateWorkflowInput {
  name: string
  description?: string
  tags?: string[]
  definition: DAGDefinition
}

export interface UpdateWorkflowInput {
  name?: string
  description?: string
  tags?: string[]
  status?: WorkflowStatus
  definition?: DAGDefinition
}

export interface WorkflowExecution {
  workflowId: string
  execution: DAGExecution
}

export interface AvailableNodeType {
  id: string
  label: string
  type: 'agent' | 'pipeline' | 'tool'
  description: string
  configSchema: Record<string, unknown>
}
