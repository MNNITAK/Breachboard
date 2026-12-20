import type { Metadata } from 'next';
import { LandingPage } from './components/landing/LandingPage';

export const metadata: Metadata = {
  title: 'Breachboard · Find security flaws in your architecture before you build it',
  description:
    'Draw a system architecture and get OWASP Top 10, STRIDE and MITRE ATT&CK findings, a hardened design and a contained attack demonstration. Design-stage security analysis tool; results under independent validation.',
};

/** Public landing page. The architecture builder is at /app (sign-in required). */
export default function Home() {
  return <LandingPage />;
}
