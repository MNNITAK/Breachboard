/**
 * /.well-known/security.txt (RFC 9116), remediation 1.7. Served from app/api/security-txt via
 * a rewrite in next.config.ts. SECURITY_CONTACT must be a real, monitored address supplied by
 * the owner (mailto: or https:); until it is set the file is not served rather than invented.
 */
export const SECURITY_CONTACT = '';

const CANONICAL = 'https://breachboard.voidcraft.work/.well-known/security.txt';

export function securityTxt(contact: string, now: Date = new Date()): string | null {
  if (!/^(mailto:|https:\/\/)\S+$/.test(contact.trim())) return null;
  // Expires must be less than a year away; 180 days, recomputed on every request.
  const expires = new Date(now.getTime() + 180 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  return [
    `Contact: ${contact.trim()}`,
    `Expires: ${expires}`,
    'Preferred-Languages: en',
    `Canonical: ${CANONICAL}`,
    'Policy: https://breachboard.voidcraft.work/terms',
    '',
  ].join('\n');
}
