/**
 * Shared frame for the public pages (landing, sign-in/up, privacy, terms): light theme, sticky nav
 * and footer, so they read as one site. Server component.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { inter, mono } from '../../fonts';

export const VALIDATION_NOTICE = 'Design-stage security analysis tool; results under independent validation.';

export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-ink px-4 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-black';
export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-ink/80 bg-white px-4 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-neutral-50';

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden="true">
        <rect x="1" y="1" width="22" height="22" rx="6" fill="#171717" />
        <path d="M12 5.5 L17.5 8 V12 C17.5 15.3 15.2 17.6 12 18.8 C8.8 17.6 6.5 15.3 6.5 12 V8 Z" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9.6 12.2 L11.4 14 L14.6 10.6" fill="none" stroke="#c4b5fd" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink">Breachboard</span>
    </span>
  );
}

export function SiteNav({ sectionLinks = false }: { sectionLinks?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-hair bg-white/85 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-6">
        <div className="flex items-center gap-8">
          <Link href="/" aria-label="Breachboard home" className="rounded">
            <Wordmark />
          </Link>
          {sectionLinks ? (
            <ul className="hidden items-center gap-6 text-sm text-ink-2 lg:flex">
              <li><a className="hover:text-ink" href="#how-it-works">How it works</a></li>
              <li><a className="hover:text-ink" href="#model">Model</a></li>
              <li><a className="hover:text-ink" href="#harden">Harden and test</a></li>
              <li><a className="hover:text-ink" href="#why">Why design-stage</a></li>
              <li><a className="hover:text-ink" href="#status">Honest status</a></li>
            </ul>
          ) : null}
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link href="/sign-in" className="rounded-md px-2 py-1.5 text-sm text-ink-2 hover:text-ink">
            Sign in
          </Link>
          <Link href="/app" className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-black">
            Open the app
          </Link>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-hair bg-paper">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-5 py-10 text-sm text-ink-3 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div>
          <Wordmark />
          <p className="mt-3 max-w-md text-[13px]">{VALIDATION_NOTICE}</p>
        </div>
        <nav aria-label="Legal">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
            <li><Link href="/privacy" className="hover:text-ink hover:underline underline-offset-4">Privacy (draft)</Link></li>
            <li><Link href="/terms" className="hover:text-ink hover:underline underline-offset-4">Terms (draft)</Link></li>
            <li><Link href="/app" className="hover:text-ink hover:underline underline-offset-4">Open the app</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

/** Scrolls on its own: the root layout's body is fixed to the viewport for the builder. */
export function SiteFrame({ children, sectionLinks = false }: { children: ReactNode; sectionLinks?: boolean }) {
  return (
    <div className={`site-light h-screen overflow-y-auto scroll-smooth antialiased ${inter.className} ${mono.variable}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>
      <SiteNav sectionLinks={sectionLinks} />
      {children}
      <SiteFooter />
    </div>
  );
}
