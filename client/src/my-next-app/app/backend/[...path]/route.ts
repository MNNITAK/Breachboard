/**
 * Forwards /backend/api/* to the analysis API (BACKEND_URL) for signed-in users.
 * proxy.ts has already required sign-in; forward() adds BACKEND_SHARED_SECRET and the user id.
 */
import { NextRequest } from 'next/server';
import { forward, type PathContext, type Upstream } from '../../../lib/forward';

export const dynamic = 'force-dynamic';
// AI calls can take up to the API's 45 s model timeout plus retries.
export const maxDuration = 120;

const upstream = (): Upstream => ({
  baseUrl: process.env.BACKEND_URL,
  allowedPrefix: 'api',
  secretHeader: 'X-Backend-Key',
  secret: process.env.BACKEND_SHARED_SECRET,
  label: 'analysis backend',
});

export async function GET(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}

export async function POST(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}
