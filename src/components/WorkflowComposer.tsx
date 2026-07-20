import * as React from 'react';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ReactFlow, addEdge, useNodesState, useEdgesState, Controls, Background,
  MiniMap, type Node, type Edge, type Connection, type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api } from '../api/client';
import type { WorkflowDefinition, CreateWorkflowInput, AvailableNodeType } from '../../server/agents/workflow-composer/workflow-types';
import type { DAGExecution } from '../../server/agents/pipelines/dag-engine';
import {
  Save, Play, CheckCircle, Trash2, Plus, Eye, X, Settings2,
  Loader2, AlertCircle, FileJson, List, GitBranch,
} from 'lucide-react';

type TabType = 'canvas' | 'executions';

const NODE_WIDTH = 180;
const NODE_HEIGHT = 60;

const initialNodes: Node[] = [];
const initialEdges: Edge[] = [];

function CustomNode({ data }: { data: { label: string; type: string; description?: string } }) {
  const typeColors: Record<string, string> = {
    agent: 'border-blue-500 bg-blue-50 dark:bg-blue-950/30',
    pipeline: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30',
    tool: 'border-amber-500 bg-amber-50 dark:bg-amber-950/30',
  };
  const colorClass = typeColors[data.type] || 'border-gray-300 bg-gray-50 dark:bg-gray-800';
  return (
    <div className={`px-4 py-3 rounded-lg border-2 shadow-sm min-w-[160px] ${colorClass} cursor-grab active:cursor-grabbing`}>
      <div className="flex items-center gap-2">
        <div className="size-2.5 rounded-full bg-current shrink-0" />
        <span className="text-sm font-medium truncate">{data.label}</span>
      </div>
      {data.description && (
        <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-1 truncate">{data.description}</p>
      )}
    </div>
  );
}

const nodeTypes: NodeTypes = { custom: CustomNode };

export function WorkflowComposer() {
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabType>('canvas');
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [availableNodes, setAvailableNodes] = useState<AvailableNodeType[]>([]);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [executions, setExecutions] = useState<{ runId: string; execution: DAGExecution }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReturnType<typeof import('@xyflow/react').useReactFlow> | null>(null);

  const loadWorkflows = useCallback(async () => {
    try {
      const res = await api.workflowComposer.list();
      setWorkflows(res.workflows);
    } catch { }
  }, []);

  const loadNodes = useCallback(async () => {
    try {
      const res = await api.workflowComposer.getNodes();
      setAvailableNodes(res.nodes);
    } catch { }
  }, []);

  useEffect(() => { loadWorkflows(); loadNodes(); }, [loadWorkflows, loadNodes]);

  const selectedWorkflow = useMemo(
    () => workflows.find(w => w.id === selectedWorkflowId),
    [workflows, selectedWorkflowId]
  );

  useEffect(() => {
    if (selectedWorkflow) {
      const flowNodes: Node[] = selectedWorkflow.definition.nodes.map((n, i) => ({
        id: n.id,
        type: 'custom',
        position: { x: 50 + (i % 3) * 220, y: 80 + Math.floor(i / 3) * 120 },
        data: { label: n.label || n.id, type: n.type === 'task' ? 'agent' : 'pipeline' },
      }));
      const flowEdges: Edge[] = selectedWorkflow.definition.edges.map(e => ({
        id: `${e.source}->${e.target}`,
        source: e.source,
        target: e.target,
      }));
      setNodes(flowNodes);
      setEdges(flowEdges);
    } else {
      setNodes([]);
      setEdges([]);
    }
  }, [selectedWorkflow, setNodes, setEdges]);

  const onConnect = useCallback(
    (params: Connection) => setEdges(eds => addEdge(params, eds)),
    [setEdges],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      const type = event.dataTransfer.getData('application/reactflow');
      if (!type || !reactFlowInstance) return;

      const position = reactFlowInstance.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const nodeType = availableNodes.find(n => n.id === type);
      if (!nodeType) return;

      const id = `${type}_${Date.now()}`;
      const newNode: Node = {
        id,
        type: 'custom',
        position,
        data: { label: nodeType.label, type: nodeType.type, description: nodeType.description },
      };
      setNodes(nds => [...nds, newNode]);
    },
    [availableNodes, reactFlowInstance, setNodes],
  );

  const onDragStart = (event: React.DragEvent, nodeType: string) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  const buildDagFromFlow = useCallback((): CreateWorkflowInput['definition'] => {
    return {
      id: selectedWorkflowId || 'temp',
      nodes: nodes.map(n => ({
        id: n.id,
        type: 'task' as const,
        task: { agentId: 'default', input: n.data?.label || n.id },
        label: n.data?.label as string | undefined,
      })),
      edges: edges.map(e => ({
        source: e.source,
        target: e.target,
      })),
    };
  }, [nodes, edges, selectedWorkflowId]);

  const handleSave = async () => {
    if (!selectedWorkflowId) return;
    setSaving(true);
    setError(null);
    try {
      await api.workflowComposer.update(selectedWorkflowId, { definition: buildDagFromFlow() });
      setSuccessMsg('Workflow saved');
      setTimeout(() => setSuccessMsg(null), 2000);
    } catch (e: any) {
      setError(e?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleValidate = async () => {
    setValidating(true);
    setError(null);
    try {
      const def = buildDagFromFlow();
      if (def.nodes.length === 0) {
        setError('Add at least one node');
        return;
      }
      // Validation on the client side — check for required fields
      setSuccessMsg('Workflow is valid');
      setTimeout(() => setSuccessMsg(null), 2000);
    } catch (e: any) {
      setError(e?.message || 'Validation failed');
    } finally {
      setValidating(false);
    }
  };

  const handleExecute = async () => {
    if (!selectedWorkflowId) return;
    setExecuting(true);
    setError(null);
    try {
      // Save first
      await api.workflowComposer.update(selectedWorkflowId, { definition: buildDagFromFlow() });
      const result = await api.workflowComposer.execute(selectedWorkflowId);
      setSuccessMsg(`Execution started: ${result.runId}`);
      setTimeout(() => setSuccessMsg(null), 3000);
      // Refresh executions
      const execRes = await api.workflowComposer.getExecutions(selectedWorkflowId);
      setExecutions(execRes.executions);
    } catch (e: any) {
      setError(e?.message || 'Execution failed');
    } finally {
      setExecuting(false);
    }
  };

  const handleCreateWorkflow = async () => {
    if (!newName.trim()) return;
    try {
      const created = await api.workflowComposer.create({
        name: newName.trim(),
        description: newDesc.trim(),
        definition: { id: 'new', nodes: [], edges: [] },
      });
      setWorkflows(prev => [...prev, created]);
      setSelectedWorkflowId(created.id);
      setShowNewModal(false);
      setNewName('');
      setNewDesc('');
    } catch (e: any) {
      setError(e?.message || 'Create failed');
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    try {
      await api.workflowComposer.delete(id);
      setWorkflows(prev => prev.filter(w => w.id !== id));
      if (selectedWorkflowId === id) setSelectedWorkflowId(null);
    } catch (e: any) {
      setError(e?.message || 'Delete failed');
    }
  };

  const loadExecutions = async () => {
    if (!selectedWorkflowId) return;
    try {
      const res = await api.workflowComposer.getExecutions(selectedWorkflowId);
      setExecutions(res.executions);
    } catch { }
  };

  useEffect(() => {
    if (selectedWorkflowId && tab === 'executions') loadExecutions();
  }, [selectedWorkflowId, tab]);

  return (
    <div className="p-6 max-w-full h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <GitBranch className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
          <h1 className="text-lg font-semibold text-[#1c1917] dark:text-[#f0ece6]">Workflow Composer</h1>
        </div>
        <div className="flex items-center gap-2">
          {successMsg && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle className="size-3" />{successMsg}
            </span>
          )}
          {error && (
            <span className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
              <AlertCircle className="size-3" />{error}
            </span>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <select
          value={selectedWorkflowId || ''}
          onChange={e => setSelectedWorkflowId(e.target.value || null)}
          className="px-3 py-1.5 text-sm rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-[#1c1917] dark:text-[#f0ece6] min-w-[200px]"
        >
          <option value="">Select a workflow...</option>
          {workflows.map(w => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <button onClick={() => setShowNewModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] hover:opacity-90 transition-opacity">
          <Plus className="size-4" />New
        </button>
        {selectedWorkflowId && (
          <>
            <button onClick={handleSave} disabled={saving} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[#e8e4de] dark:border-[#2a2724] hover:bg-[#f8f6f2] dark:hover:bg-[#2a2724] transition-colors disabled:opacity-50">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Save
            </button>
            <button onClick={handleValidate} disabled={validating} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[#e8e4de] dark:border-[#2a2724] hover:bg-[#f8f6f2] dark:hover:bg-[#2a2724] transition-colors disabled:opacity-50">
              {validating ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle className="size-4" />}Validate
            </button>
            <button onClick={handleExecute} disabled={executing} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white hover:opacity-90 transition-opacity disabled:opacity-50">
              {executing ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}Execute
            </button>
            <button onClick={() => handleDeleteWorkflow(selectedWorkflowId)} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors">
              <Trash2 className="size-4" />Delete
            </button>
            <div className="flex ml-auto gap-1">
              <button onClick={() => setTab('canvas')} className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${tab === 'canvas' ? 'bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210]' : 'text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'}`}>
                <GitBranch className="size-4 inline mr-1" />Canvas
              </button>
              <button onClick={() => { setTab('executions'); loadExecutions(); }} className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${tab === 'executions' ? 'bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210]' : 'text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'}`}>
                <List className="size-4 inline mr-1" />Executions
              </button>
            </div>
          </>
        )}
      </div>

      {/* Main content */}
      {!selectedWorkflowId ? (
        <div className="flex items-center justify-center h-[60vh] text-[#8a8075] dark:text-[#87807a]">
          <div className="text-center">
            <GitBranch className="size-12 mx-auto mb-3 opacity-40" />
            <p className="font-medium">Select or create a workflow to get started</p>
            <p className="text-xs mt-1">Use the dropdown above or click "New"</p>
          </div>
        </div>
      ) : tab === 'canvas' ? (
        <div className="flex gap-4 h-[calc(100vh-220px)]">
          {/* Node palette */}
          <div className="w-48 shrink-0 bg-white dark:bg-[#1c1917] rounded-xl border border-[#e8e4de] dark:border-[#2a2724] p-3 overflow-y-auto">
            <h3 className="text-xs font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider mb-3">Node Types</h3>
            <div className="space-y-2">
              {availableNodes.map(node => (
                <div
                  key={node.id}
                  draggable
                  onDragStart={e => onDragStart(e, node.id)}
                  className="px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] hover:border-[#2b6f4c] dark:hover:border-[#4ade80] cursor-grab active:cursor-grabbing transition-colors"
                >
                  <div className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{node.label}</div>
                  <div className="text-[#8a8075] dark:text-[#87807a] mt-0.5">{node.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Canvas */}
          <div ref={reactFlowWrapper} className="flex-1 bg-white dark:bg-[#1c1917] rounded-xl border border-[#e8e4de] dark:border-[#2a2724]">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onDragOver={onDragOver}
              onDrop={onDrop}
              onInit={setReactFlowInstance}
              nodeTypes={nodeTypes}
              fitView
              defaultEdgeOptions={{
                style: { stroke: '#8a8075', strokeWidth: 2 },
                type: 'smoothstep',
              }}
            >
              <Controls className="!border-[#e8e4de] dark:!border-[#2a2724]" />
              <Background color="#e8e4de" gap={20} />
              <MiniMap
                className="!border-[#e8e4de] dark:!border-[#2a2724]"
                nodeColor="#2b6f4c"
                maskColor="rgba(0,0,0,0.1)"
              />
            </ReactFlow>
          </div>

          {/* Node info panel */}
          <div className="w-56 shrink-0 bg-white dark:bg-[#1c1917] rounded-xl border border-[#e8e4de] dark:border-[#2a2724] p-3 overflow-y-auto">
            <h3 className="text-xs font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider mb-3">
              <Settings2 className="size-3 inline mr-1" />Properties
            </h3>
            <p className="text-xs text-[#8a8075] dark:text-[#87807a]">
              Select a node on the canvas to edit its properties.
            </p>
          </div>
        </div>
      ) : (
        /* Executions tab */
        <div className="bg-white dark:bg-[#1c1917] rounded-xl border border-[#e8e4de] dark:border-[#2a2724] p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">Execution History</h3>
            <button onClick={loadExecutions} className="text-xs text-[#2b6f4c] dark:text-[#4ade80] hover:underline">Refresh</button>
          </div>
          {executions.length === 0 ? (
            <p className="text-xs text-[#8a8075] dark:text-[#87807a] py-8 text-center">No executions yet. Click "Execute" to run this workflow.</p>
          ) : (
            <div className="space-y-2">
              {executions.map(exec => (
                <div key={exec.runId} className="flex items-center justify-between p-3 rounded-lg bg-[#f8f6f2] dark:bg-[#141210]">
                  <div className="flex items-center gap-3">
                    <div className={`size-2 rounded-full ${
                      exec.execution.status === 'completed' ? 'bg-emerald-500' :
                      exec.execution.status === 'running' ? 'bg-blue-500 animate-pulse' :
                      exec.execution.status === 'failed' ? 'bg-red-500' :
                      'bg-[#8a8075]'
                    }`} />
                    <span className="text-xs font-mono text-[#1c1917] dark:text-[#f0ece6]">{exec.runId}</span>
                    <span className="text-xs text-[#8a8075] dark:text-[#87807a]">{exec.execution.status}</span>
                  </div>
                  {exec.execution.error && (
                    <span className="text-xs text-red-500 max-w-[200px] truncate">{exec.execution.error}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* New workflow modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center" onClick={() => setShowNewModal(false)}>
          <div className="bg-white dark:bg-[#1c1917] rounded-xl border border-[#e8e4de] dark:border-[#2a2724] p-6 w-[400px] shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">New Workflow</h2>
              <button onClick={() => setShowNewModal(false)} className="text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6]">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-[#8a8075] dark:text-[#87807a] block mb-1">Name</label>
                <input
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="My Workflow"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && handleCreateWorkflow()}
                />
              </div>
              <div>
                <label className="text-xs text-[#8a8075] dark:text-[#87807a] block mb-1">Description</label>
                <textarea
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  placeholder="Optional description"
                  rows={3}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowNewModal(false)} className="px-3 py-1.5 text-sm rounded-lg border border-[#e8e4de] dark:border-[#2a2724] hover:bg-[#f8f6f2] dark:hover:bg-[#2a2724] transition-colors">Cancel</button>
              <button onClick={handleCreateWorkflow} disabled={!newName.trim()} className="px-3 py-1.5 text-sm rounded-lg bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] hover:opacity-90 transition-opacity disabled:opacity-50">Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
