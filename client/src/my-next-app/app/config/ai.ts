/**
 * Optional AI features. They exist only when the backend has an AI provider configured
 * and the user has not turned AI off (app/config/aiPreference.tsx); the UI asks once and
 * hides them otherwise.
 */

import { useEffect, useState } from 'react';
import { apiUrl } from './api';
import { useAiPreference } from './aiPreference';

export interface AiStatus {
  enabled: boolean;
  deployment: string | null;
  features: string[];
}

export const AI_DISABLED: AiStatus = { enabled: false, deployment: null, features: [] };

/** Coerce whatever the backend returned into a safe AiStatus. Anything unexpected means "off". */
export function parseAiStatus(body: unknown): AiStatus {
  if (!body || typeof body !== 'object') return AI_DISABLED;
  const record = body as Record<string, unknown>;
  if (record.enabled !== true) return AI_DISABLED;
  return {
    enabled: true,
    deployment: typeof record.deployment === 'string' ? record.deployment : null,
    features: Array.isArray(record.features)
      ? record.features.filter((f): f is string => typeof f === 'string')
      : [],
  };
}

/** Ask the backend whether AI features are available. Never throws: unreachable means "off". */
export async function fetchAiStatus(): Promise<AiStatus> {
  try {
    const response = await fetch(apiUrl('ai/status'));
    if (!response.ok) return AI_DISABLED;
    return parseAiStatus(await response.json());
  } catch {
    return AI_DISABLED;
  }
}

/** AI availability for a component. Starts as "off" and updates once the backend answers. */
export function useAiStatus(): AiStatus {
  const { preference } = useAiPreference();
  const [status, setStatus] = useState<AiStatus>(AI_DISABLED);
  useEffect(() => {
    let cancelled = false;
    fetchAiStatus().then((next) => {
      if (!cancelled) setStatus(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return preference.disabled ? AI_DISABLED : status;
}
