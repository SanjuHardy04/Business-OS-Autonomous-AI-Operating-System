import { ZoomIn, ZoomOut, Maximize2, Map } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { useCanvasStore } from './useCanvasStore';

export function CanvasControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const toggleMinimap = useCanvasStore(s => s.toggleMinimap);
  const showMinimap = useCanvasStore(s => s.showMinimap);

  return (
    <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1 shadow-lg">
      <button
        type="button"
        onClick={() => zoomIn()}
        className="flex size-7 items-center justify-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] transition-colors"
        title="Zoom in"
      >
        <ZoomIn className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => zoomOut()}
        className="flex size-7 items-center justify-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] transition-colors"
        title="Zoom out"
      >
        <ZoomOut className="size-3.5" />
      </button>
      <div className="mx-0.5 h-4 w-px bg-[var(--color-border)]" />
      <button
        type="button"
        onClick={() => fitView({ padding: 0.2 })}
        className="flex size-7 items-center justify-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] transition-colors"
        title="Fit to screen"
      >
        <Maximize2 className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={toggleMinimap}
        className={`flex size-7 items-center justify-center rounded-md transition-colors ${
          showMinimap
            ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
            : 'text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
        }`}
        title={showMinimap ? 'Hide minimap' : 'Show minimap'}
      >
        <Map className="size-3.5" />
      </button>
    </div>
  );
}
