/**
 * Content-Security-Policy (remediation 1.6), applied by proxy.ts to every page response.
 *
 * Scripts: only those carrying this request's nonce, plus scripts they load ('strict-dynamic',
 * which is how Clerk's own script is allowed). No 'unsafe-inline' or 'unsafe-eval' for scripts in
 * production. Styles keep 'unsafe-inline' (React and Clerk set inline styles); that does not allow
 * script execution. Violations are reported to /api/csp-report.
 *
 * Rollout: CSP_REPORT_ONLY = true sends Content-Security-Policy-Report-Only (nothing is blocked)
 * until the deployed pages are checked for violations; then it is switched to false in code.
 */
import { NextRequest, NextResponse } from 'next/server';

export const CSP_REPORT_ONLY = true;

/** Clerk Frontend API host, decoded from the publishable key (pk_xxx_<base64 "host$">). */
export function clerkFrontendHost(publishableKey: string | undefined): string | null {
  const encoded = publishableKey?.split('_')[2];
  if (!encoded) return null;
  try {
    const decoded = atob(encoded);
    return /^[a-z0-9.-]+\$$/.test(decoded) ? decoded.slice(0, -1) : null;
  } catch {
    return null;
  }
}

export function buildCsp(nonce: string, options: { clerkHost: string | null; production: boolean }): string {
  const clerk = options.clerkHost ? [`https://${options.clerkHost}`] : [];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(options.production ? [] : ["'unsafe-eval'"])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https://img.clerk.com'],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...clerk, 'https://clerk-telemetry.com', 'https://*.clerk-telemetry.com'],
    'frame-src': ["'self'", 'https://challenges.cloudflare.com'],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  if (options.production) parts.push('upgrade-insecure-requests');
  parts.push('report-uri /api/csp-report');
  return parts.join('; ');
}

export function cspHeaderName(): string {
  return CSP_REPORT_ONLY ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy';
}

function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Continue the request with a fresh nonce. Next.js reads the nonce from the request's CSP header
 * and puts it on its own scripts; the layout reads x-nonce for ClerkProvider.
 */
export function withCsp(request: NextRequest): NextResponse {
  const nonce = newNonce();
  const csp = buildCsp(nonce, {
    clerkHost: clerkFrontendHost(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
    production: process.env.NODE_ENV === 'production',
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(cspHeaderName(), csp);
  return response;
}
