import { readSettings, readDefaults, readCustomProviders } from './config';
import { updateContext } from './ai/context';
import { setDefaults, refreshProviders, getDefaults, registerProvider } from './ai/router';
import { createGenericProvider, setCustomPricing } from './ai/generic-provider';
import { registerModelProvider } from './ai/model-router';
import { env } from './env';
import { hasAnyKeys, setProviderKey, getProviderKey } from './keystore';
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
    console.log(`Imported ${imported} legacy env key(s) into encrypted keystore`);
    refreshProviders();
  }

  return imported;
}

function loadCustomProviders() {
  const providers = readCustomProviders();
  if (providers.length === 0) return;

  let loaded = 0;
  for (const cfg of providers) {
    const apiKey = getProviderKey(cfg.name);
    if (!apiKey) continue;
    try {
      const provider = createGenericProvider({ ...cfg, apiKey });
      registerProvider(cfg.name, provider);
      registerModelProvider(`${cfg.name}-`, cfg.name);
      if (cfg.pricing) {
        setCustomPricing(cfg.name, cfg.pricing.input, cfg.pricing.output);
      }
      loaded++;
    } catch (err) {
      console.warn(`Failed to load custom provider "${cfg.name}":`, err);
    }
  }
  if (loaded > 0) {
    console.log(`Loaded ${loaded} custom provider(s): ${providers.map(p => p.name).join(', ')}`);
  }
}

export function bootstrapFromDisk() {
  importLegacyEnvKeys();

  const settings = readSettings();
  const persisted = readDefaults();

  setDefaults(persisted);
  refreshProviders();
  loadCustomProviders();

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
      if (woken > 0) console.log(`Activated ${woken} agent(s) from saved API keys`);
    }).catch(err => {
      console.error(`Agent wake failed: ${err instanceof Error ? err.message : 'Unknown'}`);
    });
  }

  console.log(`Bootstrapped: "${settings.businessName}" · provider=${defaults.activeProvider}${hasAnyKeys() ? ' · keys=ready' : ' · demo mode'}`);
}
