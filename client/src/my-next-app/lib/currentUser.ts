import { auth } from '@clerk/nextjs/server';
import { clerkEnabled } from './authConfig';
import { parseUserId, RequestError } from './routeHelpers';

/**
 * The user whose data a storage route reads or writes. With sign-in on, it is the
 * signed-in Clerk user and any user_id sent by the browser is ignored, so nobody can
 * read another user's saves. Without sign-in (local use) the supplied id is used.
 */
export async function resolveUserId(supplied: unknown): Promise<string> {
  if (!clerkEnabled) return parseUserId(supplied);
  const { userId } = await auth();
  if (!userId) throw new RequestError('Sign in required', 401);
  return userId;
}
