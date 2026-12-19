import type { ReactNode } from 'react';

/** Centred frame for the Clerk sign-in and sign-up widgets. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-6 overflow-auto bg-zinc-950 p-6">
      <div className="text-center">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">InsightX Architecture Builder</h1>
        <p className="mt-1 text-sm text-zinc-400">Sign in to design and analyse system architectures.</p>
      </div>
      {children}
    </main>
  );
}
