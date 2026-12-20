/**
 * Receives Content-Security-Policy violation reports (report-uri in lib/csp.ts) and logs a
 * one-line summary per violation, so a report-only rollout can be checked in the Vercel logs.
 * Public (browsers send reports without credentials); bodies over 16 KB are ignored.
 */
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 16_384;

function summarize(report: Record<string, unknown>): string {
  const field = (...names: string[]) => {
    for (const name of names) {
      const value = report[name];
      if (typeof value === 'string' && value) return value.slice(0, 200);
    }
    return '-';
  };
  const page = field('document-uri', 'documentURL').replace(/\?.*$/, '');
  return `csp-violation directive=${field('effective-directive', 'violated-directive', 'effectiveDirective')} blocked=${field('blocked-uri', 'blockedURL')} page=${page}`;
}

export async function POST(request: NextRequest) {
  const length = Number(request.headers.get('content-length') ?? '0');
  if (length > MAX_BYTES) return new Response(null, { status: 413 });
  const text = (await request.text()).slice(0, MAX_BYTES);
  try {
    const parsed = JSON.parse(text);
    const reports = Array.isArray(parsed) ? parsed.map((r) => r?.body ?? r) : [parsed?.['csp-report'] ?? parsed];
    for (const report of reports.slice(0, 20)) {
      if (report && typeof report === 'object') console.warn(summarize(report as Record<string, unknown>));
    }
  } catch {
    return new Response(null, { status: 400 });
  }
  return new Response(null, { status: 204 });
}
