import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { clerkEnabled, mustRequireAuth } from './lib/authConfig';

// Reachable without signing in: the sign-in pages and the liveness probe.
const isPublic = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)', '/api/health']);

function withoutClerk() {
  if (mustRequireAuth) {
    // Deployed without Clerk keys: refuse rather than run open.
    return new NextResponse('Sign-in is not configured for this deployment.', { status: 503 });
  }
  return NextResponse.next();
}

export default clerkEnabled
  ? clerkMiddleware(async (auth, request) => {
      if (!isPublic(request)) await auth.protect();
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
