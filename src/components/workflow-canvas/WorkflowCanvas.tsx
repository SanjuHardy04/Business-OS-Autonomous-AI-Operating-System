import { useMemo, useCallback } from 'react';
import type { MouseEvent } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  MiniMap,
  type Node,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
  SelectionMode,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { Department, LiveLog } from '../../types';
import AgentNode from './AgentNode';
import type { AgentNodeData } from './AgentNode';
import AgentEdge from './AgentEdge';
import type { AgentEdgeData } from './AgentEdge';
import { CanvasControls } from './CanvasControls';
import { PropertiesPanel } from './PropertiesPanel';
import { useCanvasStore } from './useCanvasStore';

const DEPT_ORDER = ['exec-ops', 'sec-risk', 'engineering', 'marketing', 'sales'];

const DEPT_ACCENTS: Record<string, string> = {
  'exec-ops': '--color-accent',
  'sec-risk': '--color-danger',
  engineering: '--color-warning',
  marketing: '--color-secondary',
  sales: '--color-success',
};

const nodeTypes: NodeTypes = { agentNode: AgentNode };
const edgeTypes: EdgeTypes = { agentEdge: AgentEdge };

interface WorkflowCanvasProps {
  departments: Department[];
  logs: LiveLog[];
  onOpenDetail: (dept: Department) => void;
}

function buildNodesAndEdges(
  departments: Department[],
  collapsedHeads: Set<string>,
  onToggleCollapse: (id: string) => void,
  onSelect: (id: string, agent: Department) => void,
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  const orchestrator = departments.find(d => d.tier === 'orchestrator') || null;
  const heads = departments
    .filter(d => d.tier === 'head')
    .sort((a, b) => DEPT_ORDER.indexOf(a.departmentId || '') - DEPT_ORDER.indexOf(b.departmentId || ''));

  const workersByHead: Record<string, Department[]> = {};
  for (const head of heads) {
    workersByHead[head.id] = departments.filter(
      w => w.tier === 'worker' && w.departmentHeadId === head.id
    );
  }

  const ORC_SIZE = 56;
  const HEAD_SIZE = 44;
  const WORK_SIZE = 28;
  const PAD = 80;
  const COL_GAP = 40;
  const CANVAS_W = 1400;

  const availW = CANVAS_W - PAD * 2;
  const colW = (availW - COL_GAP * 4) / 5;

  const orcY = 20;
  const headY = orcY + ORC_SIZE + 100;
  const workY = headY + HEAD_SIZE + 100;

  // Orchestrator
  if (orchestrator) {
    const ox = (CANVAS_W - ORC_SIZE) / 2;
    nodes.push({
      id: orchestrator.id,
      type: 'agentNode',
      draggable: true,
      position: { x: ox, y: orcY },
      data: { agent: orchestrator, tier: 'orchestrator' } as AgentNodeData,
    });

    // O→H edges
    for (const head of heads) {
      const hx = PAD + DEPT_ORDER.indexOf(head.departmentId || '') * (colW + COL_GAP) + colW / 2 - HEAD_SIZE / 2;
      edges.push({
        id: `O-${head.id}`,
        source: orchestrator.id,
        target: head.id,
        type: 'agentEdge',
        data: {
          status: orchestrator.status === 'active' || orchestrator.status === 'degraded' ? orchestrator.status : 'offline',
          accentColor: DEPT_ACCENTS[head.departmentId || ''] || '--color-accent',
        } as AgentEdgeData,
      });
    }
  }

  // Heads + workers
  for (let i = 0; i < heads.length; i++) {
    const head = heads[i];
    const cx = PAD + i * (colW + COL_GAP) + colW / 2;
    const hx = cx - HEAD_SIZE / 2;

    nodes.push({
      id: head.id,
      type: 'agentNode',
      draggable: true,
      position: { x: hx, y: headY },
      data: {
        agent: head,
        tier: 'head',
        collapsed: collapsedHeads.has(head.id),
        onToggleCollapse: () => onToggleCollapse(head.id),
      } as AgentNodeData,
    });

    const isCollapsed = collapsedHeads.has(head.id);
    const workerList = workersByHead[head.id] || [];

    if (!isCollapsed && workerList.length > 0) {
      const gap = WORK_SIZE + 8;
      const fanW = Math.min(colW * 0.55, (workerList.length - 1) * gap);
      const sp = workerList.length > 1 ? fanW / (workerList.length - 1) : 0;
      const sx = cx - fanW / 2;

      for (let j = 0; j < workerList.length; j++) {
        const worker = workerList[j];
        const wx = sx + j * sp - WORK_SIZE / 2;

        nodes.push({
          id: worker.id,
          type: 'agentNode',
          draggable: true,
          position: { x: wx, y: workY },
          data: { agent: worker, tier: 'worker' } as AgentNodeData,
        });

        const wStatus = worker.status;
        const hStatus = head.status;
        const connStatus =
          (wStatus === 'active' || wStatus === 'degraded') &&
          (hStatus === 'active' || hStatus === 'degraded')
            ? hStatus
            : 'offline';

        edges.push({
          id: `${head.id}-${worker.id}`,
          source: head.id,
          target: worker.id,
          type: 'agentEdge',
          data: {
            status: connStatus,
            accentColor: DEPT_ACCENTS[head.departmentId || ''] || '--color-accent',
          } as AgentEdgeData,
        });
      }
    }
  }

  return { nodes, edges };
}

function WorkflowCanvasInner({ departments, onOpenDetail }: WorkflowCanvasProps) {
  const collapsedHeads = useCanvasStore(s => s.collapsedHeads);
  const toggleCollapse = useCanvasStore(s => s.toggleCollapse);
  const selectNode = useCanvasStore(s => s.selectNode);
  const panelOpen = useCanvasStore(s => s.panelOpen);

  const onToggle = useCallback((id: string) => toggleCollapse(id), [toggleCollapse]);

  const onSelect = useCallback(
    (id: string, agent: Department) => selectNode(id, agent),
    [selectNode],
  );

  const { nodes, edges } = useMemo(
    () => buildNodesAndEdges(departments, collapsedHeads, onToggle, onSelect),
    [departments, collapsedHeads, onToggle, onSelect],
  );

  const onNodeClick = useCallback(
    (_: MouseEvent, node: Node) => {
      const agent = departments.find(d => d.id === node.id);
      if (agent) selectNode(node.id, agent);
    },
    [departments, selectNode],
  );

  const onPaneClick = useCallback(() => {
    selectNode(null);
  }, [selectNode]);

  if (departments.length === 0) {
    return (
      <div className="flex items-center justify-center h-[600px] text-xs text-[var(--color-muted)]">
        No agents configured. Add API keys to activate the canvas.
      </div>
    );
  }

  return (
    <div className="relative w-full h-[650px]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        selectionMode={SelectionMode.Partial}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.1}
        maxZoom={3}
        panOnDrag={[1, 2]}
        zoomOnScroll
        selectNodesOnDrag={false}
        nodesDraggable
        className="bg-[var(--color-bg)]"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="var(--color-border)"
        />
        <MiniMap
          style={{ display: useCanvasStore.getState().showMinimap ? 'block' : 'none' }}
          nodeColor={() => 'var(--color-accent)'}
          maskColor="var(--color-bg)"
          className="!border !border-[var(--color-border)] !rounded-lg !shadow-lg"
        />
      </ReactFlow>

      <CanvasControls />
      <PropertiesPanel onOpenDetail={onOpenDetail} />
    </div>
  );
}

export function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
