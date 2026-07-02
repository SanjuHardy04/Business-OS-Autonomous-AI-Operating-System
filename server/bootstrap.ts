import { readSettings, readDefaults } from './config';
import { updateContext } from './ai/context';
import { setDefaults, refreshProviders, getDefaults } from './ai/router';
import { env } from './env';
import { hasAnyKeys, setProviderKey } from './keystore';
import { wakeAgentsIfConfigured } from './store';

function importLegacyEnvKeys(): number {
  if (hasAnyKeys()) return 0;

  const pairs: [string, string | undefined][] = [
    ['anthropic', env.ANTHROPIC_API_KEY],
    ['openai', env.OPENAI_API_KEY],
    ['gemini', env.GEMINI_API_KEY],
  ];

  let imported = 0;
  for (const [provider, key] of pairs) {
    if (key?.trim()) {
      setProviderKey(provider, key.trim());
      imported++;
    }
  }

  if (imported > 0) {
    console.log(`🔑 Imported ${imported} legacy env key(s) into encrypted keystore`);
    refreshProviders();
  }

  return imported;
}

export function bootstrapFromDisk() {
  importLegacyEnvKeys();

  const settings = readSettings();
  const persisted = readDefaults();

  setDefaults(persisted);
  refreshProviders();

  const defaults = getDefaults();
  updateContext({
    businessName: settings.businessName,
    businessType: settings.businessType,
    activeProduct: settings.activeProduct,
    settings: {
      defaultModel: defaults.defaultModel,
      autonomyLevel: defaults.autonomyLevel,
    },
  });

  if (hasAnyKeys()) {
    wakeAgentsIfConfigured().then(woken => {
      if (woken > 0) console.log(`🤖 Activated ${woken} agent(s) from saved API keys`);
    });
  }

  console.log(`📋 Bootstrapped: "${settings.businessName}" · provider=${defaults.activeProvider}${hasAnyKeys() ? ' · keys=ready' : ' · demo mode'}`);
}
