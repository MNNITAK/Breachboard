/**
 * Remediation 1.7: AI data notice and per-user AI off switch, enforced in the web proxy.
 * With AI off (or before the notice is accepted) no AI request leaves the web app, so
 * nothing reaches the API or Groq.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { aiDecision, readAiPreference } from '../lib/aiPreference';
import { aiGate } from '../lib/aiGate';
import { forward } from '../lib/forward';

afterEach(() => vi.unstubAllGlobals());

describe('aiDecision', () => {
  it('requires the notice to be accepted first', () => {
    expect(aiDecision(readAiPreference(undefined))).toBe('consent_required');
    expect(aiDecision(readAiPreference({}))).toBe('consent_required');
    expect(aiDecision(readAiPreference({ ai: { consent: false } }))).toBe('consent_required');
  });
  it('allows AI after consent, unless the user turned it off', () => {
    expect(aiDecision(readAiPreference({ ai: { consent: true } }))).toBe('allowed');
    expect(aiDecision(readAiPreference({ ai: { consent: true, disabled: true } }))).toBe('disabled');
    expect(aiDecision(readAiPreference({ ai: { disabled: true } }))).toBe('disabled');
  });
  it('treats malformed metadata as no consent', () => {
    expect(aiDecision(readAiPreference({ ai: 'yes' }))).toBe('consent_required');
    expect(aiDecision(readAiPreference({ ai: { consent: 'true' } }))).toBe('consent_required');
  });
});

describe('aiGate', () => {
  const load = (meta: unknown) => async () => readAiPreference(meta);

  it('only gates AI calls, not the status probe or the rule engine', async () => {
    expect(await aiGate(['api', 'analyze'], load({}))).toBeNull();
    expect(await aiGate(['api', 'ai', 'status'], load({}))).toBeNull();
    expect((await aiGate(['api', 'ai', 'ask'], load({})))?.status).toBe(403);
  });

  it('names the reason so the UI can react', async () => {
    const consent = await aiGate(['api', 'ai', 'ask'], load({}));
    expect((await consent!.json()).code).toBe('ai_consent_required');
    const off = await aiGate(['api', 'ai', 'generate-architecture'], load({ ai: { consent: true, disabled: true } }));
    expect((await off!.json()).code).toBe('ai_disabled');
    expect(await aiGate(['api', 'ai', 'ask'], load({ ai: { consent: true } }))).toBeNull();
  });
});

describe('forward() with the AI gate', () => {
  const request = () =>
    new NextRequest('http://localhost/backend/api/ai/ask', { method: 'POST', body: '{"question":"hi"}' });
  const upstream = (meta: unknown) => ({
    baseUrl: 'https://api.example',
    allowedPrefix: 'api',
    secret: 's',
    label: 'analysis backend',
    localUserId: 'u1',
    authorize: (path: string[]) => aiGate(path, async () => readAiPreference(meta)),
  });

  it('sends nothing upstream when the user turned AI off', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const response = await forward(request(), ['api', 'ai', 'ask'], upstream({ ai: { consent: true, disabled: true } }));
    expect(response.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends nothing upstream before the notice is accepted', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect((await forward(request(), ['api', 'ai', 'ask'], upstream({}))).status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('forwards once the notice is accepted and AI is on', async () => {
    const fetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    expect((await forward(request(), ['api', 'ai', 'ask'], upstream({ ai: { consent: true } }))).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
