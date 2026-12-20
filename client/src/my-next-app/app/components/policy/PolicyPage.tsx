import React from 'react';
import Link from 'next/link';

/** Shared frame for the draft policy pages: scrollable, with the draft banner on top. */
export function PolicyPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="h-screen overflow-y-auto bg-zinc-950 text-zinc-200">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <p className="mb-6 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200">
          DRAFT – requires legal review. This template describes how the service currently works; it is not
          final legal text.
        </p>
        <h1 className="text-2xl font-semibold text-white">{title}</h1>
        <p className="mt-1 text-xs text-zinc-500">Last updated {updated}</p>
        <p className="mt-4 text-sm text-zinc-400">
          Breachboard: Design-stage security analysis tool; results under independent validation.
        </p>
        <div className="prose-policy mt-8 space-y-6 text-sm leading-relaxed [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
        <p className="mt-10 text-xs text-zinc-500">
          <Link className="underline" href="/privacy">Privacy</Link> · <Link className="underline" href="/terms">Terms</Link> ·{' '}
          <Link className="underline" href="/">Home</Link> ·{' '}
          <Link className="underline" href="/app">Open the app</Link>
        </p>
      </div>
    </main>
  );
}
