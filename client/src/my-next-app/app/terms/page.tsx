import type { Metadata } from 'next';
import { PolicyPage } from '../components/policy/PolicyPage';

export const metadata: Metadata = { title: 'Terms of use (draft) · Breachboard' };

/** DRAFT terms of use (remediation 1.7). */
export default function TermsPage() {
  return (
    <PolicyPage title="Terms of use" updated="20 December 2026">
      <section>
        <h2>What the service is</h2>
        <p>
          A design-level review of architecture diagrams. It is not a penetration test, a compliance audit or a
          guarantee that a system is secure. Findings, scores and lab results can be wrong or incomplete; check
          anything important independently.
        </p>
      </section>
      <section>
        <h2>Acceptable use</h2>
        <ul>
          <li>Use the live lab only through the app. Its attacks run only against the lab&apos;s own throwaway containers.</li>
          <li>Do not try to break out of the lab, attack the service or other users, or bypass rate limits or sign-in.</li>
          <li>Do not put secrets or personal data into diagrams, names or AI prompts.</li>
        </ul>
      </section>
      <section>
        <h2>Security issues</h2>
        <p>Report vulnerabilities through the contact in /.well-known/security.txt once it is published.</p>
      </section>
      <section>
        <h2>Open items for the legal review</h2>
        <ul>
          <li>Operator identity, liability limits, warranty disclaimer wording and governing law.</li>
          <li>Account termination, changes to the terms, and age requirements.</li>
        </ul>
      </section>
    </PolicyPage>
  );
}
