import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { clerkEnabled, mustRequireAuth } from './lib/authConfig';
import { withCsp } from './lib/csp';

// Reachable without signing in: the sign-in pages, the liveness probe, the CSP report sink,
// and the public disclosure/policy pages.
const isPublic = createRouteMatcher([
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/health',
  '/api/csp-report',
  '/.well-known/security.txt',
  '/api/security-txt',
  '/privacy',
  '/terms',
]);

function withoutClerk(request: NextRequest) {
  if (mustRequireAuth) {
    // Deployed without Clerk keys: refuse rather than run open.
    return new NextResponse('Sign-in is not configured for this deployment.', { status: 503 });
  }
  return withCsp(request);
}

// Every response that passes through here carries the nonce-based CSP (lib/csp.ts).
export default clerkEnabled
  ? clerkMiddleware(async (auth, request) => {
      if (!isPublic(request)) await auth.protect();
      return withCsp(request);
    })
  : withoutClerk;

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API, backend and lab routes.
    '/(api|backend|lab)(.*)',
  ],
};
