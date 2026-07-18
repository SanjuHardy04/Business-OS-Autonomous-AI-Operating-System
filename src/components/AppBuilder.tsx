import * as React from 'react';
import { api } from '../api/client';
import {
  LayoutDashboard, Plus, Trash2, RefreshCw, Download, Upload,
  Table2, Columns, FileText, BarChart3, Grid, Settings,
  Loader2, AlertTriangle, CheckCircle, XCircle,
} from 'lucide-react';

type ViewTab = 'apps' | 'tables' | 'fields' | 'forms' | 'charts' | 'dashboards' | 'manage';

interface NocoApp { id: string; name: string; description: string; createdAt: number; updatedAt: number; }
interface NocoTable { id: string; name: string; appId: string; description: string; createdAt: number; updatedAt: number; }
interface NocoField { id: string; name: string; type: string; tableId: string; required: boolean; unique: boolean; defaultValue: unknown; order: number; createdAt: number; }
interface NocoForm { id: string; name: string; appId: string; fields: string[]; description: string; createdAt: number; updatedAt: number; }
interface NocoChart { id: string; name: string; appId: string; type: string; config: unknown; description: string; createdAt: number; updatedAt: number; }
interface NocoDashboard { id: string; name: string; appId: string; description: string; widgets: unknown[]; createdAt: number; updatedAt: number; }

export function AppBuilder() {
  const [tab, setTab] = React.useState<ViewTab>('apps');
  const [apps, setApps] = React.useState<NocoApp[]>([]);
  const [tables, setTables] = React.useState<NocoTable[]>([]);
  const [fields, setFields] = React.useState<NocoField[]>([]);
  const [forms, setForms] = React.useState<NocoForm[]>([]);
  const [charts, setCharts] = React.useState<NocoChart[]>([]);
  const [dashboards, setDashboards] = React.useState<NocoDashboard[]>([]);
  const [selectedAppId, setSelectedAppId] = React.useState<string>('');
  const [selectedTableId, setSelectedTableId] = React.useState<string>('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionMsg, setActionMsg] = React.useState<string | null>(null);

  const showAction = (msg: string) => { setActionMsg(msg); setTimeout(() => setActionMsg(null), 3000); };

  const loadAll = React.useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [a, t, f, fm, c, d] = await Promise.all([
        api.aiBuilder.listApps(),
        api.aiBuilder.listTables(),
        selectedTableId ? api.aiBuilder.listFields(selectedTableId) : Promise.resolve([]),
        api.aiBuilder.listForms(),
        api.aiBuilder.listCharts(),
        api.aiBuilder.listDashboards(),
      ]);
      setApps(a); setTables(t); setFields(f as NocoField[]); setForms(fm); setCharts(c); setDashboards(d);
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, [selectedTableId]);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const loadFields = React.useCallback(async (tableId: string) => {
    if (!tableId) { setFields([]); return; }
    try { setSelectedTableId(tableId); const f = await api.aiBuilder.listFields(tableId); setFields(f as NocoField[]); }
    catch (e) { setError(String(e)); }
  }, []);

  const deleteWithConfirm = async (msg: string, action: () => Promise<unknown>) => {
    if (!window.confirm(msg)) return;
    try { await action(); showAction('Deleted successfully'); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const createApp = async () => {
    const name = prompt('App name:');
    if (!name) return;
    try { await api.aiBuilder.createApp({ name }); showAction(`App "${name}" created`); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const createTable = async () => {
    const name = prompt('Table name:');
    const appId = prompt('App ID:');
    if (!name || !appId) return;
    try { await api.aiBuilder.createTable({ name, appId }); showAction(`Table "${name}" created`); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const createField = async () => {
    const name = prompt('Field name:');
    const type = prompt('Type (text/number/boolean/date/json):') || 'text';
    const tableId = selectedTableId || prompt('Table ID:');
    if (!name || !tableId) return;
    try { await api.aiBuilder.createField({ name, type, tableId }); showAction(`Field "${name}" created`); loadFields(tableId); }
    catch (e) { setError(String(e)); }
  };

  const createForm = async () => {
    const name = prompt('Form name:');
    const appId = prompt('App ID:');
    if (!name || !appId) return;
    try { await api.aiBuilder.createForm({ name, appId }); showAction(`Form "${name}" created`); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const createChart = async () => {
    const name = prompt('Chart name:');
    const appId = prompt('App ID:');
    const type = prompt('Chart type (bar/line/pie/area):') || 'bar';
    if (!name || !appId) return;
    try { await api.aiBuilder.createChart({ name, appId, type, config: {} }); showAction(`Chart "${name}" created`); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const createDashboard = async () => {
    const name = prompt('Dashboard name:');
    const appId = prompt('App ID:');
    if (!name || !appId) return;
    try { await api.aiBuilder.createDashboard({ name, appId }); showAction(`Dashboard "${name}" created`); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const handleExport = async () => {
    try {
      const data = await api.aiBuilder.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `nocobase-export-${Date.now()}.json`; a.click();
      URL.revokeObjectURL(url);
      showAction('Data exported');
    } catch (e) { setError(String(e)); }
  };

  const handleImport = async () => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const res = await api.aiBuilder.importData(data);
        showAction(`Imported ${res.imported} items`);
        loadAll();
      } catch (e) { setError(String(e)); }
    };
    input.click();
  };

  const handleClear = async () => {
    if (!window.confirm('Clear ALL data? This cannot be undone.')) return;
    try { await api.aiBuilder.clear(); showAction('All data cleared'); loadAll(); }
    catch (e) { setError(String(e)); }
  };

  const tabs: { id: ViewTab; label: string; icon: React.ElementType }[] = [
    { id: 'apps', label: 'Apps', icon: LayoutDashboard },
    { id: 'tables', label: 'Tables', icon: Table2 },
    { id: 'fields', label: 'Fields', icon: Columns },
    { id: 'forms', label: 'Forms', icon: FileText },
    { id: 'charts', label: 'Charts', icon: BarChart3 },
    { id: 'dashboards', label: 'Dashboards', icon: Grid },
    { id: 'manage', label: 'Manage', icon: Settings },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <LayoutDashboard className="w-6 h-6 text-indigo-400" />
            App Builder
          </h1>
          <p className="text-sm text-gray-400 mt-1">No-code visual business app builder</p>
        </div>
        <button onClick={loadAll} className="p-2 rounded-lg hover:bg-gray-800 transition-colors" title="Refresh">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {actionMsg && (
        <div className="mb-4 px-4 py-2 bg-emerald-900/40 border border-emerald-700 rounded-lg text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4" /> {actionMsg}
        </div>
      )}

      {error && (
        <div className="mb-4 px-4 py-2 bg-red-900/40 border border-red-700 rounded-lg text-red-300 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
          <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-4 h-4" /></button>
        </div>
      )}

      <div className="flex gap-1 mb-6 border-b border-gray-700/50 pb-1 overflow-x-auto">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-sm font-medium transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-indigo-600/20 text-indigo-300 border-b-2 border-indigo-500' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        </div>
      )}

      {!loading && tab === 'apps' && (
        <Section
          title="Apps"
          onCreate={createApp}
          columns={['Name', 'Description', 'Created', 'Actions']}
          data={apps}
          renderRow={(a: NocoApp) => (
            <>
              <td className="px-4 py-3 font-medium text-gray-200">{a.name}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{a.description || '—'}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{new Date(a.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">
                <button onClick={() => deleteWithConfirm(`Delete app "${a.name}"?`, () => api.aiBuilder.deleteApp(a.id))} className="p-1.5 rounded hover:bg-red-900/30 text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
              </td>
            </>
          )}
        />
      )}

      {!loading && tab === 'tables' && (
        <Section
          title="Tables"
          onCreate={createTable}
          columns={['Name', 'App ID', 'Description', 'Created', 'Actions']}
          data={tables}
          renderRow={(t: NocoTable) => (
            <>
              <td className="px-4 py-3 font-medium text-gray-200">{t.name}</td>
              <td className="px-4 py-3 text-gray-400 text-sm font-mono">{t.appId.slice(0, 8)}...</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{t.description || '—'}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{new Date(t.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3 flex gap-1">
                <button onClick={() => loadFields(t.id)} className="p-1.5 rounded hover:bg-indigo-900/30 text-indigo-400 transition-colors" title="View fields"><Columns className="w-4 h-4" /></button>
                <button onClick={() => deleteWithConfirm(`Delete table "${t.name}"?`, () => api.aiBuilder.deleteTable(t.id))} className="p-1.5 rounded hover:bg-red-900/30 text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
              </td>
            </>
          )}
        />
      )}

      {!loading && tab === 'fields' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Fields</h2>
            <div className="flex items-center gap-2">
              <select
                value={selectedTableId}
                onChange={e => loadFields(e.target.value)}
                className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200"
              >
                <option value="">Select a table...</option>
                {tables.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <button onClick={createField} className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors"><Plus className="w-4 h-4" /> Create Field</button>
            </div>
          </div>
          {fields.length === 0 ? (
            <p className="text-gray-500 text-sm py-8 text-center">Select a table and create fields to get started.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-gray-700/50">
              <table className="w-full text-sm">
                <thead><tr className="bg-gray-800/50 text-gray-400 text-xs uppercase tracking-wider">
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Type</th>
                  <th className="px-4 py-3 text-left">Required</th>
                  <th className="px-4 py-3 text-left">Unique</th>
                  <th className="px-4 py-3 text-left">Default</th>
                  <th className="px-4 py-3 text-left">Order</th>
                  <th className="px-4 py-3 text-left">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-700/50">
                  {fields.map(f => (
                    <tr key={f.id} className="hover:bg-gray-800/30 transition-colors">
                      <td className="px-4 py-3 font-medium text-gray-200">{f.name}</td>
                      <td className="px-4 py-3"><span className="px-2 py-0.5 bg-indigo-900/40 text-indigo-300 rounded text-xs font-mono">{f.type}</span></td>
                      <td className="px-4 py-3">{f.required ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-gray-600" />}</td>
                      <td className="px-4 py-3">{f.unique ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-gray-600" />}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono">{f.defaultValue !== null && f.defaultValue !== undefined ? String(f.defaultValue) : '—'}</td>
                      <td className="px-4 py-3 text-gray-400">{f.order}</td>
                      <td className="px-4 py-3">
                        <button onClick={() => deleteWithConfirm(`Delete field "${f.name}"?`, () => api.aiBuilder.deleteField(f.id))} className="p-1.5 rounded hover:bg-red-900/30 text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'forms' && (
        <Section
          title="Forms"
          onCreate={createForm}
          columns={['Name', 'App ID', 'Fields', 'Description', 'Created', 'Actions']}
          data={forms}
          renderRow={(f: NocoForm) => (
            <>
              <td className="px-4 py-3 font-medium text-gray-200">{f.name}</td>
              <td className="px-4 py-3 text-gray-400 text-sm font-mono">{f.appId.slice(0, 8)}...</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{(f.fields || []).length}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{f.description || '—'}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{new Date(f.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">
                <button onClick={() => deleteWithConfirm(`Delete form "${f.name}"?`, () => api.aiBuilder.deleteForm(f.id))} className="p-1.5 rounded hover:bg-red-900/30 text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
              </td>
            </>
          )}
        />
      )}

      {!loading && tab === 'charts' && (
        <Section
          title="Charts"
          onCreate={createChart}
          columns={['Name', 'Type', 'App ID', 'Description', 'Created', 'Actions']}
          data={charts}
          renderRow={(c: NocoChart) => (
            <>
              <td className="px-4 py-3 font-medium text-gray-200">{c.name}</td>
              <td className="px-4 py-3"><span className="px-2 py-0.5 bg-amber-900/40 text-amber-300 rounded text-xs font-mono">{c.type}</span></td>
              <td className="px-4 py-3 text-gray-400 text-sm font-mono">{c.appId.slice(0, 8)}...</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{c.description || '—'}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{new Date(c.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">
                <button onClick={() => deleteWithConfirm(`Delete chart "${c.name}"?`, () => api.aiBuilder.deleteChart(c.id))} className="p-1.5 rounded hover:bg-red-900/30 text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
              </td>
            </>
          )}
        />
      )}

      {!loading && tab === 'dashboards' && (
        <Section
          title="Dashboards"
          onCreate={createDashboard}
          columns={['Name', 'App ID', 'Widgets', 'Description', 'Created', 'Actions']}
          data={dashboards}
          renderRow={(d: NocoDashboard) => (
            <>
              <td className="px-4 py-3 font-medium text-gray-200">{d.name}</td>
              <td className="px-4 py-3 text-gray-400 text-sm font-mono">{d.appId.slice(0, 8)}...</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{(d.widgets || []).length}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{d.description || '—'}</td>
              <td className="px-4 py-3 text-gray-400 text-sm">{new Date(d.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">
                <button onClick={() => deleteWithConfirm(`Delete dashboard "${d.name}"?`, () => api.aiBuilder.deleteDashboard(d.id))} className="p-1.5 rounded hover:bg-red-900/30 text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
              </td>
            </>
          )}
        />
      )}

      {!loading && tab === 'manage' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold mb-4">Management</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button onClick={handleExport} className="p-6 bg-gray-800/50 border border-gray-700/50 rounded-xl hover:bg-gray-800 transition-colors text-left group">
              <Download className="w-8 h-8 text-indigo-400 mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="font-medium mb-1">Export Data</h3>
              <p className="text-sm text-gray-400">Download all entities as JSON</p>
            </button>
            <button onClick={handleImport} className="p-6 bg-gray-800/50 border border-gray-700/50 rounded-xl hover:bg-gray-800 transition-colors text-left group">
              <Upload className="w-8 h-8 text-emerald-400 mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="font-medium mb-1">Import Data</h3>
              <p className="text-sm text-gray-400">Upload a JSON export file</p>
            </button>
            <button onClick={handleClear} className="p-6 bg-gray-800/50 border border-gray-700/50 rounded-xl hover:bg-red-900/20 transition-colors text-left group">
              <Trash2 className="w-8 h-8 text-red-400 mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="font-medium mb-1">Clear All</h3>
              <p className="text-sm text-gray-400">Remove all apps, tables, and data</p>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Section<T>({ title, onCreate, columns, data, renderRow }: {
  title: string; onCreate: () => void; columns: string[]; data: T[]; renderRow: (item: T) => React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">{title} ({data.length})</h2>
        <button onClick={onCreate} className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors">
          <Plus className="w-4 h-4" /> Create {title.slice(0, -1)}
        </button>
      </div>
      {data.length === 0 ? (
        <p className="text-gray-500 text-sm py-8 text-center">No {title.toLowerCase()} yet. Create one to get started.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-700/50">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-800/50 text-gray-400 text-xs uppercase tracking-wider">
              {columns.map(col => <th key={col} className="px-4 py-3 text-left">{col}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-gray-700/50">
              {data.map((item, i) => (
                <tr key={i} className="hover:bg-gray-800/30 transition-colors">{renderRow(item)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
