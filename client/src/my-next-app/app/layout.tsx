import type { Metadata } from "next";
import { headers } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import "./globals.css";
import { clerkEnabled } from "../lib/authConfig";

export const metadata: Metadata = {
  title: "InsightX Architecture Builder",
  description: "Drag-and-drop architecture builder for system design",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Per-request CSP nonce set by proxy.ts (lib/csp.ts); reading it makes every page dynamic,
  // which a nonce-based CSP requires.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="antialiased h-screen overflow-hidden font-sans"
        suppressHydrationWarning
      >
        {clerkEnabled ? (
          <ClerkProvider
            nonce={nonce}
            appearance={{ theme: dark, variables: { colorPrimary: "#6366f1" } }}
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            // After signing in or up without a redirect_url (e.g. from the landing page), open the builder.
            signInFallbackRedirectUrl="/app"
            signUpFallbackRedirectUrl="/app"
          >
            {children}
          </ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
