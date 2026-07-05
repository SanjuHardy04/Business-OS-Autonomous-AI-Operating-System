import { getState, addContentBrief } from './store';
import type { ContentBrief, Hook, ContentChannel, PsychologyFramework } from './types';
import { FRAMEWORK_LABELS } from './types';
function pickFramework(state: ReturnType<typeof getState>): PsychologyFramework {
  const active = state.config.activeFrameworks;
  return active[Math.floor(Math.random() * active.length)];
}

export function generateHooks(
  productName: string, painPoint: string, channel: ContentChannel,
  count: number = 5
): Hook[] {
  const state = getState();
  const frameworks = state.config.activeFrameworks;
  const hooks: Hook[] = [];

  const templates: Record<PsychologyFramework, string[]> = {
    cialdini: [
      `${painPoint}? You're not alone. Here's what 10,000 people did next.`,
      `Everyone's switching to ${productName}. Here's why.`,
      `Doctor recommended. Patient approved. ${productName} is the #1 choice.`,
      `Don't let ${painPoint} win. Start your transformation today.`,
      `Join 5,000+ people who already found relief with ${productName}.`,
    ],
    aida: [
      `Attention: ${painPoint}. Interest: There's a solution. Desire: ${productName}. Action: Tap here.`,
      `See this? It's the answer to ${painPoint}. Watch till the end.`,
      `Stop scrolling. This 15-second clip could change everything about ${painPoint}.`,
      `${painPoint} ruining your life? ${productName} fixes it in weeks, not years.`,
      `Look closely. This is the solution to ${painPoint} you've been waiting for.`,
    ],
    pas: [
      `Tired of ${painPoint}? We get it. Here's how ${productName} finally solves it.`,
      `${painPoint} keeps getting worse. Don't wait. ${productName} stops it today.`,
      `The struggle with ${painPoint} is real. But the solution is simple.`,
      `Why ${painPoint} feels hopeless — and why you're wrong.`,
      `That sinking feeling when ${painPoint} strikes? It doesn't have to be this way.`,
    ],
    bab: [
      `Before: ${painPoint}. After: freedom. Bridge: ${productName}.`,
      `Meet Sarah. She had ${painPoint} for 3 years. Then she found ${productName}.`,
      `Your life before ${productName} vs your life after. See the difference.`,
      `Struggling with ${painPoint} now? Imagine waking up without it in 30 days.`,
      `${painPoint} was my everyday reality. Now it's a distant memory.`,
    ],
    fab: [
      `${productName} uses AI-powered tracking. That means 3x better results for ${painPoint}.`,
      `Real-time monitoring. So you never have to worry about ${painPoint} again.`,
      `Personalized plans. Because your ${painPoint} journey is unique to you.`,
      `24/7 AI support. ${painPoint} doesn't take weekends off — neither do we.`,
      `Science-backed protocols. Results you can actually measure.`,
    ],
    loss_aversion: [
      `Every day you wait, ${painPoint} wins. Start now.`,
      `Don't let ${painPoint} steal another year of your life.`,
      `Your future self is begging you to start ${productName} today.`,
      `${painPoint} won't fix itself. But ${productName} will.`,
      `The regret of not starting is worse than the effort of changing.`,
    ],
    nlp: [
      `What if ${painPoint} was the best thing that ever happened to you?`,
      `Imagine a world where ${painPoint} doesn't exist. Now make it real.`,
      `Your brain thinks ${painPoint} is permanent. It's not. Here's the reframe.`,
      `Change the story you tell yourself about ${painPoint}.`,
      `The one belief keeping you stuck with ${painPoint} — and how to flip it.`,
    ],
    four_ps: [
      `Picture yourself free from ${painPoint}. ${productName} promises to get you there.`,
      `Picture your life after ${painPoint}. Here's proof it works. Now take action.`,
      `${painPoint} ends today. We promise. You'll see results in 2 weeks.`,
      `Imagine confidence without ${painPoint}. ${productName} delivers. Start now.`,
      `Picture waking up without ${painPoint}. It's closer than you think.`,
    ],
    storytelling: [
      `My ${painPoint} was destroying me. Then I found something that changed everything.`,
      `I hit rock bottom with ${painPoint}. This is how I climbed back up.`,
      `The moment I realized ${painPoint} wasn't my fault — and what I did next.`,
      `My doctor looked me in the eye and said: "Try ${productName}". So I did.`,
      `I was embarrassed by ${painPoint}. Now I talk about it to help others.`,
    ],
  };

  for (let i = 0; i < count; i++) {
    const framework = frameworks[i % frameworks.length];
    const tpl = templates[framework];
    const text = tpl[i % tpl.length];

    hooks.push({
      text,
      framework,
      trigger: `${framework} psychology trigger`,
      channel,
      score: Math.floor(Math.random() * 5) + 5,
    });
  }

  return hooks;
}

export function generateContentBrief(
  productName: string,
  targetAudience: string,
  goal: string,
  channel: ContentChannel
): ContentBrief {
  const state = getState();
  const config = state.config;
  const painPoint = config.keyPainPoints[Math.floor(Math.random() * config.keyPainPoints.length)] || 'struggling with results';
  const hooks = generateHooks(productName, painPoint, channel, config.hooksPerGeneration);

  const framework = pickFramework(state);
  const bodyTemplate = `Using the ${FRAMEWORK_LABELS[framework]} framework, create content that addresses "${painPoint}" for ${targetAudience}. Goal: ${goal}.`;

  const brief: ContentBrief = {
    id: crypto.randomUUID(),
    channel,
    targetAudience,
    goal,
    hooks,
    bodyTemplate,
    cta: `Start your journey with ${productName} today`,
    visualDirection: getVisualDirection(channel, config.brandTone),
    psychologyNotes: `Primary framework: ${FRAMEWORK_LABELS[framework]}. Tone: ${config.brandTone}.`,
    createdAt: new Date().toISOString(),
  };

  addContentBrief(brief);
  return brief;
}

function getVisualDirection(channel: ContentChannel, tone: string): string {
  const dirs: Record<ContentChannel, string[]> = {
    instagram_reel: ['Fast cuts, text overlays, before/after transitions', 'Talking head with captions, trending audio'],
    instagram_post: ['Clean product shot with quote overlay', 'Carousel with tips, last slide CTA'],
    instagram_story: ['Vertical full-screen, poll sticker, countdown', 'Quick tip with swipe-up CTA'],
    facebook_ad: ['Split screen: problem vs solution', 'Testimonial format with results graph'],
    tiktok: ['Trending transition hook, green screen effect', 'POV format with text-to-speech'],
    blog_post: ['Featured image with gradient overlay', 'Info-graphic sections, pull-quote highlights'],
    email: ['Minimalist product hero + CTA button', 'Social proof header with results stat'],
    landing_page: ['Hero section with result stat + CTA', 'Trust bar (logos) + benefit grid + testimonial'],
  };
  const options = dirs[channel] || dirs.landing_page;
  return options[Math.floor(Math.random() * options.length)];
}
