import type { Metadata } from "next";
import "./globals.css";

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
        {children}
      </body>
    </html>
  );
}
