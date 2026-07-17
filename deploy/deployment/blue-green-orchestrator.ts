import { BlueGreenDeployer, type BlueGreenConfig, type StackLabel } from './blue-green';
import { $ } from 'bun';

export interface OrchestratorOptions {
  image: string;
  env: string;
  namespace?: string;
  serviceName?: string;
  action: 'deploy' | 'rollback' | 'cleanup' | 'status';
}

export class BlueGreenOrchestrator {
  private deployer: BlueGreenDeployer;
  private opts: OrchestratorOptions;
  private namespace: string;
  private serviceName: string;

  constructor(opts: OrchestratorOptions) {
    const config: BlueGreenConfig = {
      shadowRequestCount: 5,
      switchTimeoutMs: 120000,
      cooldownMs: 300000,
      maxShadowRetries: 3,
      healthCheckIntervalMs: 5000,
      stack: { minInstances: 1, maxInstances: 5, healthCheckPath: '/health', healthCheckPort: 3001, startupTimeoutMs: 60000 },
    };
    this.deployer = new BlueGreenDeployer(config);
    this.opts = opts;
    this.namespace = opts.namespace ?? 'aethos-business-os';
    this.serviceName = opts.serviceName ?? 'business-os';
  }

  async run(): Promise<void> {
    switch (this.opts.action) {
      case 'deploy':
        await this.orchestrateDeploy();
        break;
      case 'rollback':
        await this.orchestrateRollback();
        break;
      case 'cleanup':
        await this.orchestrateCleanup();
        break;
      case 'status':
        await this.showStatus();
        break;
    }
  }

  private async orchestrateDeploy(): Promise<void> {
    const activeTrack = await this.resolveActiveTrack();
    const newTrack: StackLabel = activeTrack === 'blue' ? 'green' : 'blue';
    const version = this.opts.image;

    console.log(`[blue-green] Active: ${activeTrack}, deploying to: ${newTrack} (${version})`);

    const state = await this.readState();
    if (state.lastVersion === version) {
      console.log(`[blue-green] Version ${version} already deployed — switching traffic`);
      this.deployer.init(activeTrack);
      this.deployer.deployNew(version);
      this.deployer.markHealthy(newTrack);
      await this.switchService(newTrack);
      await this.cleanupOldStack(activeTrack);
      return;
    }

    this.deployer.init(activeTrack);
    this.deployer.deployNew(version);

    console.log(`[blue-green] Deploying ${version} to ${newTrack}...`);
    await this.deployImage(newTrack, version);

    console.log(`[blue-green] Running health checks for ${newTrack}...`);
    const healthy = await this.waitForHealth(newTrack);
    if (!healthy) {
      this.deployer.markFailed(newTrack, `Health check failed for ${newTrack}`);
      console.error(`[blue-green] Health check failed for ${newTrack}`);
      process.exit(1);
    }

    this.deployer.markHealthy(newTrack);

    console.log(`[blue-green] Running shadow tests...`);
    const shadowOk = await this.runShadowTests(newTrack);
    if (!shadowOk) {
      this.deployer.markFailed(newTrack, 'Shadow tests failed');
      console.error(`[blue-green] Shadow tests failed — aborting switch`);
      await this.deployImage(activeTrack, state.lastVersion);
      process.exit(1);
    }
    this.deployer.recordShadowResult(true, 0);

    console.log(`[blue-green] Switching traffic to ${newTrack}...`);
    await this.switchService(newTrack);

    console.log(`[blue-green] Post-switch health check...`);
    const postOk = await this.waitForHealth(newTrack, 10);
    if (!postOk) {
      console.error(`[blue-green] Post-switch health check failed — rolling back`);
      await this.switchService(activeTrack);
      process.exit(1);
    }

    await this.saveState({ activeTrack: newTrack, lastVersion: version, previousTrack: activeTrack });
    console.log(`[blue-green] Deploy complete. Active: ${newTrack}, version: ${version}`);
  }

  private async orchestrateRollback(): Promise<void> {
    const state = await this.readState();
    if (!state.previousTrack) {
      console.error('[blue-green] No previous track to rollback to');
      process.exit(1);
    }
    const prevTrack: StackLabel = state.previousTrack as StackLabel;
    console.log(`[blue-green] Rolling back from ${state.activeTrack} to ${prevTrack}...`);
    await this.switchService(prevTrack);
    await this.saveState({
      activeTrack: prevTrack, lastVersion: state.lastVersion, previousTrack: null,
    });
    console.log(`[blue-green] Rollback complete. Active: ${state.previousTrack}`);
  }

  private async orchestrateCleanup(): Promise<void> {
    const state = await this.readState();
    const inactiveTrack: StackLabel = state.activeTrack === 'blue' ? 'green' : 'blue';
    const deployName = `business-os-${inactiveTrack}`;
    console.log(`[blue-green] Cleaning up ${deployName}...`);
    try {
      const result = await $`kubectl delete deployment ${deployName} -n ${this.namespace} --ignore-not-found`.text();
      console.log(result);
    } catch (e) {
      console.error(`[blue-green] Cleanup warning:`, e);
    }
    await this.saveState({ ...state, previousTrack: null });
    console.log(`[blue-green] Cleanup complete`);
  }

  private async showStatus(): Promise<void> {
    const state = await this.readState();
    const deployBlue = await $`kubectl get deployment business-os-blue -n ${this.namespace} -o json`.json().catch(() => null);
    const deployGreen = await $`kubectl get deployment business-os-green -n ${this.namespace} -o json`.json().catch(() => null);
    console.log(JSON.stringify({
      state,
      blue: deployBlue ? { replicas: deployBlue.status?.replicas, ready: deployBlue.status?.readyReplicas, image: this.extractImage(deployBlue) } : null,
      green: deployGreen ? { replicas: deployGreen.status?.replicas, ready: deployGreen.status?.readyReplicas, image: this.extractImage(deployGreen) } : null,
    }, null, 2));
  }

  private async resolveActiveTrack(): Promise<StackLabel> {
    const svc = await $`kubectl get service ${this.serviceName} -n ${this.namespace} -o json`.json().catch(() => null);
    if (svc?.spec?.selector?.track) {
      return svc.spec.selector.track;
    }
    const state = await this.readState();
    return (state.activeTrack as StackLabel) ?? 'blue';
  }

  private async deployImage(track: StackLabel, image: string): Promise<void> {
    const deployName = `business-os-${track}`;
    const result = await $`kubectl set image deployment/${deployName} business-os=${image} -n ${this.namespace}`.text().catch(async () => {
      return $`kubectl apply -f deploy/k8s/deployment-${track}.yaml -n ${this.namespace}`.text();
    });
    console.log(result);
  }

  private async waitForHealth(track: StackLabel, maxRetries = 30): Promise<boolean> {
    const deployName = `business-os-${track}`;
    for (let i = 0; i < maxRetries; i++) {
      const ready = await $`kubectl get deployment ${deployName} -n ${this.namespace} -o jsonpath='{.status.readyReplicas}'`.text().catch(() => '0');
      if (ready === '1' || ready === '2' || ready === '3' || ready === '4' || ready === '5') {
        return true;
      }
      const failed = await $`kubectl get pods -n ${this.namespace} -l track=${track} -o jsonpath='{.items[?(@.status.phase=="Failed")].metadata.name}'`.text().catch(() => '');
      if (failed) {
        return false;
      }
      await sleep(2000);
    }
    return false;
  }

  private async runShadowTests(track: StackLabel): Promise<boolean> {
    const svcUrl = `http://business-os-${track}.${this.namespace}:3001`;
    for (let i = 0; i < this.deployer['config'].shadowRequestCount; i++) {
      const ok = await fetch(`${svcUrl}/health`).then(r => r.ok).catch(() => false);
      this.deployer.recordShadowResult(ok, 0);
      if (!ok) return false;
      await sleep(500);
    }
    return true;
  }

  private async switchService(track: StackLabel): Promise<void> {
    const patch = JSON.stringify({ spec: { selector: { 'app.kubernetes.io/name': 'business-os', track } } });
    await $`kubectl patch service ${this.serviceName} -n ${this.namespace} --patch ${patch}`.text();
    console.log(`[blue-green] Service switched to track: ${track}`);
  }

  private async cleanupOldStack(previousTrack: StackLabel): Promise<void> {
    const deployName = `business-os-${previousTrack}`;
    await $`kubectl delete deployment ${deployName} -n ${this.namespace} --ignore-not-found`.text();
    console.log(`[blue-green] Cleaned up old stack: ${deployName}`);
  }

  private async readState(): Promise<{ activeTrack: string; lastVersion: string; previousTrack: string | null }> {
    const cm = await $`kubectl get configmap business-os-deploy-state -n ${this.namespace} -o json`.json().catch(() => null);
    if (cm?.data?.state) {
      return JSON.parse(cm.data.state);
    }
    return { activeTrack: 'blue', lastVersion: 'initial', previousTrack: null };
  }

  private async saveState(state: { activeTrack: string; lastVersion: string; previousTrack: string | null }): Promise<void> {
    const data = JSON.stringify(state);
    const labels = '{"app.kubernetes.io/name":"business-os","app.kubernetes.io/part-of":"business-os"}';
    const existing = await $`kubectl get configmap business-os-deploy-state -n ${this.namespace}`.text().catch(() => null);
    if (existing) {
      await $`kubectl patch configmap business-os-deploy-state -n ${this.namespace} --patch ${JSON.stringify({ data: { state: data } })}`.text();
    } else {
      await $`kubectl create configmap business-os-deploy-state -n ${this.namespace} --from-literal state=${data} --dry-run=client -o yaml`.text();
      await $`kubectl apply -n ${this.namespace} -f -`.text();
    }
  }

  private extractImage(deploy: any): string {
    return deploy?.spec?.template?.spec?.containers?.[0]?.image ?? 'unknown';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const orchestrator = new BlueGreenOrchestrator({
    image: args.image ?? 'ghcr.io/aethos/business-os:latest',
    env: args.env ?? 'production',
    action: (args.action as OrchestratorOptions['action']) ?? 'deploy',
    namespace: args.namespace,
  });
  await orchestrator.run();
}

function parseArgs(argv: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      result[key] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : 'true';
      if (result[key] !== 'true') i++;
    }
  }
  return result;
}

if (require.main === module) {
  main().catch(e => { console.error(e); process.exit(1); });
}
