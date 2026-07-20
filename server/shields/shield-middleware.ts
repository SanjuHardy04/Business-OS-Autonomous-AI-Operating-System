import { AUTHORITY_LEVELS, type AuthorityLevel } from '../governance/types';
import { ShieldEngine } from './shield-engine';

export type AuthorityResolver = (callerId: string) => AuthorityLevel;

const LEVEL_ORDER: Record<AuthorityLevel, number> = { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5, L6: 6 };

export function requireAuthority(
  callerLevel: AuthorityLevel,
  requiredLevel: AuthorityLevel,
  action?: string,
): void {
  if (LEVEL_ORDER[callerLevel] < LEVEL_ORDER[requiredLevel]) {
    const err = new Error(
      `INSUFFICIENT_AUTHORITY: Caller has ${callerLevel}, requires ${requiredLevel}${action ? ` for ${action}` : ''}`,
    );
    (err as any).code = 'INSUFFICIENT_AUTHORITY';
    (err as any).callerLevel = callerLevel;
    (err as any).requiredLevel = requiredLevel;
    (err as any).timestamp = Date.now();
    throw err;
  }
}

export function resolveCallerAuthority(
  callerId: string,
  resolver?: AuthorityResolver,
): AuthorityLevel {
  if (resolver) {
    return resolver(callerId);
  }
  return 'L1';
}

export function shieldGuard(
  callerId: string,
  requiredLevel: AuthorityLevel,
  action: string,
  resolver?: AuthorityResolver,
): void {
  ShieldEngine.getInstance().checkSeal();
  const callerLevel = resolveCallerAuthority(callerId, resolver);
  requireAuthority(callerLevel, requiredLevel, action);
}
