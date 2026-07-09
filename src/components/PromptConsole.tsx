import * as React from 'react';
import {
  Terminal, RefreshCw, CheckCircle2, XCircle, AlertTriangle, FileText,
  Server, Layers, Activity, Zap, RotateCcw, Play, Cpu,
} from 'lucide-react';
import { api } from '../api/client';

type Tab = 'overview' | 'versions' | 'test' | 'config';

export function PromptConsole() {
  const [tab, setTab] = React.useState<Tab>('overview');
  const [summary, setSummary] = React.useState<any>(null);
  const [testResults, setTestResults] = React.useState<any[]>([]);
  const [versions, setVersions] = React.useState<any[]>([]);
  const [config, setConfig] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [deploying, setDeploying] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [deployResult, setDeployResult] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, tr, v, c] = await Promise.all([
        api.prompts.summary().catch(() => null),
        api.prompts.testResults(10).catch(() => null),
        api.prompts.versions().catch(() => null),
        api.prompts.config().catch(() => null),
      ]);
      setSummary(s);
      setTestResults(tr?.results || []);
      setVersions(v?.history || []);
      setConfig(c);
    } catch (err: any) {
      setError(err?.message || 'Failed to load prompt system');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const handleRunTests = async () => {
    setTesting(true);
    setError(null);
    try {
      const result = await api.prompts.testRun();
      setDeployResult(`Test run: ${result.totalPassed}/${result.totalPassed + result.totalFailed} passed (${result.aggregateScore}%)${result.regressionDetected ? ' — REGRESSION DETECTED' : ''}`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Test run failed');
    } finally {
      setTesting(false);
    }
  };

  const handleDeploy = async () => {
    setDeploying(true);
    setError(null);
    try {
      const result = await api.prompts.deploy({ targetVersion: 'v3', reason: 'Manual deploy from console' });
      setDeployResult(result.success ? 'Deploy successful' : `Deploy failed: ${result.errors.join(', ')}`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Deploy failed');
    } finally {
      setDeploying(false);
    }
  };

  const handleWarmCache = async () => {
    try {
      const result = await api.prompts.warmCache();
      setDeployResult(`Warmed ${result.warmed} prompts in cache`);
    } catch (err: any) {
      setError(err?.message || 'Cache warm failed');
    }
  };

  const handleClearCache = async () => {
    try {
      await api.prompts.clearCache();
      setDeployResult('Cache cleared');
    } catch (err: any) {
      setError(err?.message || 'Clear cache failed');
    }
  };

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'versions', label: 'Versions', icon: Layers },
    { id: 'test', label: 'Tests', icon: FileText },
    { id: 'config', label: 'Config', icon: Server },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-[var(--color-muted)]">
        <RefreshCw className="size-5 animate-spin mr-2" />
        Loading Prompt Console...
      </div>
    );
  }

  return (
    <div className="space-y-6 fade-in pb-16 select-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--color-border)] pb-4 gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[var(--color-text)] tracking-widest uppercase flex items-center gap-2">
            <Cpu className="size-5" /> Prompt Console
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-0.5">
            System #44 · Department AI Instructions · Production System Prompts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunTests}
            disabled={testing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all disabled:opacity-50"
          >
            <Play className="size-3.5" />
            {testing ? 'Running...' : 'Run Tests'}
          </button>
          <button
            onClick={handleWarmCache}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all"
          >
            <Zap className="size-3.5" />
            Warm Cache
          </button>
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </button>
          {error && (
            <span className="text-[10px] text-[var(--color-danger)] font-mono">{error}</span>
          )}
        </div>
      </div>

      {/* Deploy result banner */}
      {deployResult && (
        <div className="bg-[var(--color-accent-bg)] border border-[var(--color-border)] rounded-lg px-4 py-2 text-xs font-mono flex items-center gap-2">
          <AlertTriangle className="size-3.5 text-[var(--color-accent)]" />
          {deployResult}
          <button onClick={() => setDeployResult(null)} className="ml-auto text-[var(--color-muted)] hover:text-[var(--color-text)]">✕</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex bg-[var(--color-surface-solid)] rounded-lg border border-[var(--color-border)] p-0.5">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 text-xs font-mono px-4 py-1.5 rounded-md transition-all font-medium ${
              tab === t.id
                ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
            }`}
          >
            <t.icon className="size-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {/* Status cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="solid-card rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <Activity className="size-4 text-emerald-500" />
                <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Engine</span>
              </div>
              <div className="text-lg font-bold font-mono">{summary?.engine || '—'}</div>
            </div>
            <div className="solid-card rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <FileText className="size-4 text-blue-500" />
                <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Prompt Files</span>
              </div>
              <div className="text-lg font-bold font-mono">{summary?.promptFiles ?? '—'}</div>
            </div>
            <div className="solid-card rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <Zap className="size-4 text-amber-500" />
                <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Cache Size</span>
              </div>
              <div className="text-lg font-bold font-mono">{summary?.cacheSize ?? '—'}</div>
            </div>
            <div className="solid-card rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="size-4 text-violet-500" />
                <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Last Test</span>
              </div>
              <div className={`text-lg font-bold font-mono ${summary?.regressionDetected ? 'text-[var(--color-danger)]' : summary?.lastTestScore !== null ? 'text-emerald-500' : 'text-[var(--color-muted)]'}`}>
                {summary?.lastTestScore !== null ? `${summary.lastTestScore}%` : '—'}
              </div>
            </div>
          </div>

          {/* Config card */}
          {config && (
            <div className="solid-card rounded-xl p-4">
              <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">Assembly Config</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                <div><span className="text-[var(--color-muted)]">Base:</span> <span className="font-bold">{config.defaultBaseVersion}</span></div>
                <div><span className="text-[var(--color-muted)]">Safety:</span> <span className="font-bold">{config.defaultSafetyVersion}</span></div>
                <div><span className="text-[var(--color-muted)]">Max Tokens:</span> <span className="font-bold">{config.maxAssemblyTokens}</span></div>
                <div><span className="text-[var(--color-muted)]">Ceiling:</span> <span className="font-bold">{config.hardTokenCeiling}</span></div>
                <div><span className="text-[var(--color-muted)]">Enabled:</span> <span className={`font-bold ${config.enabled ? 'text-emerald-500' : 'text-[var(--color-danger)]'}`}>{config.enabled ? 'Yes' : 'No'}</span></div>
                <div><span className="text-[var(--color-muted)]">Degraded Fallback:</span> <span className={`font-bold ${config.degradedFallback ? 'text-emerald-500' : 'text-[var(--color-danger)]'}`}>{config.degradedFallback ? 'On' : 'Off'}</span></div>
              </div>
            </div>
          )}

          {/* Deploy section */}
          <div className="solid-card rounded-xl p-4">
            <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">Deploy Actions</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleDeploy}
                disabled={deploying}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-all disabled:opacity-50"
              >
                <RotateCcw className="size-3.5" />
                {deploying ? 'Deploying...' : 'Deploy v3 (immediate)'}
              </button>
              <button
                onClick={handleClearCache}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all"
              >
                <XCircle className="size-3.5" />
                Clear Cache
              </button>
            </div>
          </div>

          {/* Version history */}
          {versions.length > 0 && (
            <div className="solid-card rounded-xl p-4">
              <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">
                Version History ({versions.length})
              </p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {versions.slice(-20).reverse().map((v: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 text-[11px] font-mono py-1 border-b border-[var(--color-border)] last:border-0">
                    <span className="text-[var(--color-muted)]">{v.from || '—'}</span>
                    <span className="text-[var(--color-muted)]">→</span>
                    <span className="font-bold text-emerald-500">{v.to}</span>
                    <span className="text-[var(--color-muted)] ml-2">{v.agentId}</span>
                    <span className="text-[var(--color-muted)] ml-auto">{v.timestamp ? new Date(v.timestamp).toLocaleString() : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'versions' && (
        <div className="solid-card rounded-xl p-4">
          <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">
            Version Changes ({versions.length})
          </p>
          {versions.length === 0 ? (
            <div className="text-center py-12 text-[var(--color-muted)] font-mono text-xs">
              No version changes recorded yet
            </div>
          ) : (
            <div className="space-y-1 max-h-[500px] overflow-y-auto">
              {versions.slice(-50).reverse().map((v: any, i: number) => (
                <div key={i} className="flex items-center gap-2 text-[11px] font-mono py-2 border-b border-[var(--color-border)] last:border-0">
                  <span className="text-[var(--color-muted)] w-16">{v.from || '—'}</span>
                  <span className="text-[var(--color-muted)]">→</span>
                  <span className="font-bold text-emerald-500 w-16">{v.to}</span>
                  <span className="text-[var(--color-muted)] ml-2 w-32 truncate">{v.agentId}</span>
                  <span className="text-[var(--color-text-secondary)] flex-1 truncate">{v.reason}</span>
                  <span className="text-[var(--color-muted)] text-[10px]">{v.timestamp ? new Date(v.timestamp).toLocaleString() : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'test' && (
        <div className="space-y-4">
          {/* Test summary */}
          {testResults.length > 0 && (
            <div className="solid-card rounded-xl p-4">
              <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">
                Recent Test Results ({testResults.length})
              </p>
              {testResults.slice(-10).reverse().map((r: any, i: number) => (
                <div key={i} className="flex items-center gap-3 py-2 border-b border-[var(--color-border)] last:border-0 text-[11px] font-mono">
                  <div className={`flex items-center gap-1.5 ${r.regressionDetected ? 'text-[var(--color-danger)]' : 'text-emerald-500'}`}>
                    {r.regressionDetected ? <XCircle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                    <span className="font-bold">{r.score}%</span>
                  </div>
                  <span className="text-[var(--color-muted)]">{r.passed}/{r.passed + r.failed} passed</span>
                  {r.previousScore !== null && (
                    <span className={`${r.score >= r.previousScore ? 'text-emerald-500' : 'text-[var(--color-danger)]'}`}>
                      ({r.score >= r.previousScore ? '+' : ''}{r.score - r.previousScore}pts)
                    </span>
                  )}
                  <span className="text-[var(--color-muted)] ml-auto">{r.timestamp ? new Date(r.timestamp).toLocaleString() : ''}</span>
                </div>
              ))}
            </div>
          )}

          {/* Test controls */}
          <div className="solid-card rounded-xl p-4">
            <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">Test Controls</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleRunTests}
                disabled={testing}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all disabled:opacity-50"
              >
                <Play className="size-3.5" />
                {testing ? 'Running...' : 'Run All Tests (12 edge cases)'}
              </button>
              <button
                onClick={async () => {
                  try {
                    const result = await api.prompts.runEdgeCases();
                    setDeployResult(`Edge cases: ${result.aggregateScore}%`);
                  } catch (err: any) {
                    setError(err?.message);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all"
              >
                <Activity className="size-3.5" />
                Edge Cases Only
              </button>
              <button
                onClick={async () => {
                  try {
                    const result = await api.prompts.runRegressionGate();
                    setDeployResult(`Regression gate: ${result.aggregateScore}%`);
                  } catch (err: any) {
                    setError(err?.message);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 transition-all"
              >
                <AlertTriangle className="size-3.5" />
                Regression Gate Only
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'config' && config && (
        <div className="solid-card rounded-xl p-4">
          <p className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">Assembly Configuration</p>
          <div className="space-y-3 text-xs font-mono">
            {Object.entries(config).map(([key, value]) => (
              <div key={key} className="flex items-center gap-3 py-1.5 border-b border-[var(--color-border)] last:border-0">
                <span className="w-48 text-[var(--color-muted)]">{key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())}</span>
                <span className="font-bold">{String(value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
