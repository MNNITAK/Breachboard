/**
 * Remediation 1.6: nonce-based Content-Security-Policy on every page response.
 * Scripts run only with the per-request nonce (plus 'strict-dynamic' for scripts they load);
 * 'unsafe-inline' and 'unsafe-eval' never appear in script-src in production.
 */
import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { CSP_REPORT_ONLY, buildCsp, clerkFrontendHost, cspHeaderName, withCsp } from '../lib/csp';

const directive = (csp: string, name: string) =>
  csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '';

describe('buildCsp', () => {
  const csp = buildCsp('abc123==', { clerkHost: 'right-chimp-261.clerk.accounts.dev', production: true });

  it('allows scripts only by nonce and strict-dynamic', () => {
    const scripts = directive(csp, 'script-src');
    expect(scripts).toContain("'nonce-abc123=='");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain('unsafe-inline');
    expect(scripts).not.toContain('unsafe-eval');
    expect(scripts).not.toMatch(/\shttps?:(\s|$)/);
  });

  it('locks down objects, base URI, framing and forms', () => {
    expect(directive(csp, 'object-src')).toBe("object-src 'none'");
    expect(directive(csp, 'base-uri')).toBe("base-uri 'self'");
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(directive(csp, 'form-action')).toBe("form-action 'self'");
    expect(directive(csp, 'default-src')).toBe("default-src 'self'");
  });

  it('lets the app talk to its own origin and Clerk only', () => {
    expect(directive(csp, 'connect-src')).toContain('https://right-chimp-261.clerk.accounts.dev');
    expect(directive(csp, 'connect-src')).not.toContain('*.vercel.app');
  });

  it('allows unsafe-eval only in development (React refresh)', () => {
    const dev = buildCsp('n', { clerkHost: null, production: false });
    expect(directive(dev, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(dev, 'script-src')).not.toContain('unsafe-inline');
  });

  it('sends violation reports', () => {
    expect(csp).toContain('report-uri /api/csp-report');
  });
});

describe('clerkFrontendHost', () => {
  it('decodes the Frontend API host from the publishable key', () => {
    const key = 'pk_test_' + Buffer.from('right-chimp-261.clerk.accounts.dev$').toString('base64');
    expect(clerkFrontendHost(key)).toBe('right-chimp-261.clerk.accounts.dev');
    expect(clerkFrontendHost(undefined)).toBeNull();
    expect(clerkFrontendHost('nonsense')).toBeNull();
  });
});

describe('withCsp', () => {
  it('puts the same fresh nonce on the response header and the request Next.js renders', () => {
    const request = new NextRequest('https://breachboard.example/');
    const a = withCsp(request);
    const b = withCsp(request);
    const header = a.headers.get(cspHeaderName()) ?? '';
    const nonce = /'nonce-([^']+)'/.exec(header)?.[1];
    expect(nonce).toBeTruthy();
    expect(a.headers.get('x-middleware-request-x-nonce')).toBe(nonce);
    expect(a.headers.get('x-middleware-request-content-security-policy')).toBe(header);
    expect(b.headers.get(cspHeaderName())).not.toBe(header);
  });

  it('uses the report-only header while CSP_REPORT_ONLY is set', () => {
    expect(cspHeaderName()).toBe(CSP_REPORT_ONLY ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy');
  });
});

describe('/api/csp-report', () => {
  it('logs one line per violation and answers 204', async () => {
    const { POST } = await import('../app/api/csp-report/route');
    const logged: string[] = [];
    const original = console.warn;
    console.warn = (line: string) => logged.push(line);
    try {
      const body = JSON.stringify({ 'csp-report': { 'document-uri': 'https://x/page?secret=1', 'violated-directive': 'script-src', 'blocked-uri': 'inline' } });
      const response = await POST(new NextRequest('https://x/api/csp-report', { method: 'POST', body }));
      expect(response.status).toBe(204);
      expect(logged).toEqual(['csp-violation directive=script-src blocked=inline page=https://x/page']);
    } finally {
      console.warn = original;
    }
  });

  it('rejects oversized and malformed reports', async () => {
    const { POST } = await import('../app/api/csp-report/route');
    const big = new NextRequest('https://x/api/csp-report', { method: 'POST', body: 'x', headers: { 'content-length': '99999' } });
    expect((await POST(big)).status).toBe(413);
    expect((await POST(new NextRequest('https://x/api/csp-report', { method: 'POST', body: '{nope' }))).status).toBe(400);
  });
});
