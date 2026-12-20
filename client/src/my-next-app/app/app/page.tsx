import type { Metadata } from 'next';
import ArchitectureBuilder from '../ArchitectureBuilder';

export const metadata: Metadata = { title: 'Builder · Breachboard' };

/** The architecture builder (signed-in only; see proxy.ts). The public landing page is at /. */
export default function BuilderPage() {
  return <ArchitectureBuilder />;
}
