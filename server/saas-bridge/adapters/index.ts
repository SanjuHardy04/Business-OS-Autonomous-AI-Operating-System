import { SlackAdapter } from './slack';
import { GitHubAdapter } from './github';
import { GmailAdapter } from './gmail';
import type { SaaSGateway } from '../engine';

export function registerSeedAdapters(gateway: SaaSGateway): void {
  gateway.registerAdapter(new SlackAdapter());
  gateway.registerAdapter(new GitHubAdapter());
  gateway.registerAdapter(new GmailAdapter());
}

export { SlackAdapter } from './slack';
export { GitHubAdapter } from './github';
export { GmailAdapter } from './gmail';
