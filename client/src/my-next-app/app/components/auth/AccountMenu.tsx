'use client';

import { UserButton } from '@clerk/nextjs';

const signInEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

/** The signed-in user's avatar menu (sign out, profile). Hidden when sign-in is off. */
export function AccountMenu() {
  if (!signInEnabled) return null;
  return <UserButton />;
}
