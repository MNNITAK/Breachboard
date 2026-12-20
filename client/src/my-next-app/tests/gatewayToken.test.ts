/**
 * Remediation 1.5: the web app signs each forwarded request with a short-lived token
 * instead of sending the static shared secret. Same canonical form and test vector as
 * backend/tests/test_gateway_token.py.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { gatewaySignature, makeGatewayToken, GATEWAY_TOKEN_HEADER } from '../lib/gatewayToken';
import { forward } from '../lib/forward';

const VECTOR = {
  secret: 'vector-secret',
  ts: 1700000000,
  nonce: '0123456789abcdef0123456789abcdef',
  method: 'POST',
  path: '/api/analyze?x=1',
  user: 'user_1',
  body: new TextEncoder().encode('{"a":1}'),
};
const VECTOR_SIGNATURE = 'c96f4f983f4e85082118dcdd70960abf1f49e683bdd44ba67717e41cb0edcbe8';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('gateway token', () => {
  it('matches the Python test vector', () => {
    const v = VECTOR;
    expect(gatewaySignature(v.secret, v.ts, v.nonce, v.method, v.path, v.user, v.body)).toBe(VECTOR_SIGNATURE);
    expect(makeGatewayToken(v.secret, v.method, v.path, v.user, v.body, v.ts, v.nonce)).toBe(
      `v1.${v.ts}.${v.nonce}.${VECTOR_SIGNATURE}`,
    );
  });

  it('uses a fresh 128-bit nonce and the current time by default', () => {
    const a = makeGatewayToken('s', 'GET', '/api/x', 'u', new Uint8Array());
    const b = makeGatewayToken('s', 'GET', '/api/x', 'u', new Uint8Array());
    expect(a).toMatch(/^v1\.\d{10}\.[0-9a-f]{32}\.[0-9a-f]{64}$/);
    expect(a.split('.')[2]).not.toBe(b.split('.')[2]);
    expect(Math.abs(Number(a.split('.')[1]) - Date.now() / 1000)).toBeLessThan(5);
  });
});

describe('forward()', () => {
  it('sends a signed token for the exact path, user and body, and never the static secret', async () => {
    const seen: { url: string; headers: Headers; body: Uint8Array }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      seen.push({ url, headers: new Headers(init.headers), body: new Uint8Array(init.body as ArrayBuffer) });
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const request = new NextRequest('http://localhost/backend/api/analyze?x=1', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"a":1}',
    });
    await forward(request, ['api', 'analyze'], {
      baseUrl: 'https://upstream.example',
      allowedPrefix: 'api',
      secret: 'vector-secret',
      label: 'test',
      localUserId: 'user_1',
    });
    expect(seen).toHaveLength(1);
    const { url, headers, body } = seen[0];
    expect(url).toBe('https://upstream.example/api/analyze?x=1');
    expect(headers.get('x-backend-key')).toBeNull();
    expect(headers.get('x-lab-key')).toBeNull();
    const token = headers.get(GATEWAY_TOKEN_HEADER) ?? '';
    const [, ts, nonce, sig] = token.split('.');
    expect(sig).toBe(gatewaySignature('vector-secret', Number(ts), nonce, 'POST', '/api/analyze?x=1', 'user_1', body));
    expect(headers.get('x-user-id')).toBe('user_1');
  });

  it('refuses to forward unsigned requests from a Vercel deployment without a secret', async () => {
    vi.stubGlobal('fetch', vi.fn());
    vi.stubEnv('VERCEL', '1');
    const request = new NextRequest('http://localhost/backend/api/analyze', { method: 'GET' });
    const response = await forward(request, ['api', 'analyze'], {
      baseUrl: 'https://upstream.example', allowedPrefix: 'api', secret: '', label: 'test', localUserId: 'u',
    });
    expect(response.status).toBe(503);
  });
});
