import { create } from 'zustand';
import type { Department } from '../../types';

interface CanvasStore {
  selectedNodeId: string | null;
  selectedAgent: Department | null;
  panelOpen: boolean;
  viewMode: 'tree' | 'canvas';
  showMinimap: boolean;
  collapsedHeads: Set<string>;

  selectNode: (id: string | null, agent?: Department | null) => void;
  closePanel: () => void;
  setViewMode: (mode: 'tree' | 'canvas') => void;
  toggleMinimap: () => void;
  toggleCollapse: (headId: string) => void;
}

export const useCanvasStore = create<CanvasStore>((set) => ({
  selectedNodeId: null,
  selectedAgent: null,
  panelOpen: false,
  viewMode: 'tree',
  showMinimap: true,
  collapsedHeads: new Set(),

  selectNode: (id, agent) =>
    set({ selectedNodeId: id, selectedAgent: agent ?? null, panelOpen: !!id }),

  closePanel: () =>
    set({ selectedNodeId: null, selectedAgent: null, panelOpen: false }),

  setViewMode: (mode) =>
    set({ viewMode: mode, selectedNodeId: null, selectedAgent: null, panelOpen: false }),

  toggleMinimap: () =>
    set((s) => ({ showMinimap: !s.showMinimap })),

  toggleCollapse: (headId) =>
    set((s) => {
      const next = new Set(s.collapsedHeads);
      if (next.has(headId)) next.delete(headId);
      else next.add(headId);
      return { collapsedHeads: next };
    }),
}));
