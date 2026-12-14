import type { PotionAPI } from '../types';
import { createWebAdapter } from './webAdapter';

let cachedAdapter: PotionAPI | null = null;

export function isElectronRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.potion !== 'undefined';
}

/**
 * Returns the active storage/window adapter:
 * - Electron desktop app -> native IPC (`window.potion`)
 * - Browser webapp preview -> pluggable `webAdapter` (localStorage)
 */
export function getPotionAdapter(): PotionAPI {
  if (isElectronRuntime()) {
    return window.potion!;
  }
  if (!cachedAdapter) {
    cachedAdapter = createWebAdapter();
  }
  return cachedAdapter;
}
