import { useState } from 'react';
import { Key, Copy, Check, Eye, EyeOff } from 'lucide-react';
import type { AppRegistration } from '../../../server/contract/types';

export function ApiKeysTab({ app }: { app: AppRegistration }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(app.apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <div className="space-y-4">
      <h5 className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">API Credentials</h5>

      <div className="p-3 rounded-lg bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724]">
        <label className="block text-[10px] text-[#b0a9a0] dark:text-[#5e5a56] mb-1 uppercase tracking-wider font-medium">API Key</label>
        <div className="flex items-center gap-2">
          <code className="flex-1 text-xs font-mono text-[#1c1917] dark:text-[#f0ece6] bg-white dark:bg-[#0f0e0c] px-2 py-1.5 rounded border border-[#e8e4de] dark:border-[#2a2724] truncate">
            {revealed ? app.apiKey : `${app.apiKey.slice(0, 8)}${'•'.repeat(24)}`}
          </code>
          <button onClick={() => setRevealed(!revealed)} className="p-1.5 rounded hover:bg-[#e8e4de] dark:hover:bg-[#2a2724] transition-colors" title={revealed ? 'Hide' : 'Reveal'}>
            {revealed ? <EyeOff className="size-3.5 text-[#8a8075]" /> : <Eye className="size-3.5 text-[#8a8075]" />}
          </button>
          <button onClick={handleCopy} className="p-1.5 rounded hover:bg-[#e8e4de] dark:hover:bg-[#2a2724] transition-colors" title="Copy">
            {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5 text-[#8a8075]" />}
          </button>
        </div>
      </div>

      <div className="p-3 rounded-lg bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724]">
        <label className="block text-[10px] text-[#b0a9a0] dark:text-[#5e5a56] mb-1 uppercase tracking-wider font-medium">Ingest Endpoint</label>
        <p className="text-xs font-mono text-[#1c1917] dark:text-[#f0ece6]">
          POST /ingest/event
        </p>
        <p className="text-[10px] text-[#8a8075] dark:text-[#87807a] mt-1">
          Send events to this endpoint with your API key in the body.
        </p>
      </div>

      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
        <p className="text-[10px] text-amber-700 dark:text-amber-300">
          Copy this API key now. You will not be able to see it again after closing this view.
        </p>
      </div>
    </div>
  );
}
