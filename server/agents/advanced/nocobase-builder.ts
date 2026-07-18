import { randomUUID } from 'crypto';
import { z } from 'zod';

// ─── Types (Zod) ──────────────────────────────────────────────────

export const FieldTypeEnum = z.enum([
  'text', 'number', 'boolean', 'date', 'email', 'url',
  'select', 'multiSelect', 'json', 'file',
]);
export type FieldType = z.infer<typeof FieldTypeEnum>;

export const NocoFieldSchema = z.object({
  id: z.string().min(1),
  tableId: z.string().min(1),
  name: z.string().min(1),
  type: FieldTypeEnum,
  label: z.string().default(''),
  required: z.boolean().default(false),
  unique: z.boolean().default(false),
  defaultValue: z.any().optional(),
  options: z.array(z.string()).optional(),
  order: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
});
export type NocoField = z.infer<typeof NocoFieldSchema>;

export const NocoTableSchema = z.object({
  id: z.string().min(1),
  appId: z.string().min(1),
  name: z.string().min(1),
  label: z.string().default(''),
  description: z.string().default(''),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NocoTable = z.infer<typeof NocoTableSchema>;

export const NocoFormSchema = z.object({
  id: z.string().min(1),
  appId: z.string().min(1),
  tableId: z.string().min(1),
  name: z.string().min(1),
  label: z.string().default(''),
  type: z.enum(['create', 'edit', 'view']).default('create'),
  fields: z.array(z.string()).default([]),
  layout: z.enum(['vertical', 'horizontal', 'inline']).default('vertical'),
  submitLabel: z.string().default('Submit'),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NocoForm = z.infer<typeof NocoFormSchema>;

export const NocoChartTypeEnum = z.enum(['bar', 'line', 'pie', 'area', 'metric', 'table']);
export type NocoChartType = z.infer<typeof NocoChartTypeEnum>;

export const NocoChartSchema = z.object({
  id: z.string().min(1),
  appId: z.string().min(1),
  tableId: z.string().min(1),
  name: z.string().min(1),
  label: z.string().default(''),
  chartType: NocoChartTypeEnum,
  xField: z.string().default(''),
  yField: z.string().default(''),
  groupField: z.string().optional(),
  aggregation: z.enum(['count', 'sum', 'avg', 'min', 'max', 'none']).default('count'),
  filter: z.string().default(''),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NocoChart = z.infer<typeof NocoChartSchema>;

export const NocoDashboardWidgetSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['chart', 'form', 'table', 'metric', 'text']),
  refId: z.string().min(1),
  title: z.string().default(''),
  x: z.number().int().nonnegative().default(0),
  y: z.number().int().nonnegative().default(0),
  w: z.number().int().positive().default(4),
  h: z.number().int().positive().default(3),
});
export type NocoDashboardWidget = z.infer<typeof NocoDashboardWidgetSchema>;

export const NocoDashboardSchema = z.object({
  id: z.string().min(1),
  appId: z.string().min(1),
  name: z.string().min(1),
  label: z.string().default(''),
  widgets: z.array(NocoDashboardWidgetSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NocoDashboard = z.infer<typeof NocoDashboardSchema>;

export const NocoAppSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  label: z.string().default(''),
  description: z.string().default(''),
  icon: z.string().default('layout-dashboard'),
  color: z.string().default('#6366f1'),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NocoApp = z.infer<typeof NocoAppSchema>;

export const NocoBuilderConfigSchema = z.object({
  maxApps: z.number().int().positive().default(50),
  maxTablesPerApp: z.number().int().positive().default(50),
  maxFieldsPerTable: z.number().int().positive().default(100),
  maxFormsPerApp: z.number().int().positive().default(50),
  maxChartsPerApp: z.number().int().positive().default(50),
  maxDashboardsPerApp: z.number().int().positive().default(20),
  maxWidgetsPerDashboard: z.number().int().positive().default(20),
});
export type NocoBuilderConfig = z.infer<typeof NocoBuilderConfigSchema>;

const _CreateAppInputSchema = z.object({
  name: z.string().min(1).max(100),
  label: z.string().optional(),
  description: z.string().optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
});
export const CreateAppInputSchema = _CreateAppInputSchema;
export type CreateAppInput = z.input<typeof _CreateAppInputSchema>;

const _CreateTableInputSchema = z.object({
  appId: z.string().min(1),
  name: z.string().min(1).max(100),
  label: z.string().optional(),
  description: z.string().optional(),
});
export const CreateTableInputSchema = _CreateTableInputSchema;
export type CreateTableInput = z.input<typeof _CreateTableInputSchema>;

const _CreateFieldInputSchema = z.object({
  tableId: z.string().min(1),
  name: z.string().min(1).max(100),
  type: FieldTypeEnum,
  label: z.string().optional(),
  required: z.boolean().optional(),
  unique: z.boolean().optional(),
  defaultValue: z.any().optional(),
  options: z.array(z.string()).optional(),
  order: z.number().int().nonnegative().optional(),
});
export const CreateFieldInputSchema = _CreateFieldInputSchema;
export type CreateFieldInput = z.input<typeof _CreateFieldInputSchema>;

const _CreateFormInputSchema = z.object({
  appId: z.string().min(1),
  tableId: z.string().min(1),
  name: z.string().min(1).max(100),
  label: z.string().optional(),
  type: z.enum(['create', 'edit', 'view']).optional(),
  fields: z.array(z.string()).optional(),
  layout: z.enum(['vertical', 'horizontal', 'inline']).optional(),
  submitLabel: z.string().optional(),
});
export const CreateFormInputSchema = _CreateFormInputSchema;
export type CreateFormInput = z.input<typeof _CreateFormInputSchema>;

const _CreateChartInputSchema = z.object({
  appId: z.string().min(1),
  tableId: z.string().min(1),
  name: z.string().min(1).max(100),
  label: z.string().optional(),
  chartType: NocoChartTypeEnum,
  xField: z.string().optional(),
  yField: z.string().optional(),
  groupField: z.string().optional(),
  aggregation: z.enum(['count', 'sum', 'avg', 'min', 'max', 'none']).optional(),
  filter: z.string().optional(),
});
export const CreateChartInputSchema = _CreateChartInputSchema;
export type CreateChartInput = z.input<typeof _CreateChartInputSchema>;

const _CreateDashboardInputSchema = z.object({
  appId: z.string().min(1),
  name: z.string().min(1).max(100),
  label: z.string().optional(),
});
export const CreateDashboardInputSchema = _CreateDashboardInputSchema;
export type CreateDashboardInput = z.input<typeof _CreateDashboardInputSchema>;

const _AddWidgetInputSchema = z.object({
  dashboardId: z.string().min(1),
  type: z.enum(['chart', 'form', 'table', 'metric', 'text']),
  refId: z.string().min(1),
  title: z.string().optional(),
  x: z.number().int().nonnegative().optional(),
  y: z.number().int().nonnegative().optional(),
  w: z.number().int().positive().optional(),
  h: z.number().int().positive().optional(),
});
export const AddWidgetInputSchema = _AddWidgetInputSchema;
export type AddWidgetInput = z.input<typeof _AddWidgetInputSchema>;

export const NocoBuilderStatsSchema = z.object({
  apps: z.number().int().nonnegative(),
  tables: z.number().int().nonnegative(),
  fields: z.number().int().nonnegative(),
  forms: z.number().int().nonnegative(),
  charts: z.number().int().nonnegative(),
  dashboards: z.number().int().nonnegative(),
  widgets: z.number().int().nonnegative(),
  tablesByApp: z.record(z.string(), z.number().int().nonnegative()),
  formsByApp: z.record(z.string(), z.number().int().nonnegative()),
  chartsByApp: z.record(z.string(), z.number().int().nonnegative()),
  dashboardsByApp: z.record(z.string(), z.number().int().nonnegative()),
});
export type NocoBuilderStats = z.infer<typeof NocoBuilderStatsSchema>;

export const NocoBuilderHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  apps: z.number().int().nonnegative(),
  totalTables: z.number().int().nonnegative(),
  totalFields: z.number().int().nonnegative(),
  totalForms: z.number().int().nonnegative(),
  totalCharts: z.number().int().nonnegative(),
  totalDashboards: z.number().int().nonnegative(),
  appUtilization: z.number().min(0).max(1),
});
export type NocoBuilderHealth = z.infer<typeof NocoBuilderHealthSchema>;

// ─── Default config ───────────────────────────────────────────────

export const DEFAULT_NOCOBUILDER_CONFIG: NocoBuilderConfig = {
  maxApps: 50,
  maxTablesPerApp: 50,
  maxFieldsPerTable: 100,
  maxFormsPerApp: 50,
  maxChartsPerApp: 50,
  maxDashboardsPerApp: 20,
  maxWidgetsPerDashboard: 20,
};

// ─── Engine ───────────────────────────────────────────────────────

export class NocoBuilder {
  private apps = new Map<string, NocoApp>();
  private tables = new Map<string, NocoTable>();
  private fields = new Map<string, NocoField>();
  private forms = new Map<string, NocoForm>();
  private charts = new Map<string, NocoChart>();
  private dashboards = new Map<string, NocoDashboard>();
  private config: NocoBuilderConfig;
  private readonly id: string;

  constructor(config?: Partial<NocoBuilderConfig>) {
    this.id = randomUUID();
    this.config = NocoBuilderConfigSchema.parse(config ?? {});
  }

  // ─── Config ───────────────────────────────────────────────────────

  getConfig(): NocoBuilderConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<NocoBuilderConfig>): NocoBuilderConfig {
    this.config = NocoBuilderConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  // ─── Helpers ──────────────────────────────────────────────────────

  private now(): string {
    return new Date().toISOString();
  }

  getId(): string {
    return this.id;
  }

  private countByApp<T extends { appId: string }>(items: Map<string, T>): Record<string, number> {
    const result: Record<string, number> = {};
    for (const item of items.values()) {
      result[item.appId] = (result[item.appId] ?? 0) + 1;
    }
    return result;
  }

  // ─── App CRUD ─────────────────────────────────────────────────────

  createApp(input: CreateAppInput): NocoApp {
    const parsed = _CreateAppInputSchema.parse(input);
    if (this.apps.size >= this.config.maxApps) {
      throw new Error(`Max apps reached (${this.config.maxApps})`);
    }
    for (const app of this.apps.values()) {
      if (app.name === parsed.name) throw new Error(`App "${parsed.name}" already exists`);
    }
    const now = this.now();
    const app: NocoApp = {
      id: randomUUID(), name: parsed.name,
      label: parsed.label ?? parsed.name,
      description: parsed.description ?? '',
      icon: parsed.icon ?? 'layout-dashboard',
      color: parsed.color ?? '#6366f1',
      createdAt: now, updatedAt: now,
    };
    this.apps.set(app.id, app);
    return { ...app };
  }

  getApp(appId: string): NocoApp | null {
    const app = this.apps.get(appId);
    if (!app) return null;
    return { ...app };
  }

  listApps(): NocoApp[] {
    return Array.from(this.apps.values()).map(a => ({ ...a }));
  }

  updateApp(appId: string, data: Partial<Pick<NocoApp, 'name' | 'label' | 'description' | 'icon' | 'color'>>): NocoApp {
    const app = this.apps.get(appId);
    if (!app) throw new Error(`App "${appId}" not found`);
    if (data.name !== undefined && data.name !== app.name) {
      for (const a of this.apps.values()) {
        if (a.id !== appId && a.name === data.name) throw new Error(`App "${data.name}" already exists`);
      }
    }
    Object.assign(app, data, { updatedAt: this.now() });
    return { ...app };
  }

  deleteApp(appId: string): boolean {
    if (!this.apps.has(appId)) return false;
    for (const [tid, table] of this.tables) {
      if (table.appId === appId) this.deleteTable(tid);
    }
    for (const [fid, form] of this.forms) {
      if (form.appId === appId) this.forms.delete(fid);
    }
    for (const [cid, chart] of this.charts) {
      if (chart.appId === appId) this.charts.delete(cid);
    }
    for (const [did, dashboard] of this.dashboards) {
      if (dashboard.appId === appId) this.dashboards.delete(did);
    }
    this.apps.delete(appId);
    return true;
  }

  // ─── Table CRUD ───────────────────────────────────────────────────

  createTable(input: CreateTableInput): NocoTable {
    const parsed = _CreateTableInputSchema.parse(input);
    if (!this.apps.has(parsed.appId)) throw new Error(`App "${parsed.appId}" not found`);
    const appTables = this.countByApp(this.tables)[parsed.appId] ?? 0;
    if (appTables >= this.config.maxTablesPerApp) {
      throw new Error(`Max tables per app reached (${this.config.maxTablesPerApp})`);
    }
    for (const table of this.tables.values()) {
      if (table.appId === parsed.appId && table.name === parsed.name) {
        throw new Error(`Table "${parsed.name}" already exists in app`);
      }
    }
    const now = this.now();
    const table: NocoTable = {
      id: randomUUID(), appId: parsed.appId,
      name: parsed.name, label: parsed.label ?? parsed.name,
      description: parsed.description ?? '',
      createdAt: now, updatedAt: now,
    };
    this.tables.set(table.id, table);
    return { ...table };
  }

  getTable(tableId: string): NocoTable | null {
    const table = this.tables.get(tableId);
    if (!table) return null;
    return { ...table };
  }

  listTables(appId?: string): NocoTable[] {
    const result: NocoTable[] = [];
    for (const table of this.tables.values()) {
      if (appId && table.appId !== appId) continue;
      result.push({ ...table });
    }
    return result;
  }

  updateTable(tableId: string, data: Partial<Pick<NocoTable, 'name' | 'label' | 'description'>>): NocoTable {
    const table = this.tables.get(tableId);
    if (!table) throw new Error(`Table "${tableId}" not found`);
    if (data.name !== undefined && data.name !== table.name) {
      for (const t of this.tables.values()) {
        if (t.id !== tableId && t.appId === table.appId && t.name === data.name) {
          throw new Error(`Table "${data.name}" already exists in app`);
        }
      }
    }
    Object.assign(table, data, { updatedAt: this.now() });
    return { ...table };
  }

  deleteTable(tableId: string): boolean {
    if (!this.tables.has(tableId)) return false;
    for (const [fid, field] of this.fields) {
      if (field.tableId === tableId) this.fields.delete(fid);
    }
    this.forms.forEach((form, fid) => {
      if (form.tableId === tableId) this.forms.delete(fid);
    });
    this.charts.forEach((chart, cid) => {
      if (chart.tableId === tableId) this.charts.delete(cid);
    });
    this.tables.delete(tableId);
    return true;
  }

  // ─── Field CRUD ───────────────────────────────────────────────────

  createField(input: CreateFieldInput): NocoField {
    const parsed = _CreateFieldInputSchema.parse(input);
    if (!this.tables.has(parsed.tableId)) throw new Error(`Table "${parsed.tableId}" not found`);
    const tableFields = Array.from(this.fields.values()).filter(f => f.tableId === parsed.tableId).length;
    if (tableFields >= this.config.maxFieldsPerTable) {
      throw new Error(`Max fields per table reached (${this.config.maxFieldsPerTable})`);
    }
    for (const field of this.fields.values()) {
      if (field.tableId === parsed.tableId && field.name === parsed.name) {
        throw new Error(`Field "${parsed.name}" already exists in table`);
      }
    }
    const field: NocoField = {
      id: randomUUID(), tableId: parsed.tableId,
      name: parsed.name, type: parsed.type,
      label: parsed.label ?? parsed.name,
      required: parsed.required ?? false,
      unique: parsed.unique ?? false,
      defaultValue: parsed.defaultValue,
      options: parsed.options,
      order: parsed.order ?? tableFields,
      createdAt: this.now(),
    };
    this.fields.set(field.id, field);
    return { ...field };
  }

  getField(fieldId: string): NocoField | null {
    const field = this.fields.get(fieldId);
    if (!field) return null;
    return { ...field };
  }

  listFields(tableId: string): NocoField[] {
    const result: NocoField[] = [];
    for (const field of this.fields.values()) {
      if (field.tableId !== tableId) continue;
      result.push({ ...field });
    }
    result.sort((a, b) => a.order - b.order);
    return result;
  }

  updateField(fieldId: string, data: Partial<Omit<NocoField, 'id' | 'tableId' | 'createdAt'>>): NocoField {
    const field = this.fields.get(fieldId);
    if (!field) throw new Error(`Field "${fieldId}" not found`);
    if (data.name !== undefined && data.name !== field.name) {
      for (const f of this.fields.values()) {
        if (f.id !== fieldId && f.tableId === field.tableId && f.name === data.name) {
          throw new Error(`Field "${data.name}" already exists in table`);
        }
      }
    }
    Object.assign(field, data);
    return { ...field };
  }

  deleteField(fieldId: string): boolean {
    if (!this.fields.has(fieldId)) return false;
    const field = this.fields.get(fieldId)!;
    for (const form of this.forms.values()) {
      if (form.tableId === field.tableId) {
        form.fields = form.fields.filter(f => f !== fieldId);
      }
    }
    this.fields.delete(fieldId);
    return true;
  }

  // ─── Form CRUD ────────────────────────────────────────────────────

  createForm(input: CreateFormInput): NocoForm {
    const parsed = _CreateFormInputSchema.parse(input);
    if (!this.apps.has(parsed.appId)) throw new Error(`App "${parsed.appId}" not found`);
    if (!this.tables.has(parsed.tableId)) throw new Error(`Table "${parsed.tableId}" not found`);
    const appForms = Array.from(this.forms.values()).filter(f => f.appId === parsed.appId).length;
    if (appForms >= this.config.maxFormsPerApp) {
      throw new Error(`Max forms per app reached (${this.config.maxFormsPerApp})`);
    }
    for (const form of this.forms.values()) {
      if (form.appId === parsed.appId && form.name === parsed.name) {
        throw new Error(`Form "${parsed.name}" already exists in app`);
      }
    }
    const now = this.now();
    const form: NocoForm = {
      id: randomUUID(), appId: parsed.appId,
      tableId: parsed.tableId, name: parsed.name,
      label: parsed.label ?? parsed.name,
      type: parsed.type ?? 'create',
      fields: parsed.fields ?? [],
      layout: parsed.layout ?? 'vertical',
      submitLabel: parsed.submitLabel ?? 'Submit',
      createdAt: now, updatedAt: now,
    };
    this.forms.set(form.id, form);
    return { ...form };
  }

  getForm(formId: string): NocoForm | null {
    const form = this.forms.get(formId);
    if (!form) return null;
    return { ...form };
  }

  listForms(appId?: string): NocoForm[] {
    const result: NocoForm[] = [];
    for (const form of this.forms.values()) {
      if (appId && form.appId !== appId) continue;
      result.push({ ...form });
    }
    return result;
  }

  updateForm(formId: string, data: Partial<Omit<NocoForm, 'id' | 'appId' | 'createdAt'>>): NocoForm {
    const form = this.forms.get(formId);
    if (!form) throw new Error(`Form "${formId}" not found`);
    if (data.name !== undefined && data.name !== form.name) {
      for (const f of this.forms.values()) {
        if (f.id !== formId && f.appId === form.appId && f.name === data.name) {
          throw new Error(`Form "${data.name}" already exists in app`);
        }
      }
    }
    Object.assign(form, data, { updatedAt: this.now() });
    return { ...form };
  }

  deleteForm(formId: string): boolean {
    if (!this.forms.has(formId)) return false;
    for (const dashboard of this.dashboards.values()) {
      dashboard.widgets = dashboard.widgets.filter(w => !(w.type === 'form' && w.refId === formId));
    }
    this.forms.delete(formId);
    return true;
  }

  // ─── Chart CRUD ───────────────────────────────────────────────────

  createChart(input: CreateChartInput): NocoChart {
    const parsed = _CreateChartInputSchema.parse(input);
    if (!this.apps.has(parsed.appId)) throw new Error(`App "${parsed.appId}" not found`);
    if (!this.tables.has(parsed.tableId)) throw new Error(`Table "${parsed.tableId}" not found`);
    const appCharts = Array.from(this.charts.values()).filter(c => c.appId === parsed.appId).length;
    if (appCharts >= this.config.maxChartsPerApp) {
      throw new Error(`Max charts per app reached (${this.config.maxChartsPerApp})`);
    }
    for (const chart of this.charts.values()) {
      if (chart.appId === parsed.appId && chart.name === parsed.name) {
        throw new Error(`Chart "${parsed.name}" already exists in app`);
      }
    }
    const now = this.now();
    const chart: NocoChart = {
      id: randomUUID(), appId: parsed.appId,
      tableId: parsed.tableId, name: parsed.name,
      label: parsed.label ?? parsed.name,
      chartType: parsed.chartType,
      xField: parsed.xField ?? '',
      yField: parsed.yField ?? '',
      groupField: parsed.groupField,
      aggregation: parsed.aggregation ?? 'count',
      filter: parsed.filter ?? '',
      createdAt: now, updatedAt: now,
    };
    this.charts.set(chart.id, chart);
    return { ...chart };
  }

  getChart(chartId: string): NocoChart | null {
    const chart = this.charts.get(chartId);
    if (!chart) return null;
    return { ...chart };
  }

  listCharts(appId?: string): NocoChart[] {
    const result: NocoChart[] = [];
    for (const chart of this.charts.values()) {
      if (appId && chart.appId !== appId) continue;
      result.push({ ...chart });
    }
    return result;
  }

  updateChart(chartId: string, data: Partial<Omit<NocoChart, 'id' | 'appId' | 'createdAt'>>): NocoChart {
    const chart = this.charts.get(chartId);
    if (!chart) throw new Error(`Chart "${chartId}" not found`);
    if (data.name !== undefined && data.name !== chart.name) {
      for (const c of this.charts.values()) {
        if (c.id !== chartId && c.appId === chart.appId && c.name === data.name) {
          throw new Error(`Chart "${data.name}" already exists in app`);
        }
      }
    }
    Object.assign(chart, data, { updatedAt: this.now() });
    return { ...chart };
  }

  deleteChart(chartId: string): boolean {
    if (!this.charts.has(chartId)) return false;
    for (const dashboard of this.dashboards.values()) {
      dashboard.widgets = dashboard.widgets.filter(w => !(w.type === 'chart' && w.refId === chartId));
    }
    this.charts.delete(chartId);
    return true;
  }

  // ─── Dashboard CRUD ───────────────────────────────────────────────

  createDashboard(input: CreateDashboardInput): NocoDashboard {
    const parsed = _CreateDashboardInputSchema.parse(input);
    if (!this.apps.has(parsed.appId)) throw new Error(`App "${parsed.appId}" not found`);
    const appDashboards = Array.from(this.dashboards.values()).filter(d => d.appId === parsed.appId).length;
    if (appDashboards >= this.config.maxDashboardsPerApp) {
      throw new Error(`Max dashboards per app reached (${this.config.maxDashboardsPerApp})`);
    }
    for (const dash of this.dashboards.values()) {
      if (dash.appId === parsed.appId && dash.name === parsed.name) {
        throw new Error(`Dashboard "${parsed.name}" already exists in app`);
      }
    }
    const now = this.now();
    const dashboard: NocoDashboard = {
      id: randomUUID(), appId: parsed.appId,
      name: parsed.name, label: parsed.label ?? parsed.name,
      widgets: [], createdAt: now, updatedAt: now,
    };
    this.dashboards.set(dashboard.id, dashboard);
    return { ...dashboard };
  }

  getDashboard(dashboardId: string): NocoDashboard | null {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) return null;
    return { ...dashboard };
  }

  listDashboards(appId?: string): NocoDashboard[] {
    const result: NocoDashboard[] = [];
    for (const dashboard of this.dashboards.values()) {
      if (appId && dashboard.appId !== appId) continue;
      result.push({ ...dashboard });
    }
    return result;
  }

  updateDashboard(dashboardId: string, data: Partial<Pick<NocoDashboard, 'name' | 'label'>>): NocoDashboard {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) throw new Error(`Dashboard "${dashboardId}" not found`);
    if (data.name !== undefined && data.name !== dashboard.name) {
      for (const d of this.dashboards.values()) {
        if (d.id !== dashboardId && d.appId === dashboard.appId && d.name === data.name) {
          throw new Error(`Dashboard "${data.name}" already exists in app`);
        }
      }
    }
    Object.assign(dashboard, data, { updatedAt: this.now() });
    return { ...dashboard };
  }

  deleteDashboard(dashboardId: string): boolean {
    if (!this.dashboards.has(dashboardId)) return false;
    this.dashboards.delete(dashboardId);
    return true;
  }

  // ─── Widget Management ────────────────────────────────────────────

  addWidget(input: AddWidgetInput): NocoDashboard {
    const parsed = _AddWidgetInputSchema.parse(input);
    const dashboard = this.dashboards.get(parsed.dashboardId);
    if (!dashboard) throw new Error(`Dashboard "${parsed.dashboardId}" not found`);
    if (dashboard.widgets.length >= this.config.maxWidgetsPerDashboard) {
      throw new Error(`Max widgets per dashboard reached (${this.config.maxWidgetsPerDashboard})`);
    }
    const widget: NocoDashboardWidget = {
      id: randomUUID(), type: parsed.type,
      refId: parsed.refId, title: parsed.title ?? '',
      x: parsed.x ?? 0, y: parsed.y ?? 0,
      w: parsed.w ?? 4, h: parsed.h ?? 3,
    };
    dashboard.widgets.push(widget);
    dashboard.updatedAt = this.now();
    return { ...dashboard };
  }

  removeWidget(dashboardId: string, widgetId: string): NocoDashboard {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) throw new Error(`Dashboard "${dashboardId}" not found`);
    const idx = dashboard.widgets.findIndex(w => w.id === widgetId);
    if (idx === -1) throw new Error(`Widget "${widgetId}" not found in dashboard`);
    dashboard.widgets.splice(idx, 1);
    dashboard.updatedAt = this.now();
    return { ...dashboard };
  }

  updateWidget(dashboardId: string, widgetId: string, data: Partial<Omit<NocoDashboardWidget, 'id'>>): NocoDashboard {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) throw new Error(`Dashboard "${dashboardId}" not found`);
    const widget = dashboard.widgets.find(w => w.id === widgetId);
    if (!widget) throw new Error(`Widget "${widgetId}" not found in dashboard`);
    Object.assign(widget, data);
    dashboard.updatedAt = this.now();
    return { ...dashboard };
  }

  // ─── Management ───────────────────────────────────────────────────

  clear(): void {
    this.apps.clear();
    this.tables.clear();
    this.fields.clear();
    this.forms.clear();
    this.charts.clear();
    this.dashboards.clear();
  }

  // ─── Stats & Health ──────────────────────────────────────────────

  getStats(): NocoBuilderStats {
    let fields = 0;
    let widgets = 0;
    for (const table of this.tables.values()) {
      fields += Array.from(this.fields.values()).filter(f => f.tableId === table.id).length;
    }
    for (const dash of this.dashboards.values()) {
      widgets += dash.widgets.length;
    }
    return {
      apps: this.apps.size,
      tables: this.tables.size,
      fields,
      forms: this.forms.size,
      charts: this.charts.size,
      dashboards: this.dashboards.size,
      widgets,
      tablesByApp: this.countByApp(this.tables),
      formsByApp: this.countByApp(this.forms),
      chartsByApp: this.countByApp(this.charts),
      dashboardsByApp: this.countByApp(this.dashboards),
    };
  }

  getHealth(): NocoBuilderHealth {
    const stats = this.getStats();
    const appUtilization = this.config.maxApps > 0 ? stats.apps / this.config.maxApps : 0;
    const status: NocoBuilderHealth['status'] =
      stats.apps === 0 ? 'healthy' :
      appUtilization > 0.9 ? 'critical' :
      appUtilization > 0.7 ? 'degraded' : 'healthy';
    return {
      status,
      apps: stats.apps,
      totalTables: stats.tables,
      totalFields: stats.fields,
      totalForms: stats.forms,
      totalCharts: stats.charts,
      totalDashboards: stats.dashboards,
      appUtilization,
    };
  }

  // ─── Export / Import ──────────────────────────────────────────────

  exportData(): {
    apps: NocoApp[];
    tables: NocoTable[];
    fields: NocoField[];
    forms: NocoForm[];
    charts: NocoChart[];
    dashboards: NocoDashboard[];
    config: NocoBuilderConfig;
  } {
    return {
      apps: Array.from(this.apps.values()).map(a => ({ ...a })),
      tables: Array.from(this.tables.values()).map(t => ({ ...t })),
      fields: Array.from(this.fields.values()).map(f => ({ ...f })),
      forms: Array.from(this.forms.values()).map(f => ({ ...f })),
      charts: Array.from(this.charts.values()).map(c => ({ ...c })),
      dashboards: Array.from(this.dashboards.values()).map(d => ({
        ...d,
        widgets: d.widgets.map(w => ({ ...w })),
      })),
      config: { ...this.config },
    };
  }

  importData(data: ReturnType<typeof this.exportData>): number {
    let count = 0;
    for (const app of data.apps) {
      if (this.apps.has(app.id)) continue;
      this.apps.set(app.id, NocoAppSchema.parse(app));
      count++;
    }
    for (const table of data.tables) {
      if (this.tables.has(table.id)) continue;
      this.tables.set(table.id, NocoTableSchema.parse(table));
      count++;
    }
    for (const field of data.fields) {
      if (this.fields.has(field.id)) continue;
      this.fields.set(field.id, NocoFieldSchema.parse(field));
      count++;
    }
    for (const form of data.forms) {
      if (this.forms.has(form.id)) continue;
      this.forms.set(form.id, NocoFormSchema.parse(form));
      count++;
    }
    for (const chart of data.charts) {
      if (this.charts.has(chart.id)) continue;
      this.charts.set(chart.id, NocoChartSchema.parse(chart));
      count++;
    }
    for (const dashboard of data.dashboards) {
      if (this.dashboards.has(dashboard.id)) continue;
      const parsed = NocoDashboardSchema.parse(dashboard);
      this.dashboards.set(dashboard.id, parsed);
      count++;
    }
    return count;
  }
}

// ─── Singleton ────────────────────────────────────────────────────

export const nocoBuilder = new NocoBuilder();
