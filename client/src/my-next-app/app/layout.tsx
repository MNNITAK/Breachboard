import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import "./globals.css";
import { clerkEnabled } from "../lib/authConfig";

export const metadata: Metadata = {
  title: "InsightX Architecture Builder",
  description: "Drag-and-drop architecture builder for system design",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="antialiased h-screen overflow-hidden font-sans"
        suppressHydrationWarning
      >
        {clerkEnabled ? (
          <ClerkProvider
            appearance={{ theme: dark, variables: { colorPrimary: "#6366f1" } }}
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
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
