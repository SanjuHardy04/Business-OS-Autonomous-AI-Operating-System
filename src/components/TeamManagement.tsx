import * as React from 'react';
import { Users, Mail, UserPlus, X, Shield, ShieldCheck, Eye, ChevronDown } from 'lucide-react';
import { api } from '../api/client';
import { useOrg } from '../context/OrgContext';
import type { TeamMember } from '../../server/types';

const ROLE_CONFIG = {
  admin: { icon: ShieldCheck, label: 'Admin', desc: 'Full access — manage agents, settings, and team', color: 'text-[#2b6f4c] dark:text-[#4ade80]' },
  member: { icon: Shield, label: 'Member', desc: 'Can view and operate agents, cannot change settings', color: 'text-[#2563eb] dark:text-[#60a5fa]' },
  viewer: { icon: Eye, label: 'Viewer', desc: 'Read-only access to dashboards and logs', color: 'text-[#8a8075] dark:text-[#87807a]' },
};

export function TeamManagement() {
  const { currentOrg } = useOrg();
  const [members, setMembers] = React.useState<TeamMember[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [showInvite, setShowInvite] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [inviteName, setInviteName] = React.useState('');
  const [inviteRole, setInviteRole] = React.useState<'member' | 'admin' | 'viewer'>('member');

  React.useEffect(() => {
    if (!currentOrg) return;
    setLoading(true);
    api.orgs.members.list(currentOrg.id)
      .then(setMembers)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [currentOrg]);

  const handleInvite = async () => {
    if (!currentOrg || !inviteEmail) return;
    try {
      const member = await api.orgs.members.invite(currentOrg.id, {
        email: inviteEmail,
        fullName: inviteName || inviteEmail.split('@')[0],
        role: inviteRole,
      });
      setMembers(prev => [...prev, member]);
      setShowInvite(false);
      setInviteEmail('');
      setInviteName('');
      setInviteRole('member');
    } catch (err) {
      console.error('Invite failed:', err);
    }
  };

  const handleRoleChange = async (memberId: string, role: string) => {
    if (!currentOrg) return;
    try {
      const updated = await api.orgs.members.update(currentOrg.id, memberId, { role: role as any });
      setMembers(prev => prev.map(m => m.id === memberId ? updated : m));
    } catch (err) {
      console.error('Role update failed:', err);
    }
  };

  const handleRemove = async (memberId: string) => {
    if (!currentOrg) return;
    try {
      await api.orgs.members.remove(currentOrg.id, memberId);
      setMembers(prev => prev.filter(m => m.id !== memberId));
    } catch (err) {
      console.error('Remove failed:', err);
    }
  };

  const currentPlan = currentOrg?.plan || 'free';

  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
            <Users className="size-5" /> Team Members
          </h2>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">
            Manage who has access to <span className="font-medium text-[#2b6f4c] dark:text-[#4ade80]">{currentOrg?.name || 'Loading...'}</span>
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 bg-[#f8f6f2] dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] px-3 py-1.5 rounded-lg">
          <span className="text-[10px] uppercase font-semibold text-[#8a8075] dark:text-[#87807a] tracking-wider">Plan</span>
          <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] capitalize">{currentPlan}</span>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-24 text-[#8a8075] dark:text-[#87807a] text-sm">Loading team...</div>
      ) : (
        <>
          <div className="flex justify-end">
            <button
              onClick={() => setShowInvite(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg text-xs font-medium hover:opacity-90 transition-all active:scale-95"
            >
              <UserPlus className="size-3.5" /> Invite Member
            </button>
          </div>

          {showInvite && (
            <div className="glass-card rounded-xl p-4 space-y-3 border border-[#e8e4de] dark:border-[#2a2724]">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">Invite New Member</span>
                <button onClick={() => setShowInvite(false)} className="p-1 hover:bg-[#f8f6f2] dark:hover:bg-[#141210] rounded">
                  <X className="size-3.5 text-[#8a8075] dark:text-[#87807a]" />
                </button>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="email"
                  placeholder="Email address"
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  className="col-span-1 sm:col-span-2 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-sm text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
                />
                <select
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value as any)}
                  className="bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-sm text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
                >
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Full name (optional)"
                value={inviteName}
                onChange={e => setInviteName(e.target.value)}
                className="w-full bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-sm text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowInvite(false)} className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]">Cancel</button>
                <button onClick={handleInvite} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Send Invite</button>
              </div>
            </div>
          )}

          <div className="glass-card rounded-xl overflow-hidden border border-[#e8e4de] dark:border-[#2a2724]">
            <div className="divide-y divide-[#e8e4de] dark:divide-[#2a2724]">
              {members.length === 0 ? (
                <div className="text-center py-16 text-[#8a8075] dark:text-[#87807a]">
                  <Users className="size-10 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-medium">No team members yet</p>
                  <p className="text-xs mt-1">Invite your first team member to get started.</p>
                </div>
              ) : (
                members.map(member => {
                  const roleCfg = ROLE_CONFIG[member.role as keyof typeof ROLE_CONFIG] || ROLE_CONFIG.viewer;
                  const RoleIcon = roleCfg.icon;
                  return (
                    <div key={member.id} className="flex items-center justify-between px-4 py-3 hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50 transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-8 rounded-full bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] flex items-center justify-center text-xs font-semibold text-[#2b6f4c] dark:text-[#4ade80] shrink-0">
                          {member.fullName?.charAt(0)?.toUpperCase() || member.email.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] truncate">
                            {member.fullName || member.email.split('@')[0]}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-[#8a8075] dark:text-[#87807a]">
                            <Mail className="size-3" />
                            <span>{member.email}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#57534e] dark:text-[#a8a09a]">
                          <RoleIcon className={`size-3 ${roleCfg.color}`} />
                          <span className="capitalize">{member.role}</span>
                        </div>
                        <div className="relative group">
                          <select
                            value={member.role}
                            onChange={e => handleRoleChange(member.id, e.target.value)}
                            className="appearance-none bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-2 py-1 pr-6 text-[10px] text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] cursor-pointer"
                          >
                            <option value="admin">Admin</option>
                            <option value="member">Member</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <ChevronDown className="size-3 absolute right-1.5 top-1/2 -translate-y-1/2 text-[#8a8075] dark:text-[#87807a] pointer-events-none" />
                        </div>
                        <button
                          onClick={() => handleRemove(member.id)}
                          className="p-1 text-[#8a8075] dark:text-[#87807a] hover:text-[#dc2626] dark:hover:text-[#ef4444] transition-colors"
                          title="Remove member"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <p className="text-[10px] text-[#8a8075] dark:text-[#87807a] text-center">
            Plan limit: {members.length} / {currentPlan === 'free' ? '3' : currentPlan === 'starter' ? '10' : currentPlan === 'pro' ? '50' : '∞'} members
          </p>
        </>
      )}
    </div>
  );
}