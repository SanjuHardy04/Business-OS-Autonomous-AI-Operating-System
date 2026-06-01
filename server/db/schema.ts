import { sql } from 'drizzle-orm';
import { pgTable, text, integer, timestamp, jsonb, real, uuid, boolean, uniqueIndex } from 'drizzle-orm/pg-core';

export const agents = pgTable('agents', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  role: text('role').notNull().default(''),
  model: text('model').notNull().default('Claude Sonnet 4'),
  backupModel: text('backup_model').notNull().default('GPT-4o'),
  autonomyLevel: integer('autonomy_level').notNull().default(1),
  tier: text('tier').notNull().default('worker'),
  departmentId: text('department_id'),
  departmentHeadId: text('department_head_id'),
  status: text('status').notNull().default('active'),
  currentTask: text('current_task').notNull().default('Provisioning...'),
  progress: integer('progress').notNull().default(0),
  metrics: jsonb('metrics').notNull().default([]),
  costToday: real('cost_today').notNull().default(0),
  dailyBudget: real('daily_budget').notNull().default(25),
  lastAction: text('last_action').notNull().default(''),
  lastActionTime: text('last_action_time').notNull().default(''),
  logs: jsonb('logs').notNull().default([]),
  icon: text('icon').notNull().default('🤖'),
  accentColor: text('accent_color').notNull().default('teal'),
  useSystemKey: boolean('use_system_key').default(true),
  apiKey: text('api_key'),
  organizationId: text('organization_id'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const logs = pgTable('logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  timestamp: text('timestamp').notNull(),
  department: text('department').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  color: text('color').notNull().default('teal'),
  organizationId: text('organization_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const approvals = pgTable('approvals', {
  id: text('id').primaryKey(),
  department: text('department').notNull(),
  risk: text('risk').notNull().default('LOW'),
  action: text('action').notNull(),
  summary: text('summary').notNull().default(''),
  costImpact: text('cost_impact').notNull().default('$0'),
  confidence: real('confidence').notNull().default(0),
  details: text('details').notNull().default(''),
  risks: text('risks').notNull().default(''),
  alternatives: text('alternatives').notNull().default(''),
  rollbackPlan: text('rollback_plan').notNull().default(''),
  organizationId: text('organization_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  plan: text('plan').notNull().default('free'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const teamMembers = pgTable('team_members', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  fullName: text('full_name'),
  role: text('role').notNull().default('member'),
  status: text('status').notNull().default('active'),
  joinedAt: timestamp('joined_at').defaultNow(),
}, (table) => ({
  orgMemberIdx: uniqueIndex('org_member_idx').on(table.organizationId, table.email),
}));

export const subscriptions = pgTable('subscriptions', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().unique().references(() => organizations.id, { onDelete: 'cascade' }),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  plan: text('plan').notNull().default('free'),
  status: text('status').notNull().default('active'),
  currentPeriodStart: timestamp('current_period_start').defaultNow(),
  currentPeriodEnd: timestamp('current_period_end').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().references(() => sql`auth.users.id`, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  fullName: text('full_name'),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('member'),
  organizationId: text('organization_id'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});
