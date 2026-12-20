import { Inter, JetBrains_Mono } from 'next/font/google';

/** Fonts for the public pages. next/font downloads them at build time and serves them from this site (CSP: font-src 'self'). */
export const inter = Inter({ subsets: ['latin'], display: 'swap' });

/** Code font for IDs, property keys and protocol tags. Without this the browser fell back to Menlo/Courier. */
export const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-code' });
