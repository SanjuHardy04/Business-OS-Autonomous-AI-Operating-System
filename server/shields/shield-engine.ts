import { createHash } from 'crypto';
import { SealState, type ShieldToken, type ModuleSnapshot } from './shield-types';

interface SealStateData {
  state: SealState;
  token: ShieldToken | null;
  snapshots: ModuleSnapshot[];
}

export class ShieldEngine {
  private static instance: ShieldEngine | null = null;
  private sealState: SealStateData;

  private constructor() {
    this.sealState = { state: SealState.Unsealed, token: null, snapshots: [] };
  }

  static getInstance(): ShieldEngine {
    if (!ShieldEngine.instance) {
      ShieldEngine.instance = new ShieldEngine();
    }
    return ShieldEngine.instance;
  }

  static resetForTest(): void {
    ShieldEngine.instance = null;
  }

  computeHash(snapshots: ModuleSnapshot[]): string {
    const sorted = [...snapshots].sort((a, b) => a.moduleName.localeCompare(b.moduleName));
    return createHash('sha256').update(JSON.stringify(sorted)).digest('hex');
  }

  seal(snapshots: ModuleSnapshot[], sealedBy: string): ShieldToken {
    const hash = this.computeHash(snapshots);
    const token: ShieldToken = {
      hash,
      timestamp: Date.now(),
      sealedBy,
      modules: [...snapshots].sort((a, b) => a.moduleName.localeCompare(b.moduleName)).map(s => s.moduleName),
    };
    this.sealState = {
      state: SealState.Sealed,
      token,
      snapshots: structuredClone(snapshots),
    };
    return token;
  }

  verifySeal(currentSnapshots?: ModuleSnapshot[]): { intact: boolean; state: SealState } {
    if (this.sealState.state !== SealState.Sealed || !this.sealState.token) {
      return { intact: true, state: this.sealState.state };
    }
    const snapshotsToCheck = currentSnapshots ?? this.sealState.snapshots;
    const currentHash = this.computeHash(snapshotsToCheck);
    const intact = currentHash === this.sealState.token.hash;
    if (!intact) {
      this.sealState.state = SealState.Broken;
    }
    return { intact, state: this.sealState.state };
  }

  unseal(callerId: string): void {
    this.sealState = { state: SealState.Unsealed, token: null, snapshots: [] };
  }

  checkSeal(): void {
    if (this.sealState.state === SealState.Sealed) {
      const err = new Error('SHIELD_ACTIVE: Cannot mutate while shield is sealed');
      (err as any).code = 'SHIELD_ACTIVE';
      (err as any).timestamp = Date.now();
      throw err;
    }
  }

  isSealed(): boolean {
    return this.sealState.state === SealState.Sealed;
  }

  getSealState(): SealStateData {
    return {
      state: this.sealState.state,
      token: this.sealState.token ? { ...this.sealState.token } : null,
      snapshots: this.sealState.snapshots,
    };
  }

  getToken(): ShieldToken | null {
    return this.sealState.token ? { ...this.sealState.token } : null;
  }

  getStoredHash(): string | null {
    return this.sealState.token?.hash ?? null;
  }
}
