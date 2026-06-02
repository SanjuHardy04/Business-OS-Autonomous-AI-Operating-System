import * as React from 'react';
import type { Department, LiveLog } from '../../types';
import { FlowTreeNode } from './FlowTreeNode';
import { FlowTreePaths } from './FlowTreePaths';
import { FlowTreeDataFlow } from './FlowTreeDataFlow';
import { FlowDeptTicker } from './FlowDeptTicker';

interface FlowVerticalTreeProps {
  departments: Department[];
  logs: LiveLog[];
  onOpenDetail: (dept: Department) => void;
}

interface Pos {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  status: string;
  deptId: string;
}

type BP = 'desktop' | 'tablet-l' | 'tablet-p' | 'mobile';

const DEPT_ORDER = ['exec-ops', 'sec-risk', 'engineering', 'marketing', 'sales'];

function deptLogs(deptId: string, logs: LiveLog[]): LiveLog[] {
  const key = deptId.toUpperCase().slice(0, 2);
  return logs.filter(l => l.department.toUpperCase().slice(0, 2) === key).slice(0, 3);
}

function getBreakpoint(width: number): BP {
  if (width >= 1280) return 'desktop';
  if (width >= 1024) return 'tablet-l';
  if (width >= 640) return 'tablet-p';
  return 'mobile';
}

function buildWorkerMap(departments: Department[]): Record<string, string[]> {
  const heads = departments.filter(d => d.tier === 'head');
  const map: Record<string, string[]> = {};
  for (const h of heads) {
    map[h.id] = departments
      .filter(w => w.tier === 'worker' && w.departmentHeadId === h.id)
      .map(w => w.id);
  }
  return map;
}

export function FlowVerticalTree({ departments, logs, onOpenDetail }: FlowVerticalTreeProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(1200);
  const [height, setHeight] = React.useState(600);
  const [packetTrigger, setPacketTrigger] = React.useState(0);
  const prevLogsLen = React.useRef(0);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        setWidth(e.contentRect.width);
        setHeight(e.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => {
    const total = logs.reduce((s, l) => s + l.message.length, 0);
    if (total > prevLogsLen.current) {
      setPacketTrigger(n => n + 1);
    }
    prevLogsLen.current = total;
  }, [logs]);

  const bp = getBreakpoint(width);

  const orchestrator = React.useMemo(
    () => departments.find(d => d.tier === 'orchestrator') || null,
    [departments]
  );

  const heads = React.useMemo(
    () => departments.filter(d => d.tier === 'head').sort(
      (a, b) => DEPT_ORDER.indexOf(a.departmentId || '') - DEPT_ORDER.indexOf(b.departmentId || '')
    ),
    [departments]
  );

  const workerIdsByHead = React.useMemo(() => buildWorkerMap(departments), [departments]);

  function fanWorkers(
    workerIds: string[], cx: number, y: number, colW: number, ws: number, cw: number
  ): Pos[] {
    const n = workerIds.length;
    if (n === 0) return [];
    const gap = ws + 8;
    const fanW = Math.min(colW * 0.55, (n - 1) * gap);
    const sp = n > 1 ? fanW / (n - 1) : 0;
    const sx = cx - fanW / 2;
    return workerIds.map((wid, j) => {
      const w = departments.find(d => d.id === wid);
      return { id: wid, x: sx + j * sp - cw / 2, y, w: cw, h: ws, status: w?.status || 'offline', deptId: w?.departmentId || '' };
    });
  }

  const { orcPos, hpPositions, wpPositions } = React.useMemo(() => {
    const ORC_SIZE = bp === 'mobile' ? 44 : 56;
    const HEAD_SIZE = bp === 'mobile' ? 36 : bp === 'tablet-p' ? 38 : 44;
    const WORK_SIZE = bp === 'mobile' ? 26 : bp === 'tablet-l' ? 24 : bp === 'tablet-p' ? 22 : 28;
    const PAD = bp === 'mobile' ? 8 : 40;
    const COL_GAP = bp === 'mobile' ? 0 : 16;
    const WORK_CW = WORK_SIZE + 40;

    const availW = Math.max(width - PAD * 2, 200);
    const orcY = 20;
    const orcX = (width - ORC_SIZE - 80) / 2;
    const orcH = ORC_SIZE + (bp === 'mobile' ? 10 : 50);
    const headY = orcY + orcH + (bp === 'mobile' ? 30 : 60);
    const workY = headY + HEAD_SIZE + 60;

    const orcPosData: Pos | null = orchestrator
      ? { id: orchestrator.id, x: orcX, y: orcY, w: ORC_SIZE + 80, h: orcH, status: orchestrator.status, deptId: '' }
      : null;

    const hpPositionsData: Pos[] = [];
    const wpPositionsData: Pos[] = [];

    if (bp === 'mobile') {
      let curY = orcY + orcH + 40;
      for (const head of heads) {
        const hx = 8;
        hpPositionsData.push({ id: head.id, x: hx, y: curY, w: HEAD_SIZE + 80, h: HEAD_SIZE, status: head.status, deptId: head.departmentId || '' });
        curY += HEAD_SIZE + 12;
        const wIds = workerIdsByHead[head.id] || [];
        for (const wid of wIds) {
          const w = departments.find(d => d.id === wid);
          wpPositionsData.push({ id: wid, x: hx, y: curY, w: WORK_CW, h: WORK_SIZE, status: w?.status || 'offline', deptId: w?.departmentId || '' });
          curY += WORK_SIZE + 10;
        }
        curY += 30;
      }
    } else if (bp === 'tablet-p') {
      const groups = [
        { ids: [heads[0]?.id, heads[1]?.id].filter(Boolean), col: 0 },
        { ids: [heads[2]?.id].filter(Boolean), col: 1 },
        { ids: [heads[3]?.id, heads[4]?.id].filter(Boolean), col: 2 },
      ];
      const groupW = availW / 3;
      for (const group of groups) {
        const cx = PAD + group.col * groupW + groupW / 2;
        let gy = headY;
        for (const hid of group.ids) {
          const head = heads.find(h => h.id === hid);
          if (!head) continue;
          hpPositionsData.push({ id: head.id, x: cx - (HEAD_SIZE + 80) / 2, y: gy, w: HEAD_SIZE + 80, h: HEAD_SIZE, status: head.status, deptId: head.departmentId || '' });
          gy += HEAD_SIZE + 10;
          const wIds = workerIdsByHead[head.id] || [];
          wpPositionsData.push(...fanWorkers(wIds, cx, gy, groupW, WORK_SIZE, WORK_CW));
          gy += WORK_SIZE + 60;
        }
      }
    } else {
      const colW = (availW - COL_GAP * 4) / 5;
      for (let i = 0; i < heads.length; i++) {
        const head = heads[i];
        const cx = PAD + i * (colW + COL_GAP) + colW / 2;
        hpPositionsData.push({ id: head.id, x: cx - (HEAD_SIZE + 80) / 2, y: headY, w: HEAD_SIZE + 80, h: HEAD_SIZE, status: head.status, deptId: head.departmentId || '' });
        const wIds = workerIdsByHead[head.id] || [];
        wpPositionsData.push(...fanWorkers(wIds, cx, workY, colW, WORK_SIZE, WORK_CW));
      }
    }

    return { orcPos: orcPosData, hpPositions: hpPositionsData, wpPositions: wpPositionsData };
  }, [bp, width, orchestrator, heads, workerIdsByHead, departments]);

  return (
    <div ref={containerRef} className="relative w-full min-h-[600px] overflow-visible" style={{ height: Math.max(bp === 'mobile' ? 800 : 600, height) }}>
      {/* SVG connection paths */}
      <FlowTreePaths
        orchestratorPos={orcPos || null}
        headPositions={hpPositions}
        workerPositions={wpPositions}
        workersByHead={workerIdsByHead}
      />

      {/* Orchestrator node */}
      {orchestrator && orcPos && (
        <FlowTreeNode
          agent={orchestrator}
          tier="orchestrator"
          x={orcPos.x}
          y={orcPos.y}
          nodeSize={orcPos.h - (bp === 'mobile' ? 10 : 50) + 20}
          compact={bp === 'mobile'}
          onOpenDetail={onOpenDetail}
        />
      )}

      {/* Head nodes */}
      {hpPositions.map((pos, i) => {
        const head = heads.find(h => h.id === pos.id);
        if (!head) return null;
        return (
          <React.Fragment key={pos.id}>
            <FlowTreeNode
              agent={head}
              tier="head"
              x={pos.x}
              y={pos.y}
              nodeSize={pos.h}
              compact={bp === 'mobile'}
              onOpenDetail={onOpenDetail}
            />
            {/* Data flow animation */}
            <FlowTreeDataFlow
              trigger={packetTrigger + i}
              accentColor={`var(${head.departmentId === 'exec-ops' ? '--color-accent' : head.departmentId === 'sec-risk' ? '--color-danger' : head.departmentId === 'engineering' ? '--color-warning' : head.departmentId === 'marketing' ? '--color-secondary' : '--color-success'})`}
              direction="down"
            />
          </React.Fragment>
        );
      })}

      {/* Worker nodes */}
      {wpPositions.map(pos => {
        const worker = departments.find(d => d.id === pos.id);
        if (!worker) return null;
        const headId = worker.departmentHeadId;
        const head = heads.find(h => h.id === headId);
        return (
          <React.Fragment key={pos.id}>
            <FlowTreeNode
              agent={worker}
              tier="worker"
              x={pos.x}
              y={pos.y}
              nodeSize={pos.h}
              compact={bp === 'mobile'}
              onOpenDetail={onOpenDetail}
            />
          </React.Fragment>
        );
      })}

      {/* Per-department log tickers at bottom */}
      <div className={`absolute bottom-0 left-0 right-0 ${bp === 'mobile' ? 'hidden' : ''}`}>
        <div className="flex gap-3 px-10 pb-4">
          {heads.map(head => (
            <div
              key={head.id}
              className="flex-1 min-w-0 border-t border-[var(--color-border)] pt-2"
            >
              <div className="text-[7px] font-mono font-bold text-[var(--color-muted)] uppercase tracking-widest mb-1">
                {head.name}
              </div>
              <FlowDeptTicker
                logs={deptLogs(head.departmentId || '', logs)}
                accentVar={`--color-${head.accentColor}`}
                deptId={head.departmentId || ''}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
