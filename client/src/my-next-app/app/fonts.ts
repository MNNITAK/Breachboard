import { Inter } from 'next/font/google';

/** Inter for the public pages. next/font downloads it at build time and serves it from this site (CSP: font-src 'self'). */
export const inter = Inter({ subsets: ['latin'], display: 'swap' });
