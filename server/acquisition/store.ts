import { BaseFileStore } from '../lib/BaseFileStore';
import {
  type Channel, type Campaign, type CreativeVariant, type AttributionSession,
  type AcquisitionState, type AcquisitionHealth,
  AcquisitionStateSchema, ChannelSchema, CampaignSchema, CreativeVariantSchema,
  AttributionSessionSchema,
  ACQUISITION_STATE_FILE, ACQUISITION_CAMPAIGNS_FILE,
  ACQUISITION_CREATIVES_FILE, ACQUISITION_ATTRIBUTION_FILE,
  MAX_CHANNELS, MAX_CAMPAIGNS_PER_CHANNEL, MAX_ATTRIBUTION_SESSIONS,
  ORGANIC_PLATFORMS, PAID_PLATFORMS, PLATFORM_DEFAULT_BUDGETS,
  generateChannelId, computeCAC, computeROAS,
} from './types';
import { getAllChannels as getSeedChannels, getAllCampaignTemplates } from './seeds';
import { getConfig } from './config';

class AcquisitionStateStore extends BaseFileStore<AcquisitionState | null> {
  constructor() {
    super({ domain: 'ACQUISITION', fileName: ACQUISITION_STATE_FILE });
  }
  protected createDefault(): AcquisitionState | null {
    return null;
  }
  get(): AcquisitionState | null { return this.getRaw(); }
  set(state: AcquisitionState): boolean {
    return this.doAtomicWrite(state);
  }
  update(mutator: (state: AcquisitionState) => AcquisitionState): AcquisitionState | null {
    const current = this.get();
    if (!current) return null;
    const updated = mutator(current);
    return this.doAtomicWrite(updated) ? updated : null;
  }
}

class CampaignStore extends BaseFileStore<Campaign[]> {
  constructor() {
    super({ domain: 'ACQUISITION', fileName: ACQUISITION_CAMPAIGNS_FILE });
  }
  protected createDefault(): Campaign[] { return []; }
  getAll(): Campaign[] { return this.getRaw() ?? []; }
  get(id: string): Campaign | undefined {
    return this.getAll().find(c => c.id === id);
  }
  setAll(campaigns: Campaign[]): boolean {
    return this.doAtomicWrite(campaigns);
  }
  upsert(campaign: Campaign): boolean {
    const all = this.getAll();
    const idx = all.findIndex(c => c.id === campaign.id);
    if (idx >= 0) all[idx] = campaign;
    else all.push(campaign);
    return this.setAll(all);
  }
  delete(id: string): boolean {
    const all = this.getAll().filter(c => c.id !== id);
    return this.setAll(all);
  }
}

class CreativeStore extends BaseFileStore<CreativeVariant[]> {
  constructor() {
    super({ domain: 'ACQUISITION', fileName: ACQUISITION_CREATIVES_FILE });
  }
  protected createDefault(): CreativeVariant[] { return []; }
  getAll(): CreativeVariant[] { return this.getRaw() ?? []; }
  get(id: string): CreativeVariant | undefined {
    return this.getAll().find(c => c.id === id);
  }
  setAll(creatives: CreativeVariant[]): boolean {
    return this.doAtomicWrite(creatives);
  }
  upsert(creative: CreativeVariant): boolean {
    const all = this.getAll();
    const idx = all.findIndex(c => c.id === creative.id);
    if (idx >= 0) all[idx] = creative;
    else all.push(creative);
    return this.setAll(all);
  }
}

class AttributionStore extends BaseFileStore<AttributionSession[]> {
  constructor() {
    super({ domain: 'ACQUISITION', fileName: ACQUISITION_ATTRIBUTION_FILE });
  }
  protected createDefault(): AttributionSession[] { return []; }
  getAll(): AttributionSession[] { return this.getRaw() ?? []; }
  get(sessionId: string): AttributionSession | undefined {
    return this.getAll().find(s => s.sessionId === sessionId);
  }
  setAll(sessions: AttributionSession[]): boolean {
    return this.doAtomicWrite(sessions);
  }
  upsert(session: AttributionSession): boolean {
    const all = this.getAll();
    const idx = all.findIndex(s => s.sessionId === session.sessionId);
    if (idx >= 0) all[idx] = session;
    else {
      all.push(session);
      if (all.length > MAX_ATTRIBUTION_SESSIONS) {
        all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        all.splice(0, all.length - MAX_ATTRIBUTION_SESSIONS);
      }
    }
    return this.setAll(all);
  }
}

const stateStore = new AcquisitionStateStore();
const campaignStore = new CampaignStore();
const creativeStore = new CreativeStore();
const attributionStore = new AttributionStore();

function getDefaultState(): AcquisitionState {
  const now = new Date().toISOString();
  return {
    channels: [],
    totalAllocated: 0,
    totalSpent: 0,
    totalConversions: 0,
    totalRevenue: 0,
    lastAllocationAt: null,
    systemHealthy: true,
    floodProtectionUntil: null,
    createdAt: now,
    updatedAt: now,
  };
}

function getOrInitState(): AcquisitionState {
  let state = stateStore.get();
  if (!state) {
    state = getDefaultState();
    stateStore.set(state);
  }
  return state;
}

function saveState(state: AcquisitionState): void {
  state.updatedAt = new Date().toISOString();
  stateStore.set(state);
}

export function getChannel(id: string): Channel | undefined {
  return getOrInitState().channels.find(c => c.id === id);
}

export function getAllChannels(): Channel[] {
  return [...getOrInitState().channels];
}

export function registerChannel(
  platform: Channel['platform'],
  name: string,
  config?: Partial<Channel['config']>,
): Channel | null {
  const state = getOrInitState();
  if (state.channels.length >= MAX_CHANNELS) return null;
  if (state.channels.find(c => c.platform === platform)) return null;

  const now = new Date().toISOString();
  const isPaid = PAID_PLATFORMS.includes(platform);
  const channel: Channel = ChannelSchema.parse({
    id: generateChannelId(),
    type: isPaid ? 'paid' : 'organic',
    platform,
    name,
    status: 'pending_setup',
    config: { ...config },
    metrics: {},
    createdAt: now,
    updatedAt: now,
    lastRunAt: null,
  });

  state.channels.push(channel);
  saveState(state);
  return channel;
}

export function updateChannel(id: string, updates: Partial<Channel>): Channel | null {
  const state = getOrInitState();
  const idx = state.channels.findIndex(c => c.id === id);
  if (idx < 0) return null;

  const current = state.channels[idx];
  const updated = ChannelSchema.parse({
    ...current,
    ...updates,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  });
  state.channels[idx] = updated;
  saveState(state);
  return updated;
}

export function removeChannel(id: string): boolean {
  const state = getOrInitState();
  const idx = state.channels.findIndex(c => c.id === id);
  if (idx < 0) return false;
  state.channels.splice(idx, 1);
  saveState(state);
  return true;
}

export function getCampaign(id: string): Campaign | undefined {
  return campaignStore.get(id);
}

export function getAllCampaigns(channelId?: string): Campaign[] {
  const all = campaignStore.getAll();
  return channelId ? all.filter(c => c.channelId === channelId) : [...all];
}

export function createCampaign(
  channelId: string,
  name: string,
  dailyBudget?: number,
  totalBudget?: number,
): Campaign | null {
  const channel = getChannel(channelId);
  if (!channel) return null;

  const existing = campaignStore.getAll().filter(c => c.channelId === channelId);
  if (existing.length >= MAX_CAMPAIGNS_PER_CHANNEL) return null;

  const now = new Date().toISOString();
  const campaign: Campaign = CampaignSchema.parse({
    id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
    channelId,
    name,
    status: 'draft',
    creativeIds: [],
    budget: {
      daily: dailyBudget ?? channel.config.dailyBudget,
      total: totalBudget ?? (dailyBudget ?? channel.config.dailyBudget) * 30,
      spent: 0,
    },
    createdAt: now,
    updatedAt: now,
  });

  campaignStore.upsert(campaign);
  return campaign;
}

export function updateCampaign(id: string, updates: Partial<Campaign>): Campaign | null {
  const existing = campaignStore.get(id);
  if (!existing) return null;

  const updated = CampaignSchema.parse({
    ...existing,
    ...updates,
    id: existing.id,
    channelId: existing.channelId,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  });
  campaignStore.upsert(updated);
  return updated;
}

export function deleteCampaign(id: string): boolean {
  return campaignStore.delete(id);
}

export function getCreative(id: string): CreativeVariant | undefined {
  return creativeStore.get(id);
}

export function getCreativesByCampaign(campaignId: string): CreativeVariant[] {
  return creativeStore.getAll().filter(c => c.campaignId === campaignId);
}

export function createCreative(
  campaignId: string,
  headline: string,
  body: string,
  cta: string,
  imagePrompt?: string,
  psychologyTriggers?: string[],
): CreativeVariant {
  const now = new Date().toISOString();
  const creative: CreativeVariant = CreativeVariantSchema.parse({
    id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
    campaignId,
    headline,
    body,
    cta,
    imagePrompt: imagePrompt ?? '',
    status: 'draft',
    psychologyTriggers: psychologyTriggers ?? [],
    createdAt: now,
    updatedAt: now,
  });
  creativeStore.upsert(creative);
  return creative;
}

export function updateCreative(id: string, updates: Partial<CreativeVariant>): CreativeVariant | null {
  const existing = creativeStore.get(id);
  if (!existing) return null;

  const updated = CreativeVariantSchema.parse({
    ...existing,
    ...updates,
    id: existing.id,
    campaignId: existing.campaignId,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  });
  creativeStore.upsert(updated);
  return updated;
}

export function getAttributionSession(sessionId: string): AttributionSession | undefined {
  return attributionStore.get(sessionId);
}

export function getAllAttributionSessions(userId?: string): AttributionSession[] {
  const all = attributionStore.getAll();
  return userId ? all.filter(s => s.userId === userId) : [...all];
}

export function createAttributionSession(userId: string): AttributionSession {
  const now = new Date().toISOString();
  const session: AttributionSession = AttributionSessionSchema.parse({
    sessionId: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
    userId,
    touchpoints: [],
    convertedAt: null,
    revenue: null,
    attributionModel: 'linear',
    createdAt: now,
    updatedAt: now,
  });
  attributionStore.upsert(session);
  return session;
}

export function addTouchpoint(
  sessionId: string,
  channel: AttributionSession['touchpoints'][0]['channel'],
  campaignId: string,
  creativeId?: string,
  type?: AttributionSession['touchpoints'][0]['type'],
): AttributionSession | null {
  const session = attributionStore.get(sessionId);
  if (!session) return null;

  const tp = {
    channel,
    campaignId,
    creativeId: creativeId ?? '',
    timestamp: new Date().toISOString(),
    type: type ?? 'click',
  };

  const updated: AttributionSession = {
    ...session,
    touchpoints: [...session.touchpoints, tp].slice(-10),
    updatedAt: new Date().toISOString(),
  };
  attributionStore.upsert(updated);
  return updated;
}

export function recordConversion(
  sessionId: string,
  revenue: number,
): AttributionSession | null {
  const session = attributionStore.get(sessionId);
  if (!session) return null;

  const updated: AttributionSession = {
    ...session,
    convertedAt: new Date().toISOString(),
    revenue,
    updatedAt: new Date().toISOString(),
  };
  attributionStore.upsert(updated);
  return updated;
}

export function getHealth(): AcquisitionHealth {
  const state = getOrInitState();
  const config = getConfig();
  const now = Date.now();

  const activeChannels = state.channels.filter(c => c.status === 'active').length;
  const testingChannels = state.channels.filter(c => c.status === 'testing').length;
  const killedChannels = state.channels.filter(c => c.status === 'killed').length;
  const degradedChannels = state.channels.filter(c => c.status === 'paused').length;

  const lastAllocation = state.lastAllocationAt
    ? Math.floor((now - new Date(state.lastAllocationAt).getTime()) / 1000)
    : -1;
  const lastAllocationAge = lastAllocation < 0 ? 'never' :
    lastAllocation < 60 ? `${lastAllocation}s ago` :
    lastAllocation < 3600 ? `${Math.floor(lastAllocation / 60)}m ago` :
    `${Math.floor(lastAllocation / 3600)}h ago`;

  const isUnhealthy = lastAllocation > 3600;
  const isCritical = state.channels.length > 0 && activeChannels === 0 && !state.floodProtectionUntil;

  const todaySpend = state.channels.reduce((s, c) => s + c.metrics.last7DaySpend, 0);
  const todayConversions = state.channels.reduce((s, c) => s + c.metrics.last7DayConversions, 0);

  const platformsConnected = state.channels
    .filter(c => c.status !== 'pending_setup')
    .map(c => c.platform);
  const platformsDegraded = state.channels
    .filter(c => c.status === 'paused')
    .map(c => c.platform);

  return {
    status: isCritical ? 'critical' : isUnhealthy ? 'degraded' : 'ok',
    channels: {
      total: state.channels.length,
      active: activeChannels,
      testing: testingChannels,
      killed: killedChannels,
      degraded: degradedChannels,
    },
    lastAllocationAge,
    totalDailySpend: todaySpend,
    totalConversionsToday: todayConversions,
    platformsConnected,
    platformsDegraded,
    floodProtectionActive: !!(state.floodProtectionUntil && new Date(state.floodProtectionUntil).getTime() > now),
  };
}

export function seedChannels(): number {
  const state = getOrInitState();
  if (state.channels.length > 0) return 0;

  const seedData = getSeedChannels();
  let count = 0;
  for (const def of seedData) {
    const existing = state.channels.find(c => c.platform === def.platform);
    if (existing) continue;
    const now = new Date().toISOString();
    const isPaid = PAID_PLATFORMS.includes(def.platform);
    const channel: Channel = ChannelSchema.parse({
      id: generateChannelId(),
      type: isPaid ? 'paid' : 'organic',
      platform: def.platform,
      name: def.name,
      status: def.platform === 'referral' ? 'active' : 'pending_setup',
      config: {
        dailyBudget: PLATFORM_DEFAULT_BUDGETS[def.platform] ?? 0,
        targetCAC: def.targetCAC ?? 50000,
        targetROAS: def.targetROAS ?? 2.0,
        maxDailySpend: def.maxDailySpend ?? 100000,
      },
      metrics: {},
      createdAt: now,
      updatedAt: now,
      lastRunAt: null,
    });
    state.channels.push(channel);
    count++;
  }
  saveState(state);
  return count;
}

export function seedCampaignTemplates(): number {
  const existing = campaignStore.getAll();
  const templates = getAllCampaignTemplates();
  let count = 0;
  for (const tpl of templates) {
    const channel = getOrInitState().channels.find(c => c.platform === tpl.channelPlatform);
    if (!channel) continue;
    const alreadyExists = existing.find(c =>
      c.channelId === channel.id && c.name === tpl.name
    );
    if (alreadyExists) continue;
    const now = new Date().toISOString();
    const campaign: Campaign = CampaignSchema.parse({
      id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      channelId: channel.id,
      name: tpl.name,
      status: 'draft',
      creativeIds: [],
      budget: { daily: tpl.dailyBudget, total: tpl.totalBudget, spent: 0 },
      createdAt: now,
      updatedAt: now,
    });
    campaignStore.upsert(campaign);
    count++;
  }
  return count;
}

export function resetSystem(): boolean {
  stateStore.reset(true);
  const fresh = getDefaultState();
  return stateStore.set(fresh);
}

export function resetChannels(): boolean {
  const state = getOrInitState();
  state.channels = [];
  state.totalAllocated = 0;
  state.totalSpent = 0;
  state.totalConversions = 0;
  state.totalRevenue = 0;
  saveState(state);
  return true;
}

export function updateState(mutator: (state: AcquisitionState) => AcquisitionState): AcquisitionState | null {
  try {
    return stateStore.update(mutator);
  } catch {
    return null;
  }
}

export { stateStore, campaignStore, creativeStore, attributionStore };
