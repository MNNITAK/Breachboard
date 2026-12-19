/**
 * Attack catalog loading and a browser-side history of configured attacks.
 */

import { AttackData, ConfiguredAttack } from '../types/attack';

const ATTACK_STORAGE_KEYS = {
  CURRENT_ATTACK: 'insightx_current_attack',
  ATTACK_HISTORY: 'insightx_attack_history',
} as const;

const MAX_HISTORY = 50;

/** Load the attack catalog served from public/attack_json/at.json. Null if unavailable. */
async function loadAttackCatalog(): Promise<AttackData | null> {
  try {
    const response = await fetch('/attack_json/at.json');
    if (!response.ok) return null;
    return (await response.json()) as AttackData;
  } catch {
    return null;
  }
}

function getAttackHistory(): ConfiguredAttack[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = localStorage.getItem(ATTACK_STORAGE_KEYS.ATTACK_HISTORY);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? (parsed as ConfiguredAttack[]) : [];
  } catch {
    return [];
  }
}

/**
 * Remember the attack the user just configured. Returns false when browser
 * storage is unavailable or full; the simulation itself does not depend on it.
 */
function saveCurrentAttack(attack: ConfiguredAttack): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(ATTACK_STORAGE_KEYS.CURRENT_ATTACK, JSON.stringify(attack));
    localStorage.setItem(
      ATTACK_STORAGE_KEYS.ATTACK_HISTORY,
      JSON.stringify([...getAttackHistory(), attack].slice(-MAX_HISTORY))
    );
    return true;
  } catch {
    return false;
  }
}

function loadCurrentAttack(): ConfiguredAttack | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem(ATTACK_STORAGE_KEYS.CURRENT_ATTACK);
    return stored ? (JSON.parse(stored) as ConfiguredAttack) : null;
  } catch {
    return null;
  }
}

export const attackStorage = {
  loadAttackCatalog,
  saveCurrentAttack,
  loadCurrentAttack,
  getAttackHistory,
};
