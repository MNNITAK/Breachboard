/**
 * Server-side forwarding from the web app to a private upstream (the analysis API or
 * the lab control API). The browser only ever talks to this app; the upstream URL and
 * its shared secret stay on the server.
 */
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { clerkEnabled } from './authConfig';

const FORWARD_REQUEST_HEADERS = ['content-type', 'accept', 'x-request-id'];
const FORWARD_RESPONSE_HEADERS = ['content-type', 'content-disposition', 'retry-after', 'x-request-id', 'x-response-time-ms'];

export interface Upstream {
  /** Base URL of the upstream, e.g. https://api.example.com. */
  baseUrl: string | undefined;
  /** First path segment that may be forwarded ('api', 'lab'); anything else is a 404. */
  allowedPrefix: string;
  /** Header that carries the shared secret, and the secret itself. */
  secretHeader: string;
  secret: string | undefined;
  /** Human name used in error messages. */
  label: string;
  /** When the upstream needs a user id even with sign-in off (local use). */
  localUserId?: string;
}

export async function forward(request: NextRequest, path: string[], upstream: Upstream): Promise<Response> {
  const base = (upstream.baseUrl ?? '').trim().replace(/\/+$/, '');
  if (!base) {
    return NextResponse.json({ detail: `The ${upstream.label} is not configured` }, { status: 503 });
  }
  if (path[0] !== upstream.allowedPrefix || path.some((part) => part === '..' || part === '.' || part === '')) {
    return NextResponse.json({ detail: 'Not found' }, { status: 404 });
  }

  let userId: string | null = upstream.localUserId ?? null;
  if (clerkEnabled) {
    userId = (await auth()).userId;
    if (!userId) return NextResponse.json({ detail: 'Sign in required' }, { status: 401 });
  }

  const target = `${base}/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;
  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (upstream.secret) headers.set(upstream.secretHeader, upstream.secret);
  if (userId) headers.set('X-User-Id', userId);

  let response: Response;
  try {
    response = await fetch(target, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD', 'DELETE'].includes(request.method) ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch {
    return NextResponse.json({ detail: `The ${upstream.label} is unreachable` }, { status: 502 });
  }

  const responseHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = response.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

export type PathContext = { params: Promise<{ path: string[] }> };
