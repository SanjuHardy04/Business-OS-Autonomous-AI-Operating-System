import * as React from 'react';
import { Info, Settings as SettingsIcon } from 'lucide-react';

interface DemoModeBannerProps {
  onGoToSettings: () => void;
}

export function DemoModeBanner({ onGoToSettings }: DemoModeBannerProps) {
  return (
    <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
        <Info className="size-4 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium">Demo mode — sample data is shown</p>
          <p className="text-amber-800/80 dark:text-amber-300/80 mt-0.5">
            Agents stay offline until you add an API key. Logs and approvals below are preview data.
          </p>
        </div>
      </div>
      <button
        onClick={onGoToSettings}
        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-amber-950 hover:opacity-90 transition-opacity"
      >
        <SettingsIcon className="size-3" />
        Add API Keys
      </button>
    </div>
  );
}
