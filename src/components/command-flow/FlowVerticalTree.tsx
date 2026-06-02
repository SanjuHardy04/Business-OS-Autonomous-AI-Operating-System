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

  const { orcPos, hpPositions, wpPositions } = React.useMemo(() => {
    const ORC_SIZE = bp === 'mobile' ? 44 : 56;
    const HEAD_SIZE = bp === 'mobile' ? 36 : bp === 'tablet-p' ? 38 : 44;
    const WORK_SIZE = bp === 'mobile' ? 26 : bp === 'tablet-p' ? 22 : 28;
    const PAD = bp === 'mobile' ? 8 : 40;
    const COL_GAP = bp === 'mobile' ? 0 : 8;

    const availW = Math.max(width - PAD * 2, 200);
    let orcY = 20;
    let headY: number;
    let workY: number;

    const orcX = (width - ORC_SIZE - 80) / 2;
    const orcH = ORC_SIZE + (bp === 'mobile' ? 10 : 50);
    headY = orcY + orcH + (bp === 'mobile' ? 30 : 60);
    workY = headY + HEAD_SIZE + (bp === 'mobile' ? 30 : 60);

    const orcPosData: Pos | null = orchestrator
      ? { id: orchestrator.id, x: orcX, y: orcY, w: ORC_SIZE + 80, h: orcH, status: orchestrator.status }
      : null;

    let hpPositionsData: Pos[] = [];
    let wpPositionsData: Pos[] = [];

    if (bp === 'mobile') {
      let curY = orcY + orcH + 40;
      for (const head of heads) {
        const hx = 8;
        hpPositionsData.push({
          id: head.id,
          x: hx,
          y: curY,
          w: HEAD_SIZE + 80,
          h: HEAD_SIZE,
          status: head.status,
        });
        curY += HEAD_SIZE + 10;

        const workerIds = workerIdsByHead[head.id] || [];
        let wx = 8;
        for (const wid of workerIds) {
          const w = departments.find(d => d.id === wid);
          wpPositionsData.push({
            id: wid,
            x: wx,
            y: curY,
            w: WORK_SIZE + 40,
            h: WORK_SIZE,
            status: w?.status || 'offline',
          });
          wx += WORK_SIZE + 50;
          if (wx + WORK_SIZE + 50 > width) {
            wx = 8;
            curY += WORK_SIZE + 40;
          }
        }
        curY += WORK_SIZE + 50;
      }
    } else if (bp === 'tablet-p') {
      const groups = [
        { ids: [heads[0]?.id, heads[1]?.id].filter(Boolean), col: 0, label: 'exec+sec' },
        { ids: [heads[2]?.id].filter(Boolean), col: 1, label: 'eng' },
        { ids: [heads[3]?.id, heads[4]?.id].filter(Boolean), col: 2, label: 'mkt+sales' },
      ];
      const groupW = availW / 3;

      for (const group of groups) {
        const baseX = PAD + group.col * groupW;
        let innerY = headY;
        for (const hid of group.ids) {
          const head = heads.find(h => h.id === hid);
          if (!head) continue;
          const gx = baseX + (groupW - (HEAD_SIZE + 80)) / 2;
          hpPositionsData.push({
            id: head.id,
            x: gx,
            y: innerY,
            w: HEAD_SIZE + 80,
            h: HEAD_SIZE,
            status: head.status,
          });
          innerY += HEAD_SIZE + 8;

          const workerIds = workerIdsByHead[head.id] || [];
          let wy = workY;
          for (const wid of workerIds) {
            const w = departments.find(d => d.id === wid);
            wpPositionsData.push({
              id: wid,
              x: gx + (HEAD_SIZE + 80 - (WORK_SIZE + 40)) / 2,
              y: wy,
              w: WORK_SIZE + 40,
              h: WORK_SIZE,
              status: w?.status || 'offline',
            });
            wy += WORK_SIZE + 12;
          }
        }
      }
    } else {
      const colW = (availW - COL_GAP * 4) / 5;
      for (let i = 0; i < heads.length; i++) {
        const head = heads[i];
        const hx = PAD + i * (colW + COL_GAP) + (colW - (HEAD_SIZE + 80)) / 2;
        hpPositionsData.push({
          id: head.id,
          x: hx,
          y: headY,
          w: HEAD_SIZE + 80,
          h: HEAD_SIZE,
          status: head.status,
        });

        const workerIds = workerIdsByHead[head.id] || [];
        let wy = workY;
        for (const wid of workerIds) {
          const w = departments.find(d => d.id === wid);
          wpPositionsData.push({
            id: wid,
            x: hx + (HEAD_SIZE + 80 - (WORK_SIZE + 40)) / 2,
            y: wy,
            w: WORK_SIZE + 40,
            h: WORK_SIZE,
            status: w?.status || 'offline',
          });
          wy += WORK_SIZE + 10;
        }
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
