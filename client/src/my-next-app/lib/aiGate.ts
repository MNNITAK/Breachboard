/**
 * Server-side enforcement of the user's AI preference (remediation 1.7). Called by the
 * analysis-backend proxy before anything is forwarded: AI calls (except the status probe)
 * are refused with 403 until the AI notice is accepted, and whenever the user has turned
 * AI off, so no diagram data reaches the API or Groq.
 */
import { NextResponse } from 'next/server';
import { aiDecision, type AiPreference } from './aiPreference';

export function isAiCall(path: string[]): boolean {
  return path[0] === 'api' && path[1] === 'ai' && path[2] !== 'status';
}

export async function aiGate(
  path: string[],
  loadPreference: () => Promise<AiPreference>,
): Promise<Response | null> {
  if (!isAiCall(path)) return null;
  const decision = aiDecision(await loadPreference());
  if (decision === 'allowed') return null;
  const detail =
    decision === 'disabled'
      ? 'AI features are turned off for your account. Turn them on from the account menu.'
      : 'Please read and accept the AI data notice first.';
  return NextResponse.json(
    { detail, code: decision === 'disabled' ? 'ai_disabled' : 'ai_consent_required' },
    { status: 403 },
  );
}
