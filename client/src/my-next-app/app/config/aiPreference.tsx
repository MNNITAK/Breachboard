'use client';
/**
 * Client side of the per-user AI preference (remediation 1.7). The web proxy enforces it
 * (lib/aiGate.ts); these hooks show the one-time AI data notice and hide AI features when
 * the user has turned them off. With sign-in off (local use) the choice is kept in this browser.
 */
import React, { useCallback, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { ShieldAlert } from 'lucide-react';
import { AI_NOTICE_TEXT, AI_NOTICE_TITLE, readAiPreference, type AiPreference } from '../../lib/aiPreference';
import { Modal } from '../components/ui/modal';
import { Button } from '../components/ui/button';

const signInEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const LOCAL_KEY = 'breachboard.aiPreference';

interface PreferenceState {
  preference: AiPreference;
  save: (next: AiPreference) => Promise<void>;
}

function useClerkPreference(): PreferenceState {
  const { user } = useUser();
  const preference = readAiPreference(user?.unsafeMetadata);
  const save = useCallback(
    async (next: AiPreference) => {
      if (!user) throw new Error('Sign in to change AI settings');
      await user.update({ unsafeMetadata: { ...user.unsafeMetadata, ai: next } });
    },
    [user],
  );
  return { preference, save };
}

function useLocalPreference(): PreferenceState {
  const [preference, setPreference] = useState<AiPreference>(() => {
    if (typeof window === 'undefined') return { consent: false, disabled: false };
    try {
      return readAiPreference({ ai: JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') });
    } catch {
      return { consent: false, disabled: false }; // unreadable storage: no consent yet
    }
  });
  const save = useCallback(async (next: AiPreference) => {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    setPreference(next);
  }, []);
  return { preference, save };
}

// signInEnabled is fixed at build time, so the same hook runs on every render.
export const useAiPreference: () => PreferenceState = signInEnabled ? useClerkPreference : useLocalPreference;

/**
 * ensure() resolves true when AI may be used, after showing the notice if it has not been
 * accepted yet. Render `dialog` somewhere in the component.
 */
export function useAiConsent(): { ensure: () => Promise<boolean>; dialog: React.ReactNode } {
  const { preference, save } = useAiPreference();
  const [resolve, setResolve] = useState<((ok: boolean) => void) | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ensure = useCallback(() => {
    if (preference.disabled) return Promise.resolve(false);
    if (preference.consent) return Promise.resolve(true);
    return new Promise<boolean>((done) => setResolve(() => done));
  }, [preference]);

  const finish = (ok: boolean) => {
    resolve?.(ok);
    setResolve(null);
    setError(null);
  };

  const choose = async (next: AiPreference, ok: boolean) => {
    try {
      await save(next);
      finish(ok);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your choice');
    }
  };

  const dialog = resolve ? (
    <Modal
      onClose={() => finish(false)}
      icon={ShieldAlert}
      tone="warning"
      size="sm"
      title={AI_NOTICE_TITLE}
      footer={
        <>
          <Button variant="secondary" onClick={() => choose({ consent: preference.consent, disabled: true }, false)}>
            Turn AI off
          </Button>
          <Button variant="secondary" onClick={() => finish(false)}>
            Not now
          </Button>
          <Button onClick={() => choose({ consent: true, disabled: false }, true)}>I understand, continue</Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-zinc-300">{AI_NOTICE_TEXT}</p>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
    </Modal>
  ) : null;

  return { ensure, dialog };
}
