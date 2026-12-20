import type { ReactNode } from 'react';
import Link from 'next/link';

/** Centred frame for the Clerk sign-in and sign-up widgets. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-6 overflow-auto bg-zinc-950 p-6">
      <div className="text-center">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Breachboard</h1>
        <p className="mt-1 text-sm text-zinc-400">Sign in to design and analyse system architectures.</p>
      </div>
      {children}
      <Link href="/" className="text-sm text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline">
        Back to the home page
      </Link>
    </main>
  );
}
