import * as React from 'react';
import { api } from '../api/client';
import {
  Swords, Trophy, Plus, Play, Square, RotateCcw, Trash2,
  UserPlus, UserMinus, ScrollText, Loader2, AlertTriangle,
  CheckCircle, XCircle, Clock, RefreshCw, List, FileText,
} from 'lucide-react';
import type {
  Arena, Match, Participant, Score, LeaderboardEntry, Scenario, TranscriptEntry,
} from '../../server/agents/advanced/arena';

type Tab = 'arenas' | 'matches' | 'leaderboard' | 'scenarios';

export function AgentArena() {
  const [tab, setTab] = React.useState<Tab>('arenas');
  const [arenas, setArenas] = React.useState<Arena[]>([]);
  const [selectedArena, setSelectedArena] = React.useState<Arena | null>(null);
  const [matches, setMatches] = React.useState<Match[]>([]);
  const [selectedMatch, setSelectedMatch] = React.useState<Match | null>(null);
  const [leaderboard, setLeaderboard] = React.useState<LeaderboardEntry[]>([]);
  const [globalLeaderboard, setGlobalLeaderboard] = React.useState<LeaderboardEntry[]>([]);
  const [scenarios, setScenarios] = React.useState<Scenario[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionMsg, setActionMsg] = React.useState<string | null>(null);
  const [showCreate, setShowCreate] = React.useState(false);
  const [showCreateScenario, setShowCreateScenario] = React.useState(false);

  const showAction = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 3000);
  };

  const loadArenas = React.useCallback(async () => {
    try { setLoading(true); setError(null); const res = await api.arena.list(); setArenas(res.arenas); }
    catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, []);

  const loadLeaderboard = React.useCallback(async () => {
    try {
      const [arenaLb, globalLb] = await Promise.all([
        selectedArena ? api.arena.leaderboard(selectedArena.id) : Promise.resolve({ entries: [], totalEntries: 0 }),
        api.arena.globalLeaderboard(),
      ]);
      setLeaderboard(arenaLb.entries);
      setGlobalLeaderboard(globalLb.entries);
    } catch (e) { setError(String(e)); }
  }, [selectedArena]);

  const loadScenarios = React.useCallback(async () => {
    try { const res = await api.arena.listScenarios(); setScenarios(res.scenarios); }
    catch (e) { setError(String(e)); }
  }, []);

  React.useEffect(() => { loadArenas(); loadScenarios(); }, [loadArenas, loadScenarios]);

  React.useEffect(() => { if (tab === 'leaderboard') loadLeaderboard(); }, [tab, loadLeaderboard]);

  const handleSelectArena = async (arena: Arena) => {
    setSelectedArena(arena);
    setSelectedMatch(null);
    try {
      const res = await api.arena.listMatches(arena.id);
      setMatches(res.matches);
      setTab('matches');
    } catch (e) { setError(String(e)); }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const arena = await api.arena.create({
        name: fd.get('name') as string,
        description: fd.get('description') as string || undefined,
        mode: (fd.get('mode') as any) || 'competitive',
        matchType: (fd.get('matchType') as any) || 'head-to-head',
      });
      setShowCreate(false);
      showAction(`Arena "${arena.name}" created`);
      await loadArenas();
    } catch (e) { setError(String(e)); }
  };

  const handleCreateScenario = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const criteria = (fd.get('judgeCriteria') as string || '').split(',').map(s => s.trim()).filter(Boolean);
      await api.arena.createScenario({
        name: fd.get('name') as string,
        description: fd.get('description') as string || undefined,
        mode: (fd.get('mode') as any) || 'competitive',
        systemPrompt: fd.get('systemPrompt') as string,
        judgeCriteria: criteria,
      });
      setShowCreateScenario(false);
      showAction('Scenario created');
      await loadScenarios();
    } catch (e) { setError(String(e)); }
  };

  const handleAddParticipant = async (arenaId: string) => {
    const agentId = prompt('Enter agent ID:');
    if (!agentId) return;
    try {
      await api.arena.addParticipant(arenaId, { agentId, agentName: agentId });
      showAction('Participant added');
      const arena = await api.arena.get(arenaId);
      setSelectedArena(arena);
    } catch (e) { setError(String(e)); }
  };

  const handleRemoveParticipant = async (arenaId: string, participantId: string) => {
    try {
      await api.arena.removeParticipant(arenaId, participantId);
      showAction('Participant removed');
      const arena = await api.arena.get(arenaId);
      setSelectedArena(arena);
    } catch (e) { setError(String(e)); }
  };

  const handleStart = async (id: string) => {
    try { await api.arena.start(id); showAction('Arena started'); await loadArenas(); }
    catch (e) { setError(String(e)); }
  };

  const handleEnd = async (id: string) => {
    try { await api.arena.end(id); showAction('Arena ended'); await loadArenas(); }
    catch (e) { setError(String(e)); }
  };

  const handleReset = async (id: string) => {
    try { await api.arena.reset(id); showAction('Arena reset'); await loadArenas(); }
    catch (e) { setError(String(e)); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this arena?')) return;
    try { await api.arena.delete(id); showAction('Arena deleted'); setSelectedArena(null); await loadArenas(); }
    catch (e) { setError(String(e)); }
  };

  const selectMatch = async (match: Match) => {
    if (!selectedArena) return;
    try {
      const full = await api.arena.getMatch(selectedArena.id, match.id);
      setSelectedMatch(full);
    } catch (e) { setError(String(e)); }
  };

  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'arenas', label: 'Arenas', icon: <Swords className="size-4" /> },
    { id: 'matches', label: 'Matches', icon: <ScrollText className="size-4" /> },
    { id: 'leaderboard', label: 'Leaderboard', icon: <Trophy className="size-4" /> },
    { id: 'scenarios', label: 'Scenarios', icon: <FileText className="size-4" /> },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Swords className="size-8 text-purple-500" />
          <h1 className="text-2xl font-bold dark:text-white">Agent Arena</h1>
        </div>
        <div className="flex items-center gap-2">
          {actionMsg && <span className="text-sm text-emerald-600 dark:text-emerald-400">{actionMsg}</span>}
          <button onClick={loadArenas} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            <RefreshCw className="size-4 text-gray-500" />
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-start gap-2">
          <AlertTriangle className="size-4 text-red-500 mt-0.5 shrink-0" />
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b dark:border-gray-700">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t.id
                ? 'border-purple-500 text-purple-600 dark:text-purple-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
            }`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Tab: Arenas */}
      {tab === 'arenas' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold dark:text-white">All Arenas</h2>
            <button onClick={() => setShowCreate(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700">
              <Plus className="size-4" /> New Arena
            </button>
          </div>

          {showCreate && (
            <form onSubmit={handleCreate} className="mb-6 p-4 border dark:border-gray-700 rounded-xl bg-gray-50 dark:bg-gray-800/50">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Name *</label>
                  <input name="name" required className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Mode</label>
                  <select name="mode" className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm">
                    <option value="competitive">Competitive</option>
                    <option value="collaborative">Collaborative</option>
                    <option value="mixed">Mixed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Match Type</label>
                  <select name="matchType" className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm">
                    <option value="head-to-head">Head to Head</option>
                    <option value="round-robin">Round Robin</option>
                    <option value="free-for-all">Free for All</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Description</label>
                  <input name="description" className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm" />
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button type="submit" className="px-4 py-1.5 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700">Create</button>
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-1.5 border dark:border-gray-600 rounded-lg text-sm dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">Cancel</button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="size-6 text-purple-500 animate-spin" /></div>
          ) : arenas.length === 0 ? (
            <div className="text-center py-12 text-gray-500 dark:text-gray-400">No arenas yet. Create one to get started.</div>
          ) : (
            <div className="grid gap-4">
              {arenas.map(arena => (
                <div key={arena.id}
                  className={`p-4 border dark:border-gray-700 rounded-xl cursor-pointer transition-colors hover:border-purple-300 dark:hover:border-purple-600 ${
                    selectedArena?.id === arena.id ? 'border-purple-500 dark:border-purple-400 bg-purple-50 dark:bg-purple-900/10' : 'bg-white dark:bg-gray-800/50'
                  }`}
                  onClick={() => handleSelectArena(arena)}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold dark:text-white">{arena.name}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400">{arena.description || `${arena.mode} · ${arena.matchType}`}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        arena.status === 'running' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' :
                        arena.status === 'completed' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' :
                        'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                      }`}>
                        {arena.status === 'running' && <><Loader2 className="size-3 inline animate-spin mr-1" />Running</>}
                        {arena.status === 'completed' && <><CheckCircle className="size-3 inline mr-1" />Completed</>}
                        {arena.status === 'idle' && <><Clock className="size-3 inline mr-1" />Idle</>}
                        {arena.status === 'cancelled' && <><XCircle className="size-3 inline mr-1" />Cancelled</>}
                      </span>
                      <span className="text-xs text-gray-400">{arena.participants.length} participants</span>
                    </div>
                  </div>
                  {selectedArena?.id === arena.id && (
                    <div className="mt-4 pt-4 border-t dark:border-gray-700">
                      <div className="flex flex-wrap gap-2 mb-3">
                        {arena.status === 'idle' && (
                          <>
                            <button onClick={(e) => { e.stopPropagation(); handleStart(arena.id); }}
                              className="flex items-center gap-1 px-3 py-1 bg-green-600 text-white rounded-lg text-xs hover:bg-green-700">
                              <Play className="size-3" /> Start
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleAddParticipant(arena.id); }}
                              className="flex items-center gap-1 px-3 py-1 border dark:border-gray-600 rounded-lg text-xs dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
                              <UserPlus className="size-3" /> Add Agent
                            </button>
                          </>
                        )}
                        {arena.status === 'running' && (
                          <button onClick={(e) => { e.stopPropagation(); handleEnd(arena.id); }}
                            className="flex items-center gap-1 px-3 py-1 bg-red-600 text-white rounded-lg text-xs hover:bg-red-700">
                            <Square className="size-3" /> End
                          </button>
                        )}
                        {arena.status === 'completed' && (
                          <button onClick={(e) => { e.stopPropagation(); handleReset(arena.id); }}
                            className="flex items-center gap-1 px-3 py-1 border dark:border-gray-600 rounded-lg text-xs dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
                            <RotateCcw className="size-3" /> Reset
                          </button>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); handleDelete(arena.id); }}
                          className="flex items-center gap-1 px-3 py-1 text-red-600 border border-red-200 dark:border-red-800 rounded-lg text-xs hover:bg-red-50 dark:hover:bg-red-900/20">
                          <Trash2 className="size-3" /> Delete
                        </button>
                      </div>
                      {arena.participants.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Participants</p>
                          {arena.participants.map(p => (
                            <div key={p.id} className="flex items-center justify-between px-3 py-1.5 bg-gray-50 dark:bg-gray-800 rounded-lg">
                              <div className="flex items-center gap-2">
                                <span className="text-lg">{p.avatar}</span>
                                <span className="text-sm dark:text-gray-200">{p.agentName}</span>
                                <span className="text-xs text-gray-400">({p.agentId})</span>
                              </div>
                              {arena.status === 'idle' && (
                                <button onClick={(e) => { e.stopPropagation(); handleRemoveParticipant(arena.id, p.id); }}
                                  className="text-gray-400 hover:text-red-500">
                                  <UserMinus className="size-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Matches */}
      {tab === 'matches' && (
        <div>
          {!selectedArena ? (
            <div className="text-center py-12 text-gray-500 dark:text-gray-400">Select an arena first.</div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold dark:text-white">
                  Matches — {selectedArena.name}
                </h2>
                <button onClick={() => loadArenas()}
                  className="flex items-center gap-1 px-3 py-1.5 border dark:border-gray-600 rounded-lg text-sm dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
                  <RefreshCw className="size-3.5" /> Refresh
                </button>
              </div>

              <div className="grid gap-3">
                {matches.map(match => (
                  <div key={match.id}
                    className={`p-4 border dark:border-gray-700 rounded-xl cursor-pointer ${
                      selectedMatch?.id === match.id ? 'border-purple-500 dark:border-purple-400 bg-purple-50 dark:bg-purple-900/10' : 'bg-white dark:bg-gray-800/50'
                    } hover:border-purple-300 dark:hover:border-purple-600`}
                    onClick={() => selectMatch(match)}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium dark:text-white">Round {match.round}</span>
                        <span className="text-xs text-gray-400">{match.type}</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        match.status === 'running' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' :
                        match.status === 'completed' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' :
                        match.status === 'timed_out' ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300' :
                        'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                      }`}>{match.status}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                      <span>{match.participantIds.length} participants</span>
                      {match.scores.length > 0 && <span>· {match.scores.length} scores</span>}
                      {match.transcript.length > 0 && <span>· {match.transcript.length} turns</span>}
                    </div>
                    {selectedMatch?.id === match.id && match.transcript.length > 0 && (
                      <div className="mt-3 pt-3 border-t dark:border-gray-700 max-h-48 overflow-y-auto space-y-1.5">
                        {match.transcript.map((entry, i) => (
                          <div key={i} className="text-xs p-2 rounded bg-gray-50 dark:bg-gray-800">
                            <span className="font-medium text-purple-600 dark:text-purple-400">Turn {entry.turn}</span>
                            <span className="text-gray-400 ml-2">{entry.participantId}:</span>
                            <span className="text-gray-600 dark:text-gray-300 ml-1">{entry.content}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {selectedMatch?.id === match.id && match.scores.length > 0 && (
                      <div className="mt-3 pt-3 border-t dark:border-gray-700 space-y-1">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Scores</p>
                        {match.scores.map(score => (
                          <div key={score.participantId} className="flex items-center justify-between text-xs px-3 py-1.5 bg-gray-50 dark:bg-gray-800 rounded">
                            <span className="font-medium dark:text-gray-200">{score.participantId}</span>
                            <span className="text-purple-600 dark:text-purple-400 font-bold">{score.totalPoints} pts</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab: Leaderboard */}
      {tab === 'leaderboard' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold dark:text-white">
              {selectedArena ? `Leaderboard — ${selectedArena.name}` : 'Global Leaderboard'}
            </h2>
            <select onChange={(e) => setSelectedArena(arenas.find(a => a.id === e.target.value) ?? null)}
              className="px-3 py-1.5 border dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 dark:text-white">
              <option value="">Global</option>
              {arenas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="size-6 animate-spin text-purple-500" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b dark:border-gray-700">
                    <th className="text-left py-3 px-2 dark:text-gray-300">#</th>
                    <th className="text-left py-3 px-2 dark:text-gray-300">Agent</th>
                    <th className="text-center py-3 px-2 dark:text-gray-300">Played</th>
                    <th className="text-center py-3 px-2 dark:text-gray-300">Wins</th>
                    <th className="text-center py-3 px-2 dark:text-gray-300">Losses</th>
                    <th className="text-center py-3 px-2 dark:text-gray-300">Draws</th>
                    <th className="text-center py-3 px-2 dark:text-gray-300">Win Rate</th>
                    <th className="text-right py-3 px-2 dark:text-gray-300">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {(leaderboard.length > 0 ? leaderboard : globalLeaderboard).map(entry => (
                    <tr key={entry.agentId} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td className="py-2.5 px-2 dark:text-gray-300">
                        {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`}
                      </td>
                      <td className="py-2.5 px-2 font-medium dark:text-white">{entry.agentName}</td>
                      <td className="text-center py-2.5 px-2 dark:text-gray-300">{entry.totalMatches}</td>
                      <td className="text-center py-2.5 px-2 text-green-600 dark:text-green-400">{entry.wins}</td>
                      <td className="text-center py-2.5 px-2 text-red-600 dark:text-red-400">{entry.losses}</td>
                      <td className="text-center py-2.5 px-2 text-gray-500 dark:text-gray-400">{entry.draws}</td>
                      <td className="text-center py-2.5 px-2 dark:text-gray-300">{(entry.winRate * 100).toFixed(0)}%</td>
                      <td className="text-right py-2.5 px-2 font-bold text-purple-600 dark:text-purple-400">{entry.totalPoints}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Scenarios */}
      {tab === 'scenarios' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold dark:text-white">Scenario Library</h2>
            <button onClick={() => setShowCreateScenario(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700">
              <Plus className="size-4" /> New Scenario
            </button>
          </div>

          {showCreateScenario && (
            <form onSubmit={handleCreateScenario} className="mb-6 p-4 border dark:border-gray-700 rounded-xl bg-gray-50 dark:bg-gray-800/50">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Name *</label>
                  <input name="name" required className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Mode *</label>
                  <select name="mode" required className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm">
                    <option value="competitive">Competitive</option>
                    <option value="collaborative">Collaborative</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">System Prompt *</label>
                  <textarea name="systemPrompt" required rows={4}
                    className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Judge Criteria * <span className="text-gray-400 font-normal">(comma separated)</span></label>
                  <input name="judgeCriteria" required placeholder="accuracy, creativity, speed"
                    className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Description</label>
                  <input name="description" className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white text-sm" />
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button type="submit" className="px-4 py-1.5 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700">Create</button>
                <button type="button" onClick={() => setShowCreateScenario(false)} className="px-4 py-1.5 border dark:border-gray-600 rounded-lg text-sm dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">Cancel</button>
              </div>
            </form>
          )}

          {scenarios.length === 0 ? (
            <div className="text-center py-12 text-gray-500 dark:text-gray-400">No scenarios yet.</div>
          ) : (
            <div className="grid gap-3">
              {scenarios.map(s => (
                <div key={s.id} className="p-4 border dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800/50">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold dark:text-white">{s.name}</h3>
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300">{s.mode}</span>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">{s.description}</p>
                  <div className="flex flex-wrap gap-4 text-xs text-gray-400">
                    <span>{s.maxTurns} max turns</span>
                    <span>{(s.timeLimitMs / 1000).toFixed(0)}s time limit</span>
                    <span>Criteria: {s.judgeCriteria.join(', ')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
