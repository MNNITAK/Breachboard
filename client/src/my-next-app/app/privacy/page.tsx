import type { Metadata } from 'next';
import { PolicyPage } from '../components/policy/PolicyPage';

export const metadata: Metadata = { title: 'Privacy (draft) · Breachboard' };

/** DRAFT privacy notice (remediation 1.7). Facts below must be kept in step with the code. */
export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy notice" updated="20 December 2026">
      <section>
        <h2>What we process and where it goes</h2>
        <ul>
          <li>
            <strong>Account (Clerk).</strong> Sign-in is handled by Clerk: your email address, name and, if you sign in
            with Google, your Google profile basics. Clerk stores these to run your account and sessions.
          </li>
          <li>
            <strong>Diagrams you analyse (Vercel).</strong> The diagram is sent to the analysis API, hosted on Vercel, and
            analysed in memory. The API does not store diagrams. Saved designs and history are kept in your
            browser&apos;s local storage, not on our servers.
          </li>
          <li>
            <strong>AI features (Groq).</strong> Only if you accept the AI notice and keep AI on: the diagram, the rule
            engine&apos;s findings for it and your question or description are sent to Groq for processing. You can turn
            AI off from the account menu; the web app then refuses AI requests before anything is sent.
          </li>
          <li>
            <strong>Live lab (Google Cloud).</strong> If you start a lab, the types and names of the supported
            components are sent to a lab server on Google Cloud, which builds throwaway containers. They are deleted
            when you end the lab, after 15 minutes, or at the latest after 20 minutes by an automatic cleanup.
          </li>
          <li>
            <strong>Logs and limits (Vercel, Google Cloud, Upstash if enabled).</strong> Request logs (IP address, path,
            time, status, your account id) are kept for operations and abuse prevention for the providers&apos; log
            retention periods. Rate-limit counters and single-use request ids are kept for at most a few minutes.
          </li>
        </ul>
      </section>
      <section>
        <h2>Deleting your data</h2>
        <ul>
          <li>Designs and history: delete them in the app, or clear this site&apos;s data in your browser.</li>
          <li>
            Account: open the account menu, choose Manage account, and delete your account. Clerk then removes your
            account data.
          </li>
          <li>Labs are deleted automatically (see above). Nothing from AI requests is stored by us.</li>
        </ul>
      </section>
      <section>
        <h2>Open items for the legal review</h2>
        <ul>
          <li>Data controller identity, contact address and governing law.</li>
          <li>Legal bases, international transfers (Clerk, Vercel, Groq and Google Cloud are US providers) and DPAs.</li>
          <li>Exact retention periods of each provider and a contact for privacy requests.</li>
        </ul>
      </section>
    </PolicyPage>
  );
}
