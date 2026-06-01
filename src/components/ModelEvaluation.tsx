import * as React from 'react';
import { 
  FlaskConical, Terminal, Brain, ShieldCheck, RefreshCw } from 'lucide-react';
import { Department } from '../types';

interface ModelEvaluationProps {
  departments: Department[];
}



export function ModelEvaluation({ departments }: ModelEvaluationProps) {
  const [selectedDept, setSelectedDept] = React.useState(departments[0]?.id || '');
  const [customPrompt, setCustomPrompt] = React.useState('');
  const [isBenchin, setIsBenchin] = React.useState(false);
  const [benchOutput, setBenchOutput] = React.useState<any | null>(null);

  const modelMetrics: { name: string; latency: string; cost: string; safety: string; rating: string; score: number }[] = [];

  const handleBenchmark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt) return;

    setIsBenchin(true);
    setBenchOutput(null);

    const selectedModel = '—';
    const reason = 'No AI backend connected.';
    const costEst = 0;

    setBenchOutput({
      primarySelected: selectedModel,
      reason: reason,
      costEst: costEst,
      safetyConf: '—',
      latencyTarget: 0,
      tokens: 0,
      outputString: 'Routing Decision:\nNo AI backend connected.\nConfigure API keys to enable routing.'
    });
    setIsBenchin(false);
  };

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--color-border)] pb-4 gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[var(--color-accent)] tracking-widest uppercase flex items-center gap-2">
            <FlaskConical className="size-5" /> Model Evaluation Lab
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-0.5">Compare and benchmark AI models</p>
        </div>

        <div className="bg-[var(--color-surface-solid)] border border-[var(--color-border)] rounded px-3 py-1 text-[11px] font-mono text-[var(--color-muted)]">
          No benchmark data yet
        </div>
      </div>

      <div className="solid-card p-5 rounded">
        <h3 className="text-xs font-mono font-bold text-[var(--color-accent)] uppercase tracking-widest border-b border-[var(--color-border)] pb-3 mb-4">
          Model Benchmarks
        </h3>

        <div className="overflow-x-auto">
          {modelMetrics.length === 0 ? (
            <div className="text-center py-12 text-[var(--color-muted)] font-mono text-xs">
              No model benchmark data. Connect AI providers to see scores.
            </div>
          ) : (
          <table className="w-full text-left text-xs font-heading">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] font-mono">
                <th className="pb-2">Model</th>
                <th className="pb-2 text-center">Latency</th>
                <th className="pb-2 text-center">Cost (In/Out 1M)</th>
                <th className="pb-2 text-center">Safety</th>
                <th className="pb-2 text-center">Score</th>
                <th className="pb-2 text-right">Grade</th>
              </tr>
            </thead>
            <tbody>
              {modelMetrics.map((model) => (
                <tr key={model.name} className="border-b border-[var(--color-border)] last:border-none py-3 h-10 hover:bg-[var(--color-accent-bg)] transition-colors">
                  <td className="font-bold text-[var(--color-text)]">{model.name}</td>
                  <td className="text-center font-mono text-[var(--color-text-secondary)]">{model.latency}</td>
                  <td className="text-center font-mono text-[var(--color-text-secondary)]">{model.cost}</td>
                  <td className="text-center text-[var(--color-success)] font-mono">{model.safety}</td>
                  <td className="text-center">
                    <div className="w-24 bg-[var(--color-border)] h-1.5 rounded-full inline-block overflow-hidden mr-2">
                      <div className="h-full bg-[var(--color-secondary)] rounded" style={{ width: `${model.score}%` }} />
                    </div>
                    <span className="font-mono text-[10px] text-[var(--color-text)]">{model.score}%</span>
                  </td>
                  <td className="text-right">
                    <span className="bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/20 text-[var(--color-accent)] text-[9px] font-mono px-2 py-0.5 rounded">
                      {model.rating}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        <div className="solid-card p-5 rounded flex flex-col justify-between h-[420px]">
          <div>
            <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest border-b border-[var(--color-border)] pb-2 mb-4">
              Route Tester
            </h3>



            <form onSubmit={handleBenchmark} className="space-y-4">
              <div>
                <label className="block text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-1">
                  Agent Context
                </label>
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="w-full bg-[var(--color-surface-solid)] border border-[var(--color-border)] focus:border-[var(--color-accent)]/30 outline-none text-[var(--color-text)] text-xs px-2 py-1.5 rounded font-mono"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({d.model})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-1">
                  Prompt
                </label>
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Enter a prompt to test model routing..."
                  rows={4}
                  className="w-full bg-[var(--color-surface-solid)] border border-[var(--color-border)] focus:border-[var(--color-accent)]/30 outline-none text-[var(--color-text)] text-xs p-2.5 rounded font-heading resize-none"
                />
              </div>
            </form>
          </div>

          <button
            onClick={handleBenchmark}
            disabled={isBenchin || !customPrompt}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent)]/85 text-white dark:text-[#141210] font-bold text-xs rounded transition-all font-heading tracking-wide border border-transparent disabled:opacity-40"
          >
            {isBenchin ? (
              <><RefreshCw className="size-4 animate-spin" /> Analyzing...</>
            ) : (
              <><Brain className="size-4" /> Run Test</>
            )}
          </button>
        </div>

        <div className="solid-card p-5 rounded h-[420px] flex flex-col justify-between relative overflow-hidden">

          <div>
            <div className="border-b border-[var(--color-border)] pb-2.5 mb-4 flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest flex items-center gap-1">
                <Terminal className="size-3.5 text-[var(--color-accent)]" /> Results
              </span>
              <span className="text-[var(--color-muted)] font-bold text-[9px] font-mono tracking-widest">Output</span>
            </div>

            {benchOutput ? (
              <div className="space-y-3 font-mono text-xs text-[var(--color-text-secondary)]">

                <div className="p-3 border border-[var(--color-border)] bg-[var(--color-bg)] rounded grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[var(--color-muted)] block text-[9px]">Selected Model:</span>
                    <span className="text-[var(--color-accent)] font-bold block mt-0.5">{benchOutput.primarySelected}</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-muted)] block text-[9px]">Estimated Cost:</span>
                    <span className="text-[var(--color-success)] font-bold block mt-0.5">${benchOutput.costEst.toFixed(4)}</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-muted)] block text-[9px]">Safety:</span>
                    <span className="text-[var(--color-success)] font-bold block mt-0.5 flex items-center gap-1">
                      <ShieldCheck className="size-3.5" /> {benchOutput.safetyConf}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--color-muted)] block text-[9px]">Latency Target:</span>
                    <span className="text-[var(--color-text)] font-bold block mt-0.5">{benchOutput.latencyTarget}ms</span>
                  </div>
                </div>

                <div className="text-[11px] leading-relaxed select-text space-y-2 pt-2 border-t border-[var(--color-border)]">
                  <span className="text-[var(--color-muted)] block text-[9px]">Reasoning:</span>
                  <pre className="text-[var(--color-text-secondary)] font-mono text-[10.5px] whitespace-pre-wrap bg-[var(--color-surface-solid)] border border-[var(--color-border)] p-2.5 rounded h-[110px] overflow-y-auto">
                    {benchOutput.outputString}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-20 text-[var(--color-muted)] font-heading">
                <Terminal className="size-8 text-[var(--color-muted)] block mx-auto mb-2" />
                <span>No results yet</span>
                <span className="text-[10px] text-[var(--color-muted)] block mt-1">Enter a prompt and run the test.</span>
              </div>
            )}
          </div>

          <div className="text-[10px] text-[var(--color-muted)] font-mono text-center border-t border-[var(--color-border)] pt-2.5">
            Router v2
          </div>
        </div>
      </div>
    </div>
  );
}
