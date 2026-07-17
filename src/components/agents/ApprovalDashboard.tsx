import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import {
  Shield, ShieldCheck, ShieldAlert, Check, X, Eye, EyeOff,
  RefreshCw, AlertTriangle, Loader2, ChevronDown, ChevronRight,
  Clock, Bot, User, Filter, SlidersHorizontal, History,
} from 'lucide-react';
import { api } from '../../api/client';
import type { UnifiedApprovalItem, DashboardStats, DashboardHealth, LlmResponseReview, DashboardConfig } from '../../../server/agents/advanced/approval-dashboard';

type TabType = 'feed' | 'reviews' | 'config';

export function ApprovalDashboard() {
  const [activeTab, setActiveTab] = useState<TabType>('feed');
  const [feed, setFeed] = useState<UnifiedApprovalItem[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [health, setHealth] = useState<DashboardHealth | null>(null);
  const [reviews, setReviews] = useState<LlmResponseReview[]>([]);
  const [config, setConfig] = useState<DashboardConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedFilter, setFeedFilter] = useState<string>('all');
  const [expandedReview, setExpandedReview] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showAction = (type: 'success' | 'error', text: string) => {
    setActionMsg({ type, text });
    setTimeout(() => setActionMsg(null), 3000);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [feedRes, statsRes, healthRes, reviewsRes, configRes] = await Promise.all([
        api.approvalDashboard.getFeed(),
        api.approvalDashboard.getStats(),
        api.approvalDashboard.getHealth(),
        api.approvalDashboard.getLlmReviews(),
        api.approvalDashboard.getConfig(),
      ]);
      setFeed(feedRes.items);
      setStats(statsRes);
      setHealth(healthRes);
      setReviews(reviewsRes);
      setConfig(configRes);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleApprove = async (id: string, source: string) => {
    try {
      await api.approvalDashboard.approve(id, source);
      showAction('success', `Approved ${id.slice(0, 8)}`);
      loadAll();
    } catch { showAction('error', 'Approve failed'); }
  };

  const handleReject = async (id: string, source: string) => {
    try {
      await api.approvalDashboard.reject(id, source);
      showAction('success', `Rejected ${id.slice(0, 8)}`);
      loadAll();
    } catch { showAction('error', 'Reject failed'); }
  };

  const handleReviewAction = async (id: string, approved: boolean) => {
    try {
      await api.approvalDashboard.reviewLlmResponse(id, approved);
      showAction('success', approved ? 'Approved' : 'Rejected');
      loadAll();
    } catch { showAction('error', 'Review action failed'); }
  };

  const filteredFeed = feedFilter === 'all' ? feed
    : feedFilter === 'tool-guard' ? feed.filter(i => i.source === 'tool-guard')
    : feedFilter === 'business' ? feed.filter(i => i.source === 'business')
    : feedFilter === 'pending' ? feed.filter(i => i.status === 'pending')
    : feed;

  const statusColor = (s: string) => {
    switch (s) {
      case 'pending': return 'text-amber-500 dark:text-amber-400';
      case 'approved': return 'text-emerald-500 dark:text-emerald-400';
      case 'rejected': return 'text-red-500 dark:text-red-400';
      default: return 'text-[var(--color-muted)]';
    }
  };

  const riskBadge = (level: string) => {
    const colors: Record<string, string> = {
      critical: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/30',
      high: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-500/30',
      medium: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30',
      low: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30',
    };
    return (
      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${colors[level] ?? colors.medium}`}>
        {level}
      </span>
    );
  };

  if (loading && !feed.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="size-6 animate-spin text-[var(--color-muted)]" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldAlert className="size-6 text-rose-500" />
          <div>
            <h1 className="text-lg font-semibold text-[var(--color-text)]">Approval Dashboard</h1>
            <p className="text-xs text-[var(--color-muted)]">
              {stats?.totalPending ?? 0} pending &middot; {stats?.totalDecided ?? 0} decided today
              &middot; {stats?.approvalRate ?? 0}% approval rate
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {health && (
            <span className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border ${
              health.status === 'healthy' ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : health.status === 'degraded' ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400'
              : 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400'
            }`}>
              {health.status === 'healthy' ? <ShieldCheck className="size-3" />
                : health.status === 'degraded' ? <AlertTriangle className="size-3" />
                : <ShieldAlert className="size-3" />}
              {health.status}
            </span>
          )}
          <button onClick={loadAll} className="flex items-center gap-1.5 text-xs text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors">
            <RefreshCw className="size-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-500/30 rounded-lg p-3">
          <AlertTriangle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionMsg && (
        <div className={`text-xs px-3 py-2 rounded-lg border ${
          actionMsg.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
            : 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400'
        }`}>
          {actionMsg.text}
        </div>
      )}

      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Pending', value: stats?.totalPending ?? 0, icon: Clock, color: 'text-amber-500' },
          { label: 'Decided', value: stats?.totalDecided ?? 0, icon: History, color: 'text-blue-500' },
          { label: 'Approval Rate', value: `${stats?.approvalRate ?? 0}%`, icon: ShieldCheck, color: 'text-emerald-500' },
          { label: 'Pending Reviews', value: stats?.pendingReviews ?? 0, icon: Eye, color: 'text-violet-500' },
        ].map(stat => (
          <div key={stat.label} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
              <stat.icon className={`size-3 ${stat.color}`} />
              {stat.label}
            </div>
            <span className="text-xl font-semibold text-[var(--color-text)]">{stat.value}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1 border-b border-[var(--color-border)]">
        {(['feed', 'reviews', 'config'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-xs font-medium transition-colors border-b-2 -mb-[1px] ${
              activeTab === tab
                ? 'text-[var(--color-text)] border-[var(--color-text)]'
                : 'text-[var(--color-muted)] border-transparent hover:text-[var(--color-text-secondary)]'
            }`}>
            {tab === 'feed' ? 'Approval Feed' : tab === 'reviews' ? 'LLM Reviews' : 'Configuration'}
          </button>
        ))}
      </div>

      {activeTab === 'feed' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Filter className="size-3.5 text-[var(--color-muted)]" />
            <div className="flex gap-1">
              {[
                { key: 'all', label: 'All' },
                { key: 'pending', label: 'Pending' },
                { key: 'tool-guard', label: 'Tool Guard' },
                { key: 'business', label: 'Business' },
              ].map(f => (
                <button key={f.key} onClick={() => setFeedFilter(f.key)}
                  className={`text-[10px] px-2.5 py-1 rounded-full border transition-colors ${
                    feedFilter === f.key
                      ? 'bg-[var(--color-text)] text-[var(--color-surface)] border-[var(--color-text)]'
                      : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'
                  }`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredFeed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-[var(--color-muted)]">
              <Shield className="size-8 mb-2 opacity-40" />
              <p className="text-sm">No approval requests</p>
            </div>
          ) : (
            filteredFeed.map(item => (
              <div key={item.id} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${
                      item.source === 'tool-guard'
                        ? 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-400'
                        : 'bg-cyan-50 dark:bg-cyan-950/20 border-cyan-200 dark:border-cyan-500/30 text-cyan-700 dark:text-cyan-400'
                    }`}>
                      {item.source}
                    </span>
                    {riskBadge(item.riskLevel)}
                    <span className={`text-xs font-medium ${statusColor(item.status)}`}>
                      {item.status}
                    </span>
                  </div>
                  <span className="text-[10px] text-[var(--color-muted)]">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text)]">
                  <Bot className="size-3.5 text-[var(--color-muted)]" />
                  {item.agentName || item.agentId}
                  <span className="text-[var(--color-muted)] font-normal">&rarr;</span>
                  <code className="text-xs bg-[var(--color-surface-secondary)] dark:bg-[#141210] px-1.5 py-0.5 rounded">
                    {item.action}
                  </code>
                </div>

                {item.description && (
                  <p className="text-xs text-[var(--color-text-secondary)]">{item.description}</p>
                )}

                {item.args && Object.keys(item.args).length > 0 && (
                  <pre className="text-[10px] bg-[var(--color-surface-secondary)] dark:bg-[#141210] p-2 rounded-lg overflow-x-auto text-[var(--color-text-secondary)] max-h-24">
                    {JSON.stringify(item.args, null, 1)}
                  </pre>
                )}

                {item.status === 'pending' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button onClick={() => handleApprove(item.id, item.source)}
                      className="flex items-center gap-1 text-[10px] px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-500/20 transition-colors">
                      <Check className="size-3" /> Approve
                    </button>
                    <button onClick={() => handleReject(item.id, item.source)}
                      className="flex items-center gap-1 text-[10px] px-3 py-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-500/20 transition-colors">
                      <X className="size-3" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'reviews' && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-[var(--color-muted)]">
              <EyeOff className="size-8 mb-2 opacity-40" />
              <p className="text-sm">No LLM response reviews</p>
            </div>
          ) : (
            reviews.map(review => (
              <div key={review.id} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bot className="size-3.5 text-[var(--color-muted)]" />
                    <span className="text-xs font-medium text-[var(--color-text)]">
                      {review.agentName || review.agentId}
                    </span>
                    {review.reviewed ? (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                        review.approved
                          ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                          : 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400'
                      }`}>
                        {review.approved ? 'Approved' : 'Rejected'}
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full border bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400">
                        Pending Review
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[var(--color-muted)]">
                      {new Date(review.createdAt).toLocaleString()}
                    </span>
                    <button onClick={() => setExpandedReview(expandedReview === review.id ? null : review.id)}
                      className="text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors">
                      {expandedReview === review.id ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="text-xs text-[var(--color-text-secondary)] line-clamp-2">{review.prompt}</div>

                {expandedReview === review.id && (
                  <div className="space-y-2 pt-1 border-t border-[var(--color-border)]">
                    <div>
                      <p className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider mb-1">Prompt</p>
                      <div className="text-xs text-[var(--color-text-secondary)] bg-[var(--color-surface-secondary)] dark:bg-[#141210] p-2 rounded-lg whitespace-pre-wrap max-h-32 overflow-y-auto">
                        {review.prompt}
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider mb-1">Response</p>
                      <div className="text-xs text-[var(--color-text-secondary)] bg-[var(--color-surface-secondary)] dark:bg-[#141210] p-2 rounded-lg whitespace-pre-wrap max-h-48 overflow-y-auto">
                        {review.response}
                      </div>
                    </div>

                    {!review.reviewed && (
                      <div className="flex items-center gap-2 pt-1">
                        <button onClick={() => handleReviewAction(review.id, true)}
                          className="flex items-center gap-1 text-[10px] px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-500/20 transition-colors">
                          <Check className="size-3" /> Approve
                        </button>
                        <button onClick={() => handleReviewAction(review.id, false)}
                          className="flex items-center gap-1 text-[10px] px-3 py-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-500/20 transition-colors">
                          <X className="size-3" /> Reject
                        </button>
                      </div>
                    )}

                    {review.reviewed && review.note && (
                      <div className="text-xs text-[var(--color-text-secondary)]">
                        <span className="font-medium text-[var(--color-text)]">Note:</span> {review.note}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'config' && config && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
          <h3 className="text-xs font-medium text-[var(--color-text)]">Dashboard Configuration</h3>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'Max Feed Items', value: config.maxFeedItems },
              { label: 'Auto-Refresh (ms)', value: config.autoRefreshMs },
              { label: 'Enabled', value: config.enabled ? 'Yes' : 'No' },
              { label: 'Log Retention', value: config.logRetention },
            ].map(field => (
              <div key={field.label} className="space-y-0.5">
                <p className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">{field.label}</p>
                <p className="text-sm text-[var(--color-text)]">{String(field.value)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
