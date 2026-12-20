/**
 * Per-user AI preference (remediation 1.7), stored in the Clerk user's unsafeMetadata.ai:
 *   { consent: true }                 the user has read the AI data notice
 *   { consent: true, disabled: true } the user turned AI features off
 * The web proxy enforces it (lib/aiGate.ts); the UI only reflects it.
 */

export interface AiPreference {
  consent: boolean;
  disabled: boolean;
}

export type AiDecision = 'allowed' | 'consent_required' | 'disabled';

export const AI_NOTICE_TITLE = 'Before you use AI features';

export const AI_NOTICE_TEXT =
  'AI features send the current diagram (component names, types, properties and connections), the rule ' +
  "engine's findings for it, and your question or description to Groq, an external AI provider, for " +
  'processing. Do not include secrets or personal data in names or descriptions. The rule-based analysis ' +
  'does not use AI and works with AI turned off. You can turn AI features off at any time from the ' +
  'account menu.';

export function readAiPreference(unsafeMetadata: unknown): AiPreference {
  const ai =
    unsafeMetadata && typeof unsafeMetadata === 'object'
      ? (unsafeMetadata as Record<string, unknown>).ai
      : undefined;
  const record = ai && typeof ai === 'object' ? (ai as Record<string, unknown>) : {};
  return { consent: record.consent === true, disabled: record.disabled === true };
}

export function aiDecision(preference: AiPreference): AiDecision {
  if (preference.disabled) return 'disabled';
  return preference.consent ? 'allowed' : 'consent_required';
}
