import { describe, it, expect, beforeEach } from 'bun:test';
import { NocoBuilder } from '../nocobase-builder';

function createEngine() {
  return new NocoBuilder();
}

describe('NocoBuilder', () => {
  let nb: NocoBuilder;

  beforeEach(() => {
    nb = createEngine();
  });

  // ─── App CRUD ──────────────────────────────────────────────────────

  describe('createApp', () => {
    it('creates an app with name', () => {
      const app = nb.createApp({ name: 'CRM' });
      expect(app.name).toBe('CRM');
      expect(app.label).toBe('CRM');
      expect(app.id).toBeTruthy();
      expect(app.createdAt).toBeTruthy();
      expect(app.updatedAt).toBeTruthy();
      expect(app.icon).toBe('layout-dashboard');
      expect(app.color).toBe('#6366f1');
    });

    it('creates an app with optional fields', () => {
      const app = nb.createApp({ name: 'Sales', label: 'Sales Dashboard', description: 'Track deals', icon: 'dollar-sign', color: '#10b981' });
      expect(app.label).toBe('Sales Dashboard');
      expect(app.description).toBe('Track deals');
      expect(app.icon).toBe('dollar-sign');
      expect(app.color).toBe('#10b981');
    });

    it('rejects duplicate app name', () => {
      nb.createApp({ name: 'CRM' });
      expect(() => nb.createApp({ name: 'CRM' })).toThrow('already exists');
    });

    it('rejects empty name', () => {
      expect(() => nb.createApp({ name: '' })).toThrow();
    });

    it('rejects when max apps reached', () => {
      const small = new NocoBuilder({ maxApps: 1 });
      small.createApp({ name: 'A' });
      expect(() => small.createApp({ name: 'B' })).toThrow('Max apps');
    });
  });

  describe('getApp', () => {
    it('returns null for non-existent app', () => {
      expect(nb.getApp('nonexistent')).toBeNull();
    });

    it('returns a created app', () => {
      const created = nb.createApp({ name: 'CRM' });
      const retrieved = nb.getApp(created.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.name).toBe('CRM');
    });
  });

  describe('listApps', () => {
    it('lists all apps', () => {
      nb.createApp({ name: 'CRM' });
      nb.createApp({ name: 'Sales' });
      expect(nb.listApps().length).toBe(2);
    });

    it('returns empty for no apps', () => {
      expect(nb.listApps()).toEqual([]);
    });
  });

  describe('updateApp', () => {
    it('updates app fields', () => {
      const app = nb.createApp({ name: 'CRM' });
      const updated = nb.updateApp(app.id, { label: 'Customer Mgmt', description: 'Manage customers' });
      expect(updated.label).toBe('Customer Mgmt');
      expect(updated.description).toBe('Manage customers');
    });

    it('rejects duplicate name on update', () => {
      nb.createApp({ name: 'Sales' });
      const crm = nb.createApp({ name: 'CRM' });
      expect(() => nb.updateApp(crm.id, { name: 'Sales' })).toThrow('already exists');
    });

    it('throws for non-existent app', () => {
      expect(() => nb.updateApp('nonexistent', { name: 'X' })).toThrow('not found');
    });
  });

  describe('deleteApp', () => {
    it('deletes an app and cascades to tables', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      const ok = nb.deleteApp(app.id);
      expect(ok).toBe(true);
      expect(nb.getApp(app.id)).toBeNull();
      expect(nb.listTables(app.id)).toHaveLength(0);
      expect(nb.listFields(table.id)).toHaveLength(0);
    });

    it('returns false for non-existent app', () => {
      expect(nb.deleteApp('nonexistent')).toBe(false);
    });
  });

  // ─── Table CRUD ────────────────────────────────────────────────────

  describe('createTable', () => {
    it('creates a table in an app', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      expect(table.appId).toBe(app.id);
      expect(table.name).toBe('contacts');
      expect(table.label).toBe('contacts');
      expect(table.id).toBeTruthy();
    });

    it('rejects duplicate table name in same app', () => {
      const app = nb.createApp({ name: 'CRM' });
      nb.createTable({ appId: app.id, name: 'contacts' });
      expect(() => nb.createTable({ appId: app.id, name: 'contacts' })).toThrow('already exists');
    });

    it('allows same table name in different apps', () => {
      const a1 = nb.createApp({ name: 'A' });
      const a2 = nb.createApp({ name: 'B' });
      nb.createTable({ appId: a1.id, name: 'products' });
      expect(() => nb.createTable({ appId: a2.id, name: 'products' })).not.toThrow();
    });

    it('rejects for non-existent app', () => {
      expect(() => nb.createTable({ appId: 'nonexistent', name: 't' })).toThrow('not found');
    });

    it('rejects when max tables per app reached', () => {
      const small = new NocoBuilder({ maxTablesPerApp: 1 });
      const app = small.createApp({ name: 'A' });
      small.createTable({ appId: app.id, name: 't1' });
      expect(() => small.createTable({ appId: app.id, name: 't2' })).toThrow('Max tables per app');
    });
  });

  describe('getTable', () => {
    it('returns null for non-existent table', () => {
      expect(nb.getTable('nonexistent')).toBeNull();
    });

    it('returns a created table', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'leads' });
      expect(nb.getTable(table.id)!.name).toBe('leads');
    });
  });

  describe('listTables', () => {
    it('lists tables filtered by app', () => {
      const app = nb.createApp({ name: 'CRM' });
      nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createTable({ appId: app.id, name: 'deals' });
      expect(nb.listTables(app.id).length).toBe(2);
    });

    it('lists all tables when no appId', () => {
      const a1 = nb.createApp({ name: 'A' });
      const a2 = nb.createApp({ name: 'B' });
      nb.createTable({ appId: a1.id, name: 't1' });
      nb.createTable({ appId: a2.id, name: 't2' });
      expect(nb.listTables().length).toBe(2);
    });
  });

  describe('updateTable', () => {
    it('updates table fields', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const updated = nb.updateTable(table.id, { label: 'Contacts List' });
      expect(updated.label).toBe('Contacts List');
    });

    it('throws for non-existent table', () => {
      expect(() => nb.updateTable('nonexistent', { name: 'x' })).toThrow('not found');
    });
  });

  describe('deleteTable', () => {
    it('deletes a table and cascades fields', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'Contact Form' });
      const ok = nb.deleteTable(table.id);
      expect(ok).toBe(true);
      expect(nb.getTable(table.id)).toBeNull();
      expect(nb.listFields(table.id)).toHaveLength(0);
      expect(nb.listForms(app.id)).toHaveLength(0);
    });

    it('returns false for non-existent table', () => {
      expect(nb.deleteTable('nonexistent')).toBe(false);
    });
  });

  // ─── Field CRUD ────────────────────────────────────────────────────

  describe('createField', () => {
    it('creates a field in a table', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const field = nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      expect(field.tableId).toBe(table.id);
      expect(field.name).toBe('email');
      expect(field.type).toBe('email');
      expect(field.required).toBe(false);
    });

    it('creates field with options for select type', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const field = nb.createField({ tableId: table.id, name: 'status', type: 'select', options: ['active', 'inactive'] });
      expect(field.type).toBe('select');
      expect(field.options).toEqual(['active', 'inactive']);
    });

    it('rejects duplicate field name in same table', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      expect(() => nb.createField({ tableId: table.id, name: 'email', type: 'text' })).toThrow('already exists');
    });

    it('allows same field name in different tables', () => {
      const app = nb.createApp({ name: 'CRM' });
      const t1 = nb.createTable({ appId: app.id, name: 'contacts' });
      const t2 = nb.createTable({ appId: app.id, name: 'companies' });
      nb.createField({ tableId: t1.id, name: 'name', type: 'text' });
      expect(() => nb.createField({ tableId: t2.id, name: 'name', type: 'text' })).not.toThrow();
    });

    it('rejects for non-existent table', () => {
      expect(() => nb.createField({ tableId: 'nonexistent', name: 'f', type: 'text' })).toThrow('not found');
    });

    it('rejects when max fields per table reached', () => {
      const small = new NocoBuilder({ maxFieldsPerTable: 1 });
      const app = small.createApp({ name: 'A' });
      const table = small.createTable({ appId: app.id, name: 't' });
      small.createField({ tableId: table.id, name: 'f1', type: 'text' });
      expect(() => small.createField({ tableId: table.id, name: 'f2', type: 'text' })).toThrow('Max fields per table');
    });

    it('creates fields of all types', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'all_types' });
      const types = ['text', 'number', 'boolean', 'date', 'email', 'url', 'select', 'multiSelect', 'json', 'file'] as const;
      for (const type of types) {
        const field = nb.createField({ tableId: table.id, name: `col_${type}`, type });
        expect(field.type).toBe(type);
      }
      expect(nb.listFields(table.id).length).toBe(types.length);
    });
  });

  describe('getField', () => {
    it('returns null for non-existent field', () => {
      expect(nb.getField('nonexistent')).toBeNull();
    });

    it('returns a created field', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const field = nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      expect(nb.getField(field.id)!.name).toBe('email');
    });
  });

  describe('listFields', () => {
    it('lists fields in order', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'z_last', type: 'text', order: 1 });
      nb.createField({ tableId: table.id, name: 'a_first', type: 'text', order: 0 });
      const fields = nb.listFields(table.id);
      expect(fields[0].name).toBe('a_first');
      expect(fields[1].name).toBe('z_last');
    });
  });

  describe('updateField', () => {
    it('updates field properties', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const field = nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      const updated = nb.updateField(field.id, { required: true, label: 'Email Address' });
      expect(updated.required).toBe(true);
      expect(updated.label).toBe('Email Address');
    });

    it('rejects duplicate name in same table', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      const name = nb.createField({ tableId: table.id, name: 'name', type: 'text' });
      expect(() => nb.updateField(name.id, { name: 'email' })).toThrow('already exists');
    });
  });

  describe('deleteField', () => {
    it('deletes a field', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const field = nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      const ok = nb.deleteField(field.id);
      expect(ok).toBe(true);
      expect(nb.getField(field.id)).toBeNull();
    });

    it('removes deleted field from form field lists', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const f1 = nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      const f2 = nb.createField({ tableId: table.id, name: 'name', type: 'text' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'Contact Form', fields: [f1.id, f2.id] });
      nb.deleteField(f1.id);
      const form = nb.listForms(app.id)[0];
      expect(form.fields).toEqual([f2.id]);
    });

    it('returns false for non-existent field', () => {
      expect(nb.deleteField('nonexistent')).toBe(false);
    });
  });

  // ─── Form CRUD ────────────────────────────────────────────────────

  describe('createForm', () => {
    it('creates a form for a table', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const form = nb.createForm({ appId: app.id, tableId: table.id, name: 'New Contact' });
      expect(form.appId).toBe(app.id);
      expect(form.tableId).toBe(table.id);
      expect(form.type).toBe('create');
      expect(form.layout).toBe('vertical');
      expect(form.submitLabel).toBe('Submit');
    });

    it('rejects duplicate form name in same app', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'Contact Form' });
      expect(() => nb.createForm({ appId: app.id, tableId: table.id, name: 'Contact Form' })).toThrow('already exists');
    });

    it('rejects for non-existent app or table', () => {
      expect(() => nb.createForm({ appId: 'nope', tableId: 'nope', name: 'F' })).toThrow('not found');
    });

    it('rejects when max forms per app reached', () => {
      const small = new NocoBuilder({ maxFormsPerApp: 1 });
      const app = small.createApp({ name: 'A' });
      const table = small.createTable({ appId: app.id, name: 't' });
      small.createForm({ appId: app.id, tableId: table.id, name: 'F1' });
      expect(() => small.createForm({ appId: app.id, tableId: table.id, name: 'F2' })).toThrow('Max forms per app');
    });
  });

  describe('getForm', () => {
    it('returns null for non-existent form', () => {
      expect(nb.getForm('nonexistent')).toBeNull();
    });
  });

  describe('listForms', () => {
    it('lists forms filtered by app', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'F1' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'F2' });
      expect(nb.listForms(app.id).length).toBe(2);
    });
  });

  describe('updateForm', () => {
    it('updates form properties', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const form = nb.createForm({ appId: app.id, tableId: table.id, name: 'Form' });
      const updated = nb.updateForm(form.id, { label: 'Edit Contact', type: 'edit' });
      expect(updated.label).toBe('Edit Contact');
      expect(updated.type).toBe('edit');
    });

    it('throws for non-existent form', () => {
      expect(() => nb.updateForm('nonexistent', { name: 'x' })).toThrow('not found');
    });
  });

  describe('deleteForm', () => {
    it('deletes a form and removes from dashboards', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const form = nb.createForm({ appId: app.id, tableId: table.id, name: 'F' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Dash' });
      nb.addWidget({ dashboardId: dash.id, type: 'form', refId: form.id, title: 'F Widget' });
      nb.deleteForm(form.id);
      expect(nb.getForm(form.id)).toBeNull();
      const updatedDash = nb.getDashboard(dash.id)!;
      expect(updatedDash.widgets).toHaveLength(0);
    });

    it('returns false for non-existent form', () => {
      expect(nb.deleteForm('nonexistent')).toBe(false);
    });
  });

  // ─── Chart CRUD ────────────────────────────────────────────────────

  describe('createChart', () => {
    it('creates a chart for a table', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'deals' });
      const chart = nb.createChart({ appId: app.id, tableId: table.id, name: 'Deals by Stage', chartType: 'bar', xField: 'stage', yField: 'amount', aggregation: 'sum' });
      expect(chart.appId).toBe(app.id);
      expect(chart.tableId).toBe(table.id);
      expect(chart.chartType).toBe('bar');
      expect(chart.aggregation).toBe('sum');
    });

    it('creates charts of all types', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'data' });
      const types = ['bar', 'line', 'pie', 'area', 'metric', 'table'] as const;
      for (const chartType of types) {
        const chart = nb.createChart({ appId: app.id, tableId: table.id, name: `c_${chartType}`, chartType });
        expect(chart.chartType).toBe(chartType);
      }
      expect(nb.listCharts(app.id).length).toBe(types.length);
    });

    it('rejects for non-existent app or table', () => {
      expect(() => nb.createChart({ appId: 'nope', tableId: 'nope', name: 'C', chartType: 'bar' })).toThrow('not found');
    });

    it('rejects when max charts per app reached', () => {
      const small = new NocoBuilder({ maxChartsPerApp: 1 });
      const app = small.createApp({ name: 'A' });
      const table = small.createTable({ appId: app.id, name: 't' });
      small.createChart({ appId: app.id, tableId: table.id, name: 'C1', chartType: 'bar' });
      expect(() => small.createChart({ appId: app.id, tableId: table.id, name: 'C2', chartType: 'line' })).toThrow('Max charts per app');
    });
  });

  describe('chart lifecycle', () => {
    it('getChart returns null for non-existent', () => {
      expect(nb.getChart('nonexistent')).toBeNull();
    });

    it('updateChart updates chart fields', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'deals' });
      const chart = nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      const updated = nb.updateChart(chart.id, { chartType: 'pie' });
      expect(updated.chartType).toBe('pie');
    });

    it('listCharts filters by app', () => {
      const a1 = nb.createApp({ name: 'A' });
      const a2 = nb.createApp({ name: 'B' });
      const t1 = nb.createTable({ appId: a1.id, name: 't1' });
      const t2 = nb.createTable({ appId: a2.id, name: 't2' });
      nb.createChart({ appId: a1.id, tableId: t1.id, name: 'C1', chartType: 'bar' });
      nb.createChart({ appId: a2.id, tableId: t2.id, name: 'C2', chartType: 'line' });
      expect(nb.listCharts(a1.id)).toHaveLength(1);
      expect(nb.listCharts()).toHaveLength(2);
    });

    it('deleteChart removes from dashboards', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'deals' });
      const chart = nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Dash' });
      nb.addWidget({ dashboardId: dash.id, type: 'chart', refId: chart.id });
      nb.deleteChart(chart.id);
      expect(nb.getChart(chart.id)).toBeNull();
      expect(nb.getDashboard(dash.id)!.widgets).toHaveLength(0);
    });

    it('deleteChart returns false for non-existent', () => {
      expect(nb.deleteChart('nonexistent')).toBe(false);
    });
  });

  // ─── Dashboard CRUD ────────────────────────────────────────────────

  describe('createDashboard', () => {
    it('creates a dashboard in an app', () => {
      const app = nb.createApp({ name: 'CRM' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Main Dashboard' });
      expect(dash.appId).toBe(app.id);
      expect(dash.name).toBe('Main Dashboard');
      expect(dash.widgets).toEqual([]);
    });

    it('rejects duplicate name in same app', () => {
      const app = nb.createApp({ name: 'CRM' });
      nb.createDashboard({ appId: app.id, name: 'Main' });
      expect(() => nb.createDashboard({ appId: app.id, name: 'Main' })).toThrow('already exists');
    });

    it('rejects when max dashboards per app reached', () => {
      const small = new NocoBuilder({ maxDashboardsPerApp: 1 });
      const app = small.createApp({ name: 'A' });
      small.createDashboard({ appId: app.id, name: 'D1' });
      expect(() => small.createDashboard({ appId: app.id, name: 'D2' })).toThrow('Max dashboards per app');
    });
  });

  describe('widget management', () => {
    it('adds a widget to a dashboard', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Dash' });
      const updated = nb.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id, title: 'Contacts Table', x: 0, y: 0, w: 6, h: 4 });
      expect(updated.widgets).toHaveLength(1);
      expect(updated.widgets[0].type).toBe('table');
      expect(updated.widgets[0].refId).toBe(table.id);
      expect(updated.widgets[0].w).toBe(6);
    });

    it('removes a widget from a dashboard', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Dash' });
      const withWidget = nb.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id });
      const result = nb.removeWidget(dash.id, withWidget.widgets[0].id);
      expect(result.widgets).toHaveLength(0);
    });

    it('updates a widget position', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Dash' });
      const withWidget = nb.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id });
      const updated = nb.updateWidget(dash.id, withWidget.widgets[0].id, { x: 4, y: 2, w: 8, h: 6 });
      expect(updated.widgets[0].x).toBe(4);
      expect(updated.widgets[0].w).toBe(8);
    });

    it('rejects when max widgets per dashboard reached', () => {
      const small = new NocoBuilder({ maxWidgetsPerDashboard: 1 });
      const app = small.createApp({ name: 'A' });
      const table = small.createTable({ appId: app.id, name: 't' });
      const dash = small.createDashboard({ appId: app.id, name: 'D' });
      small.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id });
      expect(() => small.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id })).toThrow('Max widgets per dashboard');
    });

    it('throws for non-existent dashboard in widget ops', () => {
      expect(() => nb.addWidget({ dashboardId: 'nope', type: 'table', refId: 'r' })).toThrow('not found');
      expect(() => nb.removeWidget('nope', 'w')).toThrow('not found');
      expect(() => nb.updateWidget('nope', 'w', {})).toThrow('not found');
    });

    it('throws for non-existent widget in remove/update', () => {
      const app = nb.createApp({ name: 'CRM' });
      const dash = nb.createDashboard({ appId: app.id, name: 'D' });
      expect(() => nb.removeWidget(dash.id, 'nope')).toThrow('not found');
      expect(() => nb.updateWidget(dash.id, 'nope', { x: 1 })).toThrow('not found');
    });
  });

  describe('dashboard lifecycle', () => {
    it('getDashboard returns null for non-existent', () => {
      expect(nb.getDashboard('nonexistent')).toBeNull();
    });

    it('listDashboards filters by app', () => {
      const a1 = nb.createApp({ name: 'A' });
      const a2 = nb.createApp({ name: 'B' });
      nb.createDashboard({ appId: a1.id, name: 'D1' });
      nb.createDashboard({ appId: a2.id, name: 'D2' });
      expect(nb.listDashboards(a1.id)).toHaveLength(1);
      expect(nb.listDashboards()).toHaveLength(2);
    });

    it('updateDashboard updates name', () => {
      const app = nb.createApp({ name: 'CRM' });
      const dash = nb.createDashboard({ appId: app.id, name: 'Old' });
      const updated = nb.updateDashboard(dash.id, { name: 'New' });
      expect(updated.name).toBe('New');
    });

    it('deleteDashboard removes it', () => {
      const app = nb.createApp({ name: 'CRM' });
      const dash = nb.createDashboard({ appId: app.id, name: 'D' });
      expect(nb.deleteDashboard(dash.id)).toBe(true);
      expect(nb.getDashboard(dash.id)).toBeNull();
    });

    it('deleteDashboard returns false for non-existent', () => {
      expect(nb.deleteDashboard('nonexistent')).toBe(false);
    });
  });

  // ─── Config ────────────────────────────────────────────────────────

  describe('config', () => {
    it('returns default config', () => {
      const config = nb.getConfig();
      expect(config.maxApps).toBe(50);
      expect(config.maxTablesPerApp).toBe(50);
      expect(config.maxFieldsPerTable).toBe(100);
    });

    it('updates config partially', () => {
      nb.updateConfig({ maxApps: 10, maxTablesPerApp: 5 });
      expect(nb.getConfig().maxApps).toBe(10);
      expect(nb.getConfig().maxTablesPerApp).toBe(5);
      expect(nb.getConfig().maxFieldsPerTable).toBe(100);
    });
  });

  // ─── Stats & Health ────────────────────────────────────────────────

  describe('getStats', () => {
    it('returns zero stats for empty engine', () => {
      const stats = nb.getStats();
      expect(stats.apps).toBe(0);
      expect(stats.tables).toBe(0);
      expect(stats.fields).toBe(0);
      expect(stats.forms).toBe(0);
      expect(stats.charts).toBe(0);
      expect(stats.dashboards).toBe(0);
      expect(stats.widgets).toBe(0);
    });

    it('reflects created data', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'F' });
      nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      nb.createDashboard({ appId: app.id, name: 'D' });
      const stats = nb.getStats();
      expect(stats.apps).toBe(1);
      expect(stats.tables).toBe(1);
      expect(stats.fields).toBe(1);
      expect(stats.forms).toBe(1);
      expect(stats.charts).toBe(1);
      expect(stats.dashboards).toBe(1);
    });

    it('shows counts by app', () => {
      const app = nb.createApp({ name: 'A' });
      nb.createTable({ appId: app.id, name: 't1' });
      nb.createTable({ appId: app.id, name: 't2' });
      const stats = nb.getStats();
      expect(stats.tablesByApp[app.id]).toBe(2);
    });
  });

  describe('getHealth', () => {
    it('returns healthy for empty engine', () => {
      const health = nb.getHealth();
      expect(health.status).toBe('healthy');
    });

    it('returns degraded at 70% app utilization', () => {
      const small = new NocoBuilder({ maxApps: 4 });
      small.createApp({ name: 'A' });
      small.createApp({ name: 'B' });
      small.createApp({ name: 'C' });
      const health = small.getHealth();
      expect(health.status).toBe('degraded');
    });

    it('returns critical at 90% app utilization', () => {
      const small = new NocoBuilder({ maxApps: 1 });
      small.createApp({ name: 'A' });
      const health = small.getHealth();
      expect(health.status).toBe('critical');
    });
  });

  // ─── Management ────────────────────────────────────────────────────

  describe('clear', () => {
    it('clears all data', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      nb.clear();
      expect(nb.listApps()).toHaveLength(0);
      expect(nb.listTables()).toHaveLength(0);
      expect(nb.getStats().apps).toBe(0);
    });
  });

  // ─── Export / Import ───────────────────────────────────────────────

  describe('export/import', () => {
    it('exports and imports all data', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'F' });
      nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      const dash = nb.createDashboard({ appId: app.id, name: 'D' });
      nb.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id });

      const exported = nb.exportData();
      const fresh = createEngine();
      const count = fresh.importData(exported);

      expect(count).toBeGreaterThan(0);
      expect(fresh.listApps().length).toBe(1);
      expect(fresh.listTables(app.id).length).toBe(1);
      expect(fresh.listCharts(app.id).length).toBe(1);
      expect(fresh.listDashboards(app.id).length).toBe(1);
    });

    it('skips duplicate imports', () => {
      nb.createApp({ name: 'CRM' });
      const exported = nb.exportData();
      nb.importData(exported);
      const count = nb.importData(exported);
      expect(count).toBe(0);
    });
  });

  // ─── Edge Cases ────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('allows same table name in different apps', () => {
      const a1 = nb.createApp({ name: 'A' });
      const a2 = nb.createApp({ name: 'B' });
      nb.createTable({ appId: a1.id, name: 'products' });
      nb.createTable({ appId: a2.id, name: 'products' });
      expect(nb.listTables().length).toBe(2);
    });

    it('allows multiple widgets on a dashboard', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      const chart = nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      const dash = nb.createDashboard({ appId: app.id, name: 'D' });
      nb.addWidget({ dashboardId: dash.id, type: 'table', refId: table.id });
      nb.addWidget({ dashboardId: dash.id, type: 'chart', refId: chart.id });
      expect(nb.getDashboard(dash.id)!.widgets).toHaveLength(2);
    });

    it('deleteTable cascades to associated charts and forms', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'F' });
      nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      nb.deleteTable(table.id);
      expect(nb.listForms(app.id)).toHaveLength(0);
      expect(nb.listCharts(app.id)).toHaveLength(0);
    });

    it('handles special characters in names', () => {
      const app = nb.createApp({ name: 'Test App' });
      const table = nb.createTable({ appId: app.id, name: 'user_data' });
      const field = nb.createField({ tableId: table.id, name: 'full_name', type: 'text', label: 'Full Name (日本語)' });
      expect(field.label).toBe('Full Name (日本語)');
    });

    it('getId returns a unique ID', () => {
      expect(nb.getId()).toBeTruthy();
      const nb2 = createEngine();
      expect(nb.getId()).not.toBe(nb2.getId());
    });

    it('updateConfig merges partially', () => {
      const config = nb.updateConfig({ maxApps: 10 });
      expect(config.maxApps).toBe(10);
      expect(config.maxTablesPerApp).toBe(50);
    });

    it('deleteApp cascades to all entities', () => {
      const app = nb.createApp({ name: 'CRM' });
      const table = nb.createTable({ appId: app.id, name: 'contacts' });
      nb.createField({ tableId: table.id, name: 'email', type: 'email' });
      nb.createForm({ appId: app.id, tableId: table.id, name: 'F' });
      nb.createChart({ appId: app.id, tableId: table.id, name: 'C', chartType: 'bar' });
      nb.createDashboard({ appId: app.id, name: 'D' });
      nb.deleteApp(app.id);
      const stats = nb.getStats();
      expect(stats.apps).toBe(0);
      expect(stats.tables).toBe(0);
      expect(stats.fields).toBe(0);
      expect(stats.forms).toBe(0);
      expect(stats.charts).toBe(0);
      expect(stats.dashboards).toBe(0);
    });

    it('app name uniqueness is case-sensitive', () => {
      nb.createApp({ name: 'CRM' });
      expect(() => nb.createApp({ name: 'crm' })).not.toThrow();
    });
  });
});
