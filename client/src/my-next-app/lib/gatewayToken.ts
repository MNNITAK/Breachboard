/**
 * Short-lived signed gateway tokens (remediation 1.5). Server-only.
 *
 * Each request forwarded to the analysis API or the lab API carries
 *   X-Gateway-Token: v1.{ts}.{nonce}.{hex HMAC-SHA256(secret, canonical)}
 * with canonical = "v1\n{ts}\n{nonce}\n{METHOD}\n{path?query}\n{user id}\n{sha256(body) hex}".
 * The upstream (backend/api/gateway_token.py) accepts it for 60 seconds, once. The secret
 * itself is never sent.
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';

export const GATEWAY_TOKEN_HEADER = 'X-Gateway-Token';

export function gatewaySignature(
  secret: string,
  ts: number,
  nonce: string,
  method: string,
  pathWithQuery: string,
  userId: string,
  body: Uint8Array,
): string {
  const canonical = [
    'v1',
    String(ts),
    nonce,
    method.toUpperCase(),
    pathWithQuery,
    userId,
    createHash('sha256').update(body).digest('hex'),
  ].join('\n');
  return createHmac('sha256', secret).update(canonical).digest('hex');
}

export function makeGatewayToken(
  secret: string,
  method: string,
  pathWithQuery: string,
  userId: string,
  body: Uint8Array,
  ts: number = Math.floor(Date.now() / 1000),
  nonce: string = randomBytes(16).toString('hex'),
): string {
  return `v1.${ts}.${nonce}.${gatewaySignature(secret, ts, nonce, method, pathWithQuery, userId, body)}`;
}
