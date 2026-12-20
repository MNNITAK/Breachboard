/**
 * Forwards /backend/api/* to the analysis API (BACKEND_URL) for signed-in users.
 * proxy.ts has already required sign-in; forward() adds the user id and a signed token (lib/gatewayToken.ts).
 */
import { NextRequest } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { forward, type PathContext, type Upstream } from '../../../lib/forward';
import { aiGate } from '../../../lib/aiGate';
import { readAiPreference } from '../../../lib/aiPreference';
import { clerkEnabled } from '../../../lib/authConfig';

export const dynamic = 'force-dynamic';
// AI calls can take up to the API's 45 s model timeout plus retries.
export const maxDuration = 120;

const upstream = (): Upstream => ({
  baseUrl: process.env.BACKEND_URL,
  allowedPrefix: 'api',
  secret: process.env.BACKEND_SHARED_SECRET,
  label: 'analysis backend',
  // AI calls need the user's consent and must not be turned off (lib/aiGate.ts). Without
  // sign-in (local use) there is no account to store a preference, so AI is allowed.
  authorize: (path) =>
    aiGate(path, async () =>
      clerkEnabled ? readAiPreference((await currentUser())?.unsafeMetadata) : { consent: true, disabled: false },
    ),
});

export async function GET(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}

export async function POST(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}
