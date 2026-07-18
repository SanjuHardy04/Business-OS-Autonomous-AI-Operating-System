import { z } from 'zod';

// ─── Style System ───────────────────────────────────────────────

export const UiStyleSchema = z.object({
  width: z.string().optional(),
  height: z.string().optional(),
  color: z.string().optional(),
  bgColor: z.string().optional(),
  fontSize: z.string().optional(),
  fontWeight: z.string().optional(),
  borderRadius: z.string().optional(),
  border: z.string().optional(),
  margin: z.string().optional(),
  padding: z.string().optional(),
  className: z.string().optional(),
});
export type UiStyle = z.infer<typeof UiStyleSchema>;

// ─── Action System ──────────────────────────────────────────────

export const ActionTypeSchema = z.enum(['emit', 'navigate', 'agent-request']);
export type ActionType = z.infer<typeof ActionTypeSchema>;

export const UiActionSchema = z.object({
  type: ActionTypeSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
});
export type UiAction = z.infer<typeof UiActionSchema>;

// ─── Component Type Enum ─────────────────────────────────────────

export const ComponentTypeSchema = z.enum([
  'container',
  'text',
  'button',
  'input',
  'form',
  'table',
  'chart',
  'card',
  'list',
  'badge',
  'progress',
  'spinner',
  'divider',
  'icon',
]);
export type ComponentType = z.infer<typeof ComponentTypeSchema>;

// ─── Text Variant ────────────────────────────────────────────────

export const TextVariantSchema = z.enum(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body', 'caption', 'label']);
export type TextVariant = z.infer<typeof TextVariantSchema>;

// ─── Input Type ──────────────────────────────────────────────────

export const InputTypeSchema = z.enum(['text', 'number', 'select', 'checkbox', 'textarea', 'email', 'password', 'date', 'file']);
export type InputType = z.infer<typeof InputTypeSchema>;

// ─── Chart Type ──────────────────────────────────────────────────

export const ChartKindSchema = z.enum(['bar', 'line', 'pie']);
export type ChartKind = z.infer<typeof ChartKindSchema>;

// ─── Variant enums (shared) ──────────────────────────────────────

export const ButtonVariantSchema = z.enum(['primary', 'secondary', 'ghost', 'danger']);
export type ButtonVariant = z.infer<typeof ButtonVariantSchema>;

export const CardVariantSchema = z.enum(['default', 'elevated', 'outlined']);
export type CardVariant = z.infer<typeof CardVariantSchema>;

export const BadgeVariantSchema = z.enum(['info', 'success', 'warning', 'danger', 'neutral']);
export type BadgeVariant = z.infer<typeof BadgeVariantSchema>;

export const ProgressVariantSchema = z.enum(['primary', 'success', 'warning']);
export type ProgressVariant = z.infer<typeof ProgressVariantSchema>;

export const ListVariantSchema = z.enum(['bullet', 'number', 'plain']);
export type ListVariant = z.infer<typeof ListVariantSchema>;

export const DividerVariantSchema = z.enum(['solid', 'dashed', 'dotted']);
export type DividerVariant = z.infer<typeof DividerVariantSchema>;

export const SizeSchema = z.enum(['sm', 'md', 'lg']);
export type Size = z.infer<typeof SizeSchema>;

export const ContainerDirectionSchema = z.enum(['row', 'col']);
export type ContainerDirection = z.infer<typeof ContainerDirectionSchema>;

// ─── Column Definition ───────────────────────────────────────────

export const TableColumnSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
});
export type TableColumn = z.infer<typeof TableColumnSchema>;

// ─── Dataset ─────────────────────────────────────────────────────

export const ChartDatasetSchema = z.object({
  label: z.string().min(1),
  data: z.array(z.number()),
  color: z.string().optional(),
});
export type ChartDataset = z.infer<typeof ChartDatasetSchema>;

// ─── UiComponent (self-referencing) ──────────────────────────────

export const UiComponentSchema: z.ZodType<UiComponent> = z.object({
  type: ComponentTypeSchema,
  props: z.record(z.string(), z.unknown()).default({}),
  children: z.lazy(() => z.array(UiComponentSchema).optional()),
  key: z.string().optional(),
  style: UiStyleSchema.optional(),
  action: UiActionSchema.optional(),
});
export type UiComponent = {
  type: ComponentType;
  props: Record<string, unknown>;
  children?: UiComponent[];
  key?: string;
  style?: UiStyle;
  action?: UiAction;
};

// ─── Session ─────────────────────────────────────────────────────

export const UiSessionStatusSchema = z.enum(['active', 'closed', 'error']);
export type UiSessionStatus = z.infer<typeof UiSessionStatusSchema>;

export const UiSessionSchema = z.object({
  id: z.string().min(1),
  agentId: z.string().min(1),
  schema: UiComponentSchema.nullable().default(null),
  status: UiSessionStatusSchema.default('active'),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type UiSession = z.infer<typeof UiSessionSchema>;

// ─── Session Create Input ────────────────────────────────────────

export const CreateSessionInputSchema = z.object({
  agentId: z.string().min(1, 'agentId is required'),
});
export type CreateSessionInput = z.infer<typeof CreateSessionInputSchema>;

// ─── Render Input ────────────────────────────────────────────────

export const RenderInputSchema = z.object({
  sessionId: z.string().min(1),
  schema: UiComponentSchema,
});
export type RenderInput = z.infer<typeof RenderInputSchema>;

// ─── SSE Event Types ─────────────────────────────────────────────

export const UiStreamEventTypeSchema = z.enum(['schema_update', 'session_closed', 'session_error', 'heartbeat']);
export type UiStreamEventType = z.infer<typeof UiStreamEventTypeSchema>;

export const UiStreamEventSchema = z.object({
  type: UiStreamEventTypeSchema,
  sessionId: z.string(),
  timestamp: z.number(),
  data: z.unknown().optional(),
});
export type UiStreamEvent = z.infer<typeof UiStreamEventSchema>;
