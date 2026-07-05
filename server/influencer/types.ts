import { z } from 'zod';

export const ConnectionMethodEnum = z.enum(['api_key', 'mcp']);
export type ConnectionMethod = z.infer<typeof ConnectionMethodEnum>;

export const InfluencerProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  niche: z.string(),
  avatarStyle: z.string(),
  contentAngle: z.string(),
  personality: z.string(),
  higgsfieldCharacterId: z.string().optional(),
  higgsfieldVoiceId: z.string().optional(),
  instagramAccount: z.string().optional(),
  status: z.enum(['active', 'paused', 'creating']).default('active'),
  createdAt: z.string(),
});

export const InfluencerConfigSchema = z.object({
  connectionMethod: ConnectionMethodEnum.default('api_key'),
  apiKey: z.string().optional(),
  mcpCommand: z.string().optional(),
  mcpPath: z.string().optional(),
  accountCount: z.number().default(25),
  postsPerDay: z.number().default(2),
  platform: z.enum(['instagram', 'tiktok', 'both']).default('instagram'),
  contentRatio: z.object({
    educational: z.number().default(40),
    testimonial: z.number().default(30),
    humor: z.number().default(20),
    promotional: z.number().default(10),
  }).default(() => ({ educational: 40, testimonial: 30, humor: 20, promotional: 10 })),
  status: z.enum(['connected', 'disconnected', 'error']).default('disconnected'),
});

export const VideoGenerationRequestSchema = z.object({
  characterId: z.string(),
  script: z.string(),
  format: z.enum(['instagram_reel', 'tiktok', 'facebook_ad', 'youtube_short']).default('instagram_reel'),
  duration: z.number().default(15),
  background: z.string().optional(),
});

export const VideoGenerationResultSchema = z.object({
  videoUrl: z.string(),
  characterId: z.string(),
  status: z.enum(['completed', 'processing', 'failed']),
  duration: z.number(),
  cost: z.number(),
  error: z.string().optional(),
});

export const InfluencerStateSchema = z.object({
  config: InfluencerConfigSchema,
  influencers: z.array(InfluencerProfileSchema),
  pendingVideos: z.number().default(0),
  totalVideosGenerated: z.number().default(0),
  totalCost: z.number().default(0),
  updatedAt: z.string(),
});

export type InfluencerProfile = z.infer<typeof InfluencerProfileSchema>;
export type InfluencerConfig = z.infer<typeof InfluencerConfigSchema>;
export type VideoGenerationRequest = z.infer<typeof VideoGenerationRequestSchema>;
export type VideoGenerationResult = z.infer<typeof VideoGenerationResultSchema>;
export type InfluencerState = z.infer<typeof InfluencerStateSchema>;
