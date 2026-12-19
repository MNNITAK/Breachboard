/**
 * Forwards /lab/lab/* to the lab control API on the GCP VM (LAB_URL) for signed-in users.
 * The lab API needs LAB_SHARED_SECRET and a user id; each user only sees their own environment.
 */
import { NextRequest } from 'next/server';
import { forward, type PathContext, type Upstream } from '../../../lib/forward';

export const dynamic = 'force-dynamic';
// Starting an environment builds containers on a small VM: allow up to the lab's own timeout.
export const maxDuration = 180;

const upstream = (): Upstream => ({
  baseUrl: process.env.LAB_URL,
  allowedPrefix: 'lab',
  secretHeader: 'X-Lab-Key',
  secret: process.env.LAB_SHARED_SECRET,
  label: 'live lab',
  localUserId: 'local-user',
});

export async function GET(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}

export async function POST(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}

export async function DELETE(request: NextRequest, { params }: PathContext) {
  return forward(request, (await params).path, upstream());
}
