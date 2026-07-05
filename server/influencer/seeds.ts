import type { InfluencerProfile, InfluencerConfig } from './types';

export function createDefaultConfig(): InfluencerConfig {
  return {
    connectionMethod: 'api_key',
    accountCount: 25,
    postsPerDay: 2,
    platform: 'instagram',
    contentRatio: { educational: 40, testimonial: 30, humor: 20, promotional: 10 },
    status: 'disconnected',
  };
}

export function createDefaultInfluencers(): InfluencerProfile[] {
  return [
    { id: 'inf-01', name: 'Aria Chen', niche: 'Health & Wellness', avatarStyle: 'Professional Millennial', contentAngle: 'GLP-1 journey + science breakdowns', personality: 'Warm, trustworthy, detailed', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-02', name: 'Marcus Webb', niche: 'Biohacking', avatarStyle: 'Scientist Aesthetic', contentAngle: 'Peak performance through GLP-1 optimization', personality: 'Intense, data-driven, no-BS', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-03', name: 'Sophia Reyes', niche: 'Weight Loss Motivation', avatarStyle: 'Fitness Influencer', contentAngle: 'Before/after transformation storytelling', personality: 'Relatable, emotional, inspiring', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-04', name: 'James Tanaka', niche: 'Men\'s Health', avatarStyle: 'Everyday Dad', contentAngle: 'How GLP-1 changed my life as a dad', personality: 'Humble, humorous, real', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-05', name: 'Priya Kapoor', niche: 'Holistic Health', avatarStyle: 'Natural Wellness', contentAngle: 'Balancing GLP-1 with natural remedies', personality: 'Calm, holistic, balanced', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-06', name: 'DJ Rockwell', niche: 'Urban Health', avatarStyle: 'Hip Hop Aesthetic', contentAngle: 'Health is wealth — GLP-1 for the culture', personality: 'Energetic, street-smart, motivational', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-07', name: 'Emma Frost', niche: 'Medical Professional', avatarStyle: 'Doctor White Coat', contentAngle: 'Clinical evidence behind GLP-1', personality: 'Authoritative, precise, reassuring', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-08', name: 'Carlos Mendez', niche: 'Fitness Coaching', avatarStyle: 'Personal Trainer', contentAngle: 'Exercise + GLP-1 = maximum results', personality: 'Pushy, enthusiastic, results-focused', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-09', name: 'Lisa Park', niche: 'Mom Life', avatarStyle: 'Busy Mom', contentAngle: 'Managing motherhood with GLP-1 support', personality: 'Caring, busy, practical', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-10', name: 'Tom O\'Brien', niche: 'Over 50 Health', avatarStyle: 'Retiree Active', contentAngle: 'Age is just a number — GLP-1 at 60', personality: 'Wise, optimistic, seasoned', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-11', name: 'Nadia Volkov', niche: 'Luxury Lifestyle', avatarStyle: 'High-End Fashion', contentAngle: 'Premium wellness for the elite', personality: 'Exclusive, aspirational, polished', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-12', name: 'Kai Williams', niche: 'Mental Health', avatarStyle: 'Therapist Casual', contentAngle: 'The psychological side of weight transformation', personality: 'Empathetic, thoughtful, gentle', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-13', name: 'Rosa Silva', niche: 'Latin Health', avatarStyle: 'Latina Influencer', contentAngle: 'Salud y bienestar con GLP-1 (bilingual)', personality: 'Passionate, family-oriented, warm', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-14', name: 'Aisha Okafor', niche: 'Natural Hair & Body', avatarStyle: 'Naturalista', contentAngle: 'Black women\'s health journey with GLP-1', personality: 'Authentic, community-driven, uplifting', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-15', name: 'Viktor Petrov', niche: 'Tech Bro Wellness', avatarStyle: 'Startup Founder', contentAngle: 'Bio-optimization for founders', personality: 'Analytical, efficient, no-nonsense', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-16', name: 'Maya Goldstein', niche: 'Food & Nutrition', avatarStyle: 'Nutritionist Kitchen', contentAngle: 'What to eat while on GLP-1', personality: 'Creative, foodie, educational', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-17', name: 'Tyrone Jackson', niche: 'Streetwear & Health', avatarStyle: 'Streetwear Cool', contentAngle: 'Style + substance — the GLP-1 glow up', personality: 'Cool, confident, visual', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-18', name: 'Hannah Lee', niche: 'Travel & Wellness', avatarStyle: 'Digital Nomad', contentAngle: 'Staying healthy on the road with GLP-1', personality: 'Adventurous, free-spirited, relatable', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-19', name: 'Omar Hassan', niche: 'Islamic Health', avatarStyle: 'Modern Muslim', contentAngle: 'Halal wellness — GLP-1 compatible lifestyle', personality: 'Faithful, respectful, informative', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-20', name: 'Bella Torres', niche: 'Post-Pregnancy', avatarStyle: 'New Mom', contentAngle: 'Getting your body back after baby', personality: 'Vulnerable, supportive, real', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-21', name: 'Ryan Cooper', niche: 'Extreme Fitness', avatarStyle: 'Athlete Build', contentAngle: 'Competitive edge through GLP-1 science', personality: 'Competitive, disciplined, extreme', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-22', name: 'Suki Tanaka', niche: 'Skincare & Beauty', avatarStyle: 'Beauty Guru', contentAngle: 'How weight loss changes your face (GLP-1 edition)', personality: 'Glamorous, detailed, honest', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-23', name: 'Frankie De Luca', niche: 'Italian Living', avatarStyle: 'Chef Aesthetic', contentAngle: 'Mediterranean diet meets GLP-1', personality: 'Passionate about food, joyful, family', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-24', name: 'Zara Ahmed', niche: 'South Asian Health', avatarStyle: 'Desi Modern', contentAngle: 'GLP-1 for the South Asian community (higher diabetes risk)', personality: 'Culturally aware, educational, warm', status: 'active', createdAt: new Date().toISOString() },
    { id: 'inf-25', name: 'Coach Mitchell', niche: 'Accountability Coaching', avatarStyle: 'Life Coach', contentAngle: 'Daily GLP-1 accountability + mindset', personality: 'Motivational, structured, energetic', status: 'active', createdAt: new Date().toISOString() },
  ];
}
