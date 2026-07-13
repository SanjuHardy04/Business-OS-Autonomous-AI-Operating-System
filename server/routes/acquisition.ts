import { Hono } from 'hono';
import { z } from 'zod';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import {
  getChannel, getAllChannels, registerChannel, updateChannel, removeChannel,
  getCampaign, getAllCampaigns, createCampaign, updateCampaign, deleteCampaign,
  getCreative, getCreativesByCampaign, createCreative, updateCreative,
  createAttributionSession, getAllAttributionSessions, addTouchpoint, recordConversion,
  getHealth, seedChannels, resetSystem, resetChannels,
} from '../acquisition/store';
import {
  allocateBudget, killUnderperformingChannels, launchCampaign,
  completeCampaign, killCampaign, analyzeCreativePerformance,
  generateCreativeVariants, processConversion, getAcquisitionScore,
  getChannelSummary, recordChannelMetrics, evaluateChannelPerformance,
} from '../acquisition/engine';
import { getConfig, updateConfig, resetConfig, AcquisitionConfigSchema } from '../acquisition/config';
import { ChannelPlatformEnum, CampaignStatusEnum, PsychologyTriggerEnum } from '../acquisition/types';

const app = new Hono();

const RegisterChannelSchema = z.object({
  platform: ChannelPlatformEnum,
  name: z.string().min(1).max(100),
  dailyBudget: z.number().int().min(0).optional(),
  targetCAC: z.number().int().min(1).optional(),
  targetROAS: z.number().min(0.1).max(100).optional(),
});

const UpdateChannelSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  status: z.enum(['active', 'paused', 'testing', 'killed', 'pending_setup']).optional(),
  dailyBudget: z.number().int().min(0).optional(),
  targetCAC: z.number().int().min(1).optional(),
  targetROAS: z.number().min(0.1).max(100).optional(),
});

const CreateCampaignSchema = z.object({
  channelId: z.string().min(1),
  name: z.string().min(1).max(200),
  dailyBudget: z.number().int().min(0).optional(),
  totalBudget: z.number().int().min(0).optional(),
});

const UpdateCampaignSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  status: CampaignStatusEnum.optional(),
  dailyBudget: z.number().int().min(0).optional(),
  totalBudget: z.number().int().min(0).optional(),
});

const CreateCreativeSchema = z.object({
  campaignId: z.string().min(1),
  headline: z.string().min(1).max(200),
  body: z.string().min(1).max(2000),
  cta: z.string().min(1).max(100),
  imagePrompt: z.string().max(500).optional(),
  psychologyTriggers: z.array(z.string()).optional(),
});

const AttributionSessionSchema = z.object({
  userId: z.string().min(1),
});

const AddTouchpointSchema = z.object({
  channel: ChannelPlatformEnum,
  campaignId: z.string().min(1),
  creativeId: z.string().optional(),
  type: z.enum(['impression', 'click', 'view', 'visit']).optional(),
});

const RecordConversionSchema = z.object({
  revenue: z.number().int().min(0),
});

const RecordMetricsSchema = z.object({
  channelId: z.string().min(1),
  spend: z.number().int().min(0),
  conversions: z.number().int().min(0),
  revenue: z.number().int().min(0),
  impressions: z.number().int().min(0),
  clicks: z.number().int().min(0),
});

const GenerateCreativeSchema = z.object({
  campaignId: z.string().min(1),
  baseHeadline: z.string().min(1).max(200),
  baseBody: z.string().min(1).max(2000),
  baseCta: z.string().min(1).max(100),
  imagePrompt: z.string().max(500).optional(),
  count: z.number().int().min(1).max(50).optional(),
});

app.get('/health', createHandler((c) => {
  const health = getHealth();
  return c.json(health);
}));

app.get('/', createHandler((c) => {
  const channels = getAllChannels();
  const campaigns = getAllCampaigns();
  const score = getAcquisitionScore();
  return c.json({
    channels: channels.length,
    campaigns: campaigns.length,
    acquisitionScore: score,
  });
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await validateBody(c, AcquisitionConfigSchema.partial());
  const updated = updateConfig(body);
  return c.json(updated);
}));

app.post('/config/reset', createHandler((c) => {
  const config = resetConfig();
  return c.json(config);
}));

app.get('/channels', createHandler((c) => {
  return c.json(getAllChannels());
}));

app.get('/channels/:id', createHandler((c) => {
  const id = c.req.param('id');
  const summary = getChannelSummary(id);
  if (!summary) throw ApiError.notFound('Channel not found');
  return c.json(summary);
}));

app.post('/channels', createHandler(async (c) => {
  const body = await validateBody(c, RegisterChannelSchema);
  const channel = registerChannel(body.platform, body.name, {
    dailyBudget: body.dailyBudget,
    targetCAC: body.targetCAC,
    targetROAS: body.targetROAS,
  });
  if (!channel) throw ApiError.conflict('Channel already exists or max channels reached');
  return c.json(channel, 201);
}));

app.put('/channels/:id', createHandler(async (c) => {
  const id = c.req.param('id');
  const body = await validateBody(c, UpdateChannelSchema);
  const updated = updateChannel(id, body);
  if (!updated) throw ApiError.notFound('Channel not found');
  return c.json(updated);
}));

app.delete('/channels/:id', createHandler((c) => {
  const id = c.req.param('id');
  const removed = removeChannel(id);
  if (!removed) throw ApiError.notFound('Channel not found');
  return c.json({ success: true, message: 'Channel removed' });
}));

app.post('/channels/:id/evaluate', createHandler((c) => {
  const id = c.req.param('id');
  const result = evaluateChannelPerformance(id);
  return c.json(result);
}));

app.get('/campaigns', createHandler((c) => {
  const channelId = c.req.query('channelId');
  return c.json(getAllCampaigns(channelId));
}));

app.get('/campaigns/:id', createHandler((c) => {
  const id = c.req.param('id');
  const campaign = getCampaign(id);
  if (!campaign) throw ApiError.notFound('Campaign not found');
  return c.json(campaign);
}));

app.post('/campaigns', createHandler(async (c) => {
  const body = await validateBody(c, CreateCampaignSchema);
  const campaign = createCampaign(body.channelId, body.name, body.dailyBudget, body.totalBudget);
  if (!campaign) throw ApiError.conflict('Campaign limit reached or channel not found');
  return c.json(campaign, 201);
}));

app.put('/campaigns/:id', createHandler(async (c) => {
  const id = c.req.param('id');
  const body = await validateBody(c, UpdateCampaignSchema);
  const updated = updateCampaign(id, body);
  if (!updated) throw ApiError.notFound('Campaign not found');
  return c.json(updated);
}));

app.delete('/campaigns/:id', createHandler((c) => {
  const id = c.req.param('id');
  const removed = deleteCampaign(id);
  if (!removed) throw ApiError.notFound('Campaign not found');
  return c.json({ success: true, message: 'Campaign deleted' });
}));

app.post('/campaigns/:id/launch', createHandler((c) => {
  const id = c.req.param('id');
  const campaign = launchCampaign(id);
  if (!campaign) throw ApiError.notFound('Campaign not found or cannot be launched');
  return c.json(campaign);
}));

app.post('/campaigns/:id/complete', createHandler((c) => {
  const id = c.req.param('id');
  const campaign = completeCampaign(id);
  if (!campaign) throw ApiError.notFound('Campaign not found');
  return c.json(campaign);
}));

app.post('/campaigns/:id/kill', createHandler((c) => {
  const id = c.req.param('id');
  const campaign = killCampaign(id);
  if (!campaign) throw ApiError.notFound('Campaign not found');
  return c.json(campaign);
}));

app.post('/campaigns/:id/analyze-creatives', createHandler((c) => {
  const id = c.req.param('id');
  const analysis = analyzeCreativePerformance(id);
  return c.json(analysis);
}));

app.get('/creatives', createHandler((c) => {
  const campaignId = c.req.query('campaignId');
  if (campaignId) return c.json(getCreativesByCampaign(campaignId));
  return c.json([]);
}));

app.get('/creatives/:id', createHandler((c) => {
  const id = c.req.param('id');
  const creative = getCreative(id);
  if (!creative) throw ApiError.notFound('Creative not found');
  return c.json(creative);
}));

app.post('/creatives', createHandler(async (c) => {
  const body = await validateBody(c, CreateCreativeSchema);
  const creative = createCreative(
    body.campaignId, body.headline, body.body, body.cta,
    body.imagePrompt, body.psychologyTriggers,
  );
  return c.json(creative, 201);
}));

app.put('/creatives/:id', createHandler(async (c) => {
  const id = c.req.param('id');
  const existing = getCreative(id);
  if (!existing) throw ApiError.notFound('Creative not found');
  const body = await validateBody(c, z.object({
    headline: z.string().min(1).max(200).optional(),
    body: z.string().min(1).max(2000).optional(),
    cta: z.string().min(1).max(100).optional(),
    status: z.enum(['draft', 'qa_passed', 'qa_rejected', 'live', 'winner', 'loser']).optional(),
    imagePrompt: z.string().max(500).optional(),
    psychologyTriggers: z.array(PsychologyTriggerEnum).optional(),
  }));
  const updated = updateCreative(id, body);
  return c.json(updated);
}));

app.post('/creatives/generate', createHandler(async (c) => {
  const body = await validateBody(c, GenerateCreativeSchema);
  const creatives = generateCreativeVariants(
    body.campaignId, body.baseHeadline, body.baseBody, body.baseCta,
    body.imagePrompt, body.count,
  );
  return c.json(creatives, 201);
}));

app.get('/attribution', createHandler((c) => {
  const userId = c.req.query('userId');
  return c.json(getAllAttributionSessions(userId));
}));

app.post('/attribution/session', createHandler(async (c) => {
  const body = await validateBody(c, AttributionSessionSchema);
  const session = createAttributionSession(body.userId);
  return c.json(session, 201);
}));

app.post('/attribution/:sessionId/touchpoint', createHandler(async (c) => {
  const sessionId = c.req.param('sessionId');
  const body = await validateBody(c, AddTouchpointSchema);
  const updated = addTouchpoint(
    sessionId, body.channel, body.campaignId,
    body.creativeId, body.type,
  );
  if (!updated) throw ApiError.notFound('Session not found');
  return c.json(updated);
}));

app.post('/attribution/:sessionId/convert', createHandler(async (c) => {
  const sessionId = c.req.param('sessionId');
  const body = await validateBody(c, RecordConversionSchema);
  const result = processConversion(
    sessionId, '', body.revenue, 'meta_ads', '',
  );
  if (!result.session) throw ApiError.notFound('Session not found');
  return c.json(result);
}));

app.post('/budget/allocate', createHandler((c) => {
  const result = allocateBudget();
  return c.json(result);
}));

app.post('/channels/purge', createHandler((c) => {
  const killed = killUnderperformingChannels();
  return c.json({ killed, count: killed.length });
}));

app.post('/metrics/record', createHandler(async (c) => {
  const body = await validateBody(c, RecordMetricsSchema);
  const updated = recordChannelMetrics(
    body.channelId, body.spend, body.conversions, body.revenue,
    body.impressions, body.clicks,
  );
  if (!updated) throw ApiError.notFound('Channel not found');
  return c.json(updated);
}));

app.post('/seed', createHandler((c) => {
  const channelCount = seedChannels();
  return c.json({ seeded: channelCount, message: `${channelCount} channels seeded` });
}));

app.post('/reset', createHandler((c) => {
  resetSystem();
  return c.json({ success: true, message: 'System reset' });
}));

app.post('/reset-channels', createHandler((c) => {
  resetChannels();
  return c.json({ success: true, message: 'Channels reset' });
}));

export default app;
