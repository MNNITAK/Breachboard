import type { ReactNode } from 'react';
import { SiteFrame } from '../site/SiteChrome';

/** Frame for the Clerk sign-in and sign-up widgets, in the public site's light theme. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <SiteFrame>
      <main id="main" className="grid-paper flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center gap-6 px-5 py-14">
        <div className="text-center">
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-ink">Welcome to Breachboard</h1>
          <p className="mt-1.5 text-[15px] text-ink-2">Sign in to design and analyse system architectures.</p>
        </div>
        {children}
      </main>
    </SiteFrame>
  );
}

/** Overrides the app-wide dark Clerk theme (app/layout.tsx) for the light sign-in and sign-up pages. */
export const lightClerkAppearance = {
  variables: {
    colorBackground: '#ffffff',
    colorNeutral: '#171717',
    colorPrimary: '#171717',
    colorPrimaryForeground: '#ffffff',
    colorForeground: '#171717',
    colorInputForeground: '#171717',
    colorInput: '#ffffff',
  },
};
