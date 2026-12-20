/**
 * proxy.ts with Clerk replaced by a fake: a signed-out call to an API path must get a 401 JSON
 * refusal (not Clerk's protect-rewrite to the HTML not-found page with status 200). Pages still
 * go through auth.protect(), which sends browsers to sign-in.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

let userId: string | null = null;
// Like Clerk's: lets signed-in users through, otherwise ends the request (here: throws).
const protect = vi.fn(async () => {
  if (!userId) throw new Error('protect-called');
});

vi.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware: (handler: (auth: unknown, req: NextRequest) => unknown) => (req: NextRequest) => {
    const auth = Object.assign(async () => ({ userId }), { protect });
    return handler(auth, req);
  },
  createRouteMatcher: (patterns: string[]) => (req: NextRequest) =>
    patterns.some((p) => new RegExp(`^${p}$`).test(req.nextUrl.pathname)),
}));
vi.mock('../lib/authConfig', () => ({ clerkEnabled: true, mustRequireAuth: true }));

const call = async (path: string, method = 'GET') => {
  const { default: proxy } = await import('../proxy');
  return (proxy as unknown as (r: NextRequest) => Promise<Response>)(
    new NextRequest(`https://breachboard.test${path}`, { method })
  );
};

beforeEach(() => {
  userId = null;
  protect.mockClear();
});

describe('signed-out requests', () => {
  for (const path of ['/backend/api/analyze', '/lab/lab/status', '/api/architectures']) {
    it(`${path} gets 401 JSON without reaching protect()`, async () => {
      const res = await call(path, 'POST');
      expect(res.status).toBe(401);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(await res.json()).toEqual({ error: 'Sign in to use this API' });
      expect(protect).not.toHaveBeenCalled();
    });
  }

  it('pages still use protect() (browsers are sent to sign-in)', async () => {
    await expect(call('/app')).rejects.toThrow('protect-called');
  });

  it('the landing page at / is public, but only exactly /', async () => {
    const res = await call('/');
    expect(res.status).toBe(200);
    expect(protect).not.toHaveBeenCalled();
    for (const path of ['/app', '/app/x', '/anything']) {
      await expect(call(path)).rejects.toThrow('protect-called');
    }
  });

  it('public paths are served without sign-in', async () => {
    const res = await call('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy-report-only') ?? res.headers.get('content-security-policy')).toBeTruthy();
  });
});

describe('signed-in requests', () => {
  it('API calls pass through with a CSP header', async () => {
    userId = 'user_A';
    const res = await call('/backend/api/analyze', 'POST');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy-report-only') ?? res.headers.get('content-security-policy')).toBeTruthy();
  });
});
