import { z } from 'zod';

export const PsychologyFrameworkEnum = z.enum([
  'cialdini', 'aida', 'pas', 'bab', 'fab',
  'loss_aversion', 'nlp', 'four_ps', 'storytelling',
]);
export type PsychologyFramework = z.infer<typeof PsychologyFrameworkEnum>;

export const BrandToneEnum = z.enum([
  'professional', 'casual', 'urgent', 'luxury', 'friendly', 'authoritative', 'empathetic',
]);
export type BrandTone = z.infer<typeof BrandToneEnum>;

export const ContentChannelEnum = z.enum([
  'instagram_reel', 'instagram_post', 'instagram_story',
  'facebook_ad', 'tiktok', 'blog_post', 'email', 'landing_page',
]);
export type ContentChannel = z.infer<typeof ContentChannelEnum>;

export const PsycheConfigSchema = z.object({
  activeFrameworks: z.array(PsychologyFrameworkEnum).default(['cialdini', 'aida', 'pas']),
  brandTone: BrandToneEnum.default('professional'),
  targetAudience: z.string().default(''),
  keyPainPoints: z.array(z.string()).default([]),
  hooksPerGeneration: z.number().default(10),
  maxHookLength: z.number().default(60),
});

export const HookSchema = z.object({
  text: z.string(),
  framework: PsychologyFrameworkEnum,
  trigger: z.string(),
  channel: ContentChannelEnum,
  score: z.number().min(0).max(10).default(5),
});

export const ContentBriefSchema = z.object({
  id: z.string(),
  channel: ContentChannelEnum,
  targetAudience: z.string(),
  goal: z.string(),
  hooks: z.array(HookSchema),
  bodyTemplate: z.string(),
  cta: z.string(),
  visualDirection: z.string(),
  psychologyNotes: z.string(),
  createdAt: z.string(),
});

export const PsycheStateSchema = z.object({
  config: PsycheConfigSchema,
  contentHistory: z.array(ContentBriefSchema),
  updatedAt: z.string(),
});

export type PsycheConfig = z.infer<typeof PsycheConfigSchema>;
export type Hook = z.infer<typeof HookSchema>;
export type ContentBrief = z.infer<typeof ContentBriefSchema>;
export type PsycheState = z.infer<typeof PsycheStateSchema>;

export const FRAMEWORK_LABELS: Record<PsychologyFramework, string> = {
  cialdini: 'Cialdini (Reciprocity, Scarcity, Authority, Consistency, Liking, Social Proof)',
  aida: 'AIDA (Attention → Interest → Desire → Action)',
  pas: 'PAS (Problem → Agitate → Solve)',
  bab: 'BAB (Before → After → Bridge)',
  fab: 'FAB (Features → Advantages → Benefits)',
  loss_aversion: 'Loss Aversion (fear of losing > desire to gain)',
  nlp: 'NLP (Neuro-Linguistic Programming patterns)',
  four_ps: '4Ps (Picture → Promise → Prove → Push)',
  storytelling: 'Storytelling (Hero → Struggle → Solution)',
};

export const CHANNEL_LABELS: Record<ContentChannel, string> = {
  instagram_reel: 'Instagram Reel',
  instagram_post: 'Instagram Post',
  instagram_story: 'Instagram Story',
  facebook_ad: 'Facebook Ad',
  tiktok: 'TikTok',
  blog_post: 'Blog Post',
  email: 'Email Sequence',
  landing_page: 'Landing Page',
};
