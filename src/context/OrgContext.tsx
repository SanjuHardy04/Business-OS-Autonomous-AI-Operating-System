import * as React from 'react';

export interface OrgInfo {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
}

interface OrgContextValue {
  currentOrg: OrgInfo | null;
  organizations: OrgInfo[];
  switchOrg: (orgId: string) => void;
  refreshOrgs: () => Promise<void>;
}

const OrgContext = React.createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: React.ReactNode }) {
  const [organizations, setOrganizations] = React.useState<OrgInfo[]>([]);
  const [currentOrgId, setCurrentOrgId] = React.useState<string>(() => {
    return localStorage.getItem('active-org-id') || '';
  });

  const currentOrg = React.useMemo(() => {
    return organizations.find(o => o.id === currentOrgId) || organizations[0] || null;
  }, [organizations, currentOrgId]);

  const refreshOrgs = React.useCallback(async () => {
    try {
      const res = await fetch('/api/organizations');
      if (!res.ok) return;
      const data = await res.json();
      setOrganizations(data);
      if (!currentOrgId && data.length > 0) {
        setCurrentOrgId(data[0].id);
      }
    } catch { }
  }, [currentOrgId]);

  React.useEffect(() => { refreshOrgs(); }, [refreshOrgs]);

  React.useEffect(() => {
    if (currentOrgId) localStorage.setItem('active-org-id', currentOrgId);
  }, [currentOrgId]);

  const switchOrg = React.useCallback((orgId: string) => {
    setCurrentOrgId(orgId);
    window.location.reload();
  }, []);

  return (
    <OrgContext.Provider value={{ currentOrg, organizations, switchOrg, refreshOrgs }}>
      {children}
    </OrgContext.Provider>
  );
}

export function useOrg() {
  const ctx = React.useContext(OrgContext);
  if (!ctx) throw new Error('useOrg must be used within OrgProvider');
  return ctx;
}