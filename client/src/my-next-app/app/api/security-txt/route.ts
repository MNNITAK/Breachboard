import { SECURITY_CONTACT, securityTxt } from '../../../lib/securityTxt';

export const dynamic = 'force-dynamic';

export function GET() {
  const body = securityTxt(SECURITY_CONTACT);
  if (!body) return new Response('Not found', { status: 404 });
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'max-age=3600' } });
}
