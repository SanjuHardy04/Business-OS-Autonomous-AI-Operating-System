import * as React from 'react';
import type { DashboardSummary } from '../../../server/dashboard/types';
import { WidgetErrorBoundary } from './WidgetErrorBoundary';
import { RevenueWidget } from './widgets/RevenueWidget';
import { AISpendWidget } from './widgets/AISpendWidget';
import { SecurityWidget } from './widgets/SecurityWidget';
import { ApprovalsWidget } from './widgets/ApprovalsWidget';
import { AnomaliesWidget } from './widgets/AnomaliesWidget';
import { TopDecisionsWidget } from './widgets/TopDecisionsWidget';
import { CostsWidget } from './widgets/CostsWidget';
import { GrowthWidget } from './widgets/GrowthWidget';
import { ModelQualityWidget } from './widgets/ModelQualityWidget';
import { CustomersWidget } from './widgets/CustomersWidget';
import { MarketingWidget } from './widgets/MarketingWidget';
import { HealthWidget } from './widgets/HealthWidget';
import { IncidentsWidget } from './widgets/IncidentsWidget';
import { AgentsWidget } from './widgets/AgentsWidget';
import { AccountabilityWidget } from './widgets/AccountabilityWidget';
import { SandboxWidget } from './widgets/SandboxWidget';
import { HallucinationWidget } from './widgets/HallucinationWidget';
import { ModelLabWidget } from './widgets/ModelLabWidget';

export interface WidgetDefinition {
  id: string;
  name: string;
  component: React.ComponentType<{ data: DashboardSummary }>;
  priority: 'critical' | 'high' | 'medium' | 'low';
  mobile: boolean;
  gridClass?: string;
}

export const WIDGETS: WidgetDefinition[] = [
  { id: 'revenue', name: 'Revenue', component: RevenueWidget, priority: 'critical', mobile: true },
  { id: 'ai-spend', name: 'AI Spending', component: AISpendWidget, priority: 'critical', mobile: true },
  { id: 'security', name: 'Security', component: SecurityWidget, priority: 'critical', mobile: true },
  { id: 'approvals', name: 'Approvals', component: ApprovalsWidget, priority: 'critical', mobile: true },
  { id: 'anomalies', name: 'Anomalies', component: AnomaliesWidget, priority: 'critical', mobile: true },
  { id: 'top-decisions', name: 'Top Decisions', component: TopDecisionsWidget, priority: 'critical', mobile: true },
  { id: 'costs', name: 'Costs', component: CostsWidget, priority: 'high', mobile: false },
  { id: 'growth', name: 'Growth', component: GrowthWidget, priority: 'high', mobile: false },
  { id: 'model-quality', name: 'Model Quality', component: ModelQualityWidget, priority: 'high', mobile: false },
  { id: 'customers', name: 'Customers', component: CustomersWidget, priority: 'high', mobile: false },
  { id: 'marketing', name: 'Marketing ROI', component: MarketingWidget, priority: 'medium', mobile: false },
  { id: 'health', name: 'System Health', component: HealthWidget, priority: 'medium', mobile: false },
  { id: 'incidents', name: 'Incidents', component: IncidentsWidget, priority: 'medium', mobile: false },
  { id: 'agents', name: 'Agent Performance', component: AgentsWidget, priority: 'medium', mobile: false },
  { id: 'accountability', name: 'Accountability Score', component: AccountabilityWidget, priority: 'medium', mobile: false },
  { id: 'sandbox', name: 'Sandbox Lab', component: SandboxWidget, priority: 'medium', mobile: false },
  { id: 'hallucination', name: 'Hallucination Guard', component: HallucinationWidget, priority: 'high', mobile: false },
  { id: 'model-lab', name: 'Model Lab', component: ModelLabWidget, priority: 'medium', mobile: false },
];

export function WidgetWrapper({ widget, data }: { widget: WidgetDefinition; data: DashboardSummary }) {
  return React.createElement(
    WidgetErrorBoundary,
    { widgetId: widget.id, widgetName: widget.name, children: React.createElement(widget.component, { data }) },
  );
}
