/**
 * Session branch helpers: identify a branch point, duplicate-with-changes.
 */

import type { ProviderMessage } from '../types.js';
import { SessionStore } from './store.js';

export async function branchAt(
  store: SessionStore,
  sourceId: string,
  atIndex: number,
  title?: string,
): Promise<string> {
  const branched = await store.branch(sourceId, atIndex, title);
  return branched.metadata.id;
}

export function canBranch(messages: readonly ProviderMessage[]): boolean {
  return messages.length > 0;
}

export function branchPoints(messages: readonly ProviderMessage[]): number[] {
  const points: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (messages[i]!.role === 'user') points.push(i);
  }
  return points;
}
