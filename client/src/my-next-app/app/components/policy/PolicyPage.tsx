import React from 'react';
import { SiteFrame, VALIDATION_NOTICE } from '../site/SiteChrome';

/** Shared frame for the draft policy pages: the public site's frame, with the draft banner on top. */
export function PolicyPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <SiteFrame>
      <main id="main" className="bg-paper">
        <div className="mx-auto max-w-3xl px-5 py-12 sm:px-6 sm:py-16">
          <p className="mb-8 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            DRAFT – requires legal review. This template describes how the service currently works; it is not
            final legal text.
          </p>
          <h1 className="text-[36px] font-semibold tracking-[-0.03em] text-ink">{title}</h1>
          <p className="mt-1 font-mono text-xs text-ink-3">Last updated {updated}</p>
          <p className="mt-4 text-[15px] text-ink-2">Breachboard: {VALIDATION_NOTICE}</p>
          <div className="mt-10 space-y-8 rounded-xl border border-hair bg-white p-6 text-[15px] leading-relaxed text-ink-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)] sm:p-8 [&_h2]:mb-2 [&_h2]:text-[18px] [&_h2]:font-semibold [&_h2]:tracking-[-0.01em] [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_li]:py-0.5 [&_strong]:text-ink">
            {children}
          </div>
        </div>
      </main>
    </SiteFrame>
  );
}
