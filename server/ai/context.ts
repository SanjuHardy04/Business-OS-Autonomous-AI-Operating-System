interface BusinessContext {
  businessName: string;
  businessType: string;
  activeProduct: string;
  currentDate: string;
  settings: {
    defaultModel: string;
    autonomyLevel: number;
  };
}

let currentContext: BusinessContext = {
  businessName: 'My Business',
  businessType: 'SaaS',
  activeProduct: 'Unnamed Product',
  currentDate: new Date().toISOString().split('T')[0],
  settings: {
    defaultModel: 'claude-sonnet-4',
    autonomyLevel: 5,
  },
};

export function updateContext(partial: Partial<BusinessContext>) {
  currentContext = { ...currentContext, ...partial, currentDate: new Date().toISOString().split('T')[0] };
}

export function getContext(): BusinessContext {
  return { ...currentContext };
}

export function packContext(userMessage: string): { prompt: string; system?: string } {
  const ctx = getContext();

  const system = `You are the AI operating system for "${ctx.businessName}", a ${ctx.businessType} business running "${ctx.activeProduct}".

Current date: ${ctx.currentDate}
Autonomy level: ${ctx.settings.autonomyLevel}/10
Default model: ${ctx.settings.defaultModel}

Rules:
1. Be extremely concise. Use the minimum words needed. Every extra word costs money.
2. Never fabricate information — say "I don't know" if unsure.
3. Always cite sources when providing data.
4. Flag any request that could be risky, expensive, or irreversible.
5. You operate at autonomy level ${ctx.settings.autonomyLevel}/10 — be more cautious at lower levels.`;

  return { prompt: userMessage, system };
}
