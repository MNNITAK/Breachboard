/**
 * Sign-in (Clerk) is on when both Clerk keys are set. Locally, without keys, the
 * app runs open as before. A Vercel deployment without keys refuses every request
 * (fail closed) rather than exposing the API and the AI budget.
 */
export const clerkEnabled = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

export const mustRequireAuth = clerkEnabled || process.env.VERCEL === '1';
