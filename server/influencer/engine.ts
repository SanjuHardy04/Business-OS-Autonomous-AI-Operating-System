import { getState, addPendingVideo, completeVideo, updateInfluencer } from './store';
import type { VideoGenerationRequest, VideoGenerationResult } from './types';

const HIGGSFIELD_API_URL = 'https://api.higgsfield.ai/v1';

export function getHiggsfieldApiEndpoint(config: { connectionMethod: string; apiKey?: string }): string | null {
  if (config.connectionMethod === 'api_key' && config.apiKey) {
    return HIGGSFIELD_API_URL;
  }
  return null;
}

export function estimateCost(duration: number): number {
  return Math.round(duration * 0.05 * 100) / 100;
}

export function validateRequest(req: VideoGenerationRequest): string | null {
  if (!req.characterId) return 'Character ID is required';
  if (!req.script || req.script.trim().length === 0) return 'Script is required';
  if (req.duration < 5) return 'Minimum duration is 5 seconds';
  if (req.duration > 120) return 'Maximum duration is 120 seconds';
  return null;
}

export async function requestVideoGeneration(req: VideoGenerationRequest): Promise<VideoGenerationResult> {
  const validationError = validateRequest(req);
  if (validationError) {
    return { videoUrl: '', characterId: req.characterId, status: 'failed', duration: req.duration, cost: 0, error: validationError };
  }

  addPendingVideo();
  updateInfluencer(req.characterId, { status: 'creating' });

  const state = getState();
  const connected = state.config.status === 'connected';

  if (!connected) {
    completeVideo(0);
    updateInfluencer(req.characterId, { status: 'active' });
    return {
      videoUrl: '',
      characterId: req.characterId,
      status: 'failed',
      duration: req.duration,
      cost: 0,
      error: 'Higgsfield not connected. Go to Settings > Connections to connect.',
    };
  }

  try {
    const endpoint = getHiggsfieldApiEndpoint(state.config);
    if (!endpoint) {
      completeVideo(0);
      updateInfluencer(req.characterId, { status: 'active' });
      return { videoUrl: '', characterId: req.characterId, status: 'failed', duration: req.duration, cost: 0, error: 'No API endpoint configured' };
    }

    const estimatedCost = estimateCost(req.duration);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);
    const response = await fetch(`${endpoint}/generate`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.config.apiKey}`,
      },
      body: JSON.stringify({
        character_id: req.characterId,
        script: req.script,
        duration: req.duration,
        background: req.background || undefined,
        format: req.format,
      }),
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Unknown error');
      completeVideo(estimatedCost);
      updateInfluencer(req.characterId, { status: 'active' });
      return { videoUrl: '', characterId: req.characterId, status: 'failed', duration: req.duration, cost: estimatedCost, error: `Higgsfield API error: ${response.status} ${errText}` };
    }

    const result = await response.json() as { video_url?: string; status?: string };
    completeVideo(estimatedCost);
    updateInfluencer(req.characterId, { status: 'active' });

    return {
      videoUrl: result.video_url || '',
      characterId: req.characterId,
      status: result.status === 'completed' ? 'completed' : 'processing',
      duration: req.duration,
      cost: estimatedCost,
    };
  } catch (err) {
    completeVideo(0);
    updateInfluencer(req.characterId, { status: 'active' });
    return { videoUrl: '', characterId: req.characterId, status: 'failed', duration: req.duration, cost: 0, error: `Generation failed: ${err instanceof Error ? err.message : 'Unknown'}` };
  }
}
