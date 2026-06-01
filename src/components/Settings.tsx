import * as React from 'react';
import { Settings as SettingsIcon, CreditCard, CheckCircle, Zap, Building2, Users, ArrowUpRight } from 'lucide-react';
import { useOrg } from '../context/OrgContext';
import { api } from '../api/client';

const PLANS = [
  { id: 'free' as const, name: 'Free', price: '$0', desc: 'For small teams getting started', agents: 3, members: 3, features: ['Up to 3 agents', '3 team members', 'Basic analytics', 'Community support'] },
  { id: 'starter' as const, name: 'Starter', price: '$49', desc: 'For growing support teams', agents: 10, members: 10, features: ['Up to 10 agents', '10 team members', 'Advanced analytics', 'Email support', 'Custom models'] },
  { id: 'pro' as const, name: 'Pro', price: '$149', desc: 'For scaling AI operations', agents: 50, members: 50, features: ['Up to 50 agents', '50 team members', 'Real-time analytics', 'Priority support', 'Custom models', 'API access'] },
  { id: 'enterprise' as const, name: 'Enterprise', price: 'Custom', desc: 'For organizations at scale', agents: -1, members: -1, features: ['Unlimited agents', 'Unlimited members', 'Dedicated support', 'Custom contracts', 'SLA guarantees', 'On-premise option', 'SSO', 'Audit logs'] },
];

export function SettingsPage() {
  const { currentOrg, switchOrg, organizations } = useOrg();
  const [currentSub, setCurrentSub] = React.useState<any>(null);
  const [showCreateOrg, setShowCreateOrg] = React.useState(false);
  const [newOrgName, setNewOrgName] = React.useState('');
  const [newOrgSlug, setNewOrgSlug] = React.useState('');

  React.useEffect(() => {
    if (!currentOrg) return;
    api.orgs.subscription.get(currentOrg.id).then(setCurrentSub).catch(() => {});
  }, [currentOrg]);

  const handleCreateOrg = async () => {
    if (!newOrgName || !newOrgSlug) return;
    try {
      const org = await api.orgs.create({ name: newOrgName, slug: newOrgSlug, plan: 'free' } as any);
      switchOrg(org.id);
      setShowCreateOrg(false);
      setNewOrgName('');
      setNewOrgSlug('');
    } catch (err) {
      console.error('Create org failed:', err);
    }
  };

  const currentPlan = currentOrg?.plan || 'free';

  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
          <SettingsIcon className="size-5" /> Settings
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">Manage organization, plan, and billing</p>
      </div>

      {/* Organization Info */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          <Building2 className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          Organization
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Name</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] font-medium">{currentOrg?.name || '-'}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Slug</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] font-medium font-mono">{currentOrg?.slug || '-'}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Plan</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] font-medium capitalize">{currentPlan}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Status</span>
            <p className="flex items-center gap-1.5 text-[#2b6f4c] dark:text-[#4ade80] font-medium">
              <span className="size-1.5 rounded-full bg-[#2b6f4c] dark:bg-[#4ade80]" />
              {currentSub?.status || 'Active'}
            </p>
          </div>
        </div>
      </div>

      {/* Organization Switcher */}
      {organizations.length > 1 && (
        <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
          <div className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">Switch Organization</div>
          <div className="flex flex-wrap gap-2">
            {organizations.map(org => (
              <button
                key={org.id}
                onClick={() => switchOrg(org.id)}
                className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${
                  org.id === currentOrg?.id
                    ? 'border-[#2b6f4c] dark:border-[#4ade80] bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80] font-medium'
                    : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'
                }`}
              >
                {org.name}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowCreateOrg(true)}
            className="text-xs text-[#2b6f4c] dark:text-[#4ade80] hover:underline"
          >
            + Create Organization
          </button>

          {showCreateOrg && (
            <div className="flex items-center gap-2 mt-2">
              <input
                type="text"
                placeholder="Org name"
                value={newOrgName}
                onChange={e => { setNewOrgName(e.target.value); setNewOrgSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }}
                className="flex-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <input
                type="text"
                placeholder="slug"
                value={newOrgSlug}
                onChange={e => setNewOrgSlug(e.target.value)}
                className="w-28 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-xs font-mono text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <button onClick={handleCreateOrg} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Create</button>
              <button onClick={() => setShowCreateOrg(false)} className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a]">Cancel</button>
            </div>
          )}
        </div>
      )}

      {/* Plans */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PLANS.map(plan => {
          const isCurrent = plan.id === currentPlan;
          return (
            <div
              key={plan.id}
              className={`glass-card rounded-xl p-4 border transition-all ${
                isCurrent
                  ? 'border-[#2b6f4c] dark:border-[#4ade80] ring-1 ring-[#2b6f4c]/20 dark:ring-[#4ade80]/20'
                  : 'border-[#e8e4de] dark:border-[#2a2724] hover:border-[#2b6f4c]/30 dark:hover:border-[#4ade80]/30'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">{plan.name}</div>
                  <div className="text-lg font-bold text-[#2b6f4c] dark:text-[#4ade80] mt-1">{plan.price}</div>
                </div>
                {isCurrent && <CheckCircle className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />}
              </div>
              <p className="text-[10px] text-[#8a8075] dark:text-[#87807a] mb-3">{plan.desc}</p>
              <ul className="space-y-1.5 mb-4">
                {plan.features.map((f, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[10px] text-[#57534e] dark:text-[#a8a09a]">
                    <CheckCircle className="size-3 text-[#2b6f4c] dark:text-[#4ade80] shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              {!isCurrent && (
                <button
                  onClick={() => api.orgs.subscription.checkout(currentOrg!.id, plan.id).catch(() => {})}
                  className="w-full flex items-center justify-center gap-1 px-3 py-1.5 border border-[#2b6f4c]/30 dark:border-[#4ade80]/30 text-[#2b6f4c] dark:text-[#4ade80] rounded-lg text-[10px] font-medium hover:bg-[#2b6f4c]/5 dark:hover:bg-[#4ade80]/5 transition-all"
                >
                  <Zap className="size-3" /> Upgrade
                </button>
              )}
              {isCurrent && plan.id !== 'enterprise' && (
                <p className="text-center text-[10px] text-[#2b6f4c] dark:text-[#4ade80] font-medium">Current Plan</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Billing */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          <CreditCard className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          Billing
        </div>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">
          Stripe billing is not yet configured. Add <code className="text-[#2b6f4c] dark:text-[#4ade80]">STRIPE_SECRET_KEY</code> to enable payments and subscription management.
        </p>
        <button className="flex items-center gap-1.5 text-xs text-[#2b6f4c] dark:text-[#4ade80] hover:underline">
          <ArrowUpRight className="size-3" /> Configure Stripe
        </button>
      </div>
    </div>
  );
}