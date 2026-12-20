/**
 * Public landing page (served at /). Server component, no client JavaScript of its own.
 *
 * Honesty rules for this page (tests/landingPage.test.ts checks some of them): keep the
 * validation notice, no superlatives such as "audit-grade" or "catches every", no invented
 * statistics, customers or testimonials, and no claim that the tool would have stopped a real breach.
 * Mockups use real rule ids and catalogue names on an example design and are labelled as examples.
 */
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Boxes, FileText, Gauge, Landmark, Lock, ScanSearch, ShieldCheck, Workflow } from 'lucide-react';
import { SiteFrame, VALIDATION_NOTICE, btnPrimary, btnSecondary } from '../site/SiteChrome';
import {
  AccountMenu,
  AnalysisWindow,
  BenchmarkTable,
  CatalogPanel,
  ConsentNotice,
  HealingDiff,
  LabLog,
  PropertiesPanel,
  ProtocolsPanel,
  ReportPreview,
  SavedDesigns,
  ZonesPanel,
} from './mockups';

export { VALIDATION_NOTICE };

/* ---------- building blocks ---------- */

const TINTS = {
  violet: 'bg-violet-soft text-violet',
  blue: 'bg-blue-50 text-blue-800',
  teal: 'bg-teal-50 text-teal-800',
  green: 'bg-emerald-50 text-emerald-800',
  amber: 'bg-amber-50 text-amber-900',
} as const;

function Pill({ icon: Icon, tint, children }: { icon: LucideIcon; tint: keyof typeof TINTS; children: React.ReactNode }) {
  return (
    <p className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium ${TINTS[tint]}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </p>
  );
}

function Section({
  id,
  pill,
  title,
  subtitle,
  paper = false,
  children,
}: {
  id: string;
  pill: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  paper?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-14 border-t border-hair ${paper ? 'grid-paper' : 'bg-paper'}`}>
      <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-6 sm:py-28">
        <div className="flex flex-col items-center text-center">
          {pill}
          <h2 id={`${id}-title`} className="mt-4 max-w-4xl text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[44px]">
            {title}
          </h2>
          {subtitle ? <div className="mt-4 max-w-[560px] text-[16px] leading-relaxed text-ink-2 sm:text-[17px]">{subtitle}</div> : null}
        </div>
        <div className="mt-12 sm:mt-14">{children}</div>
      </div>
    </section>
  );
}

function Card({ title, text, children, className = '' }: { title: string; text: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <article className={`flex flex-col rounded-xl border border-hair bg-white p-5 shadow-[0_1px_2px_rgb(0_0_0/0.03)] sm:p-6 ${className}`}>
      <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-ink sm:text-[20px]">{title}</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{text}</p>
      {children ? <div className="mt-5 flex-1">{children}</div> : null}
    </article>
  );
}

function HeroChip({ children, tint }: { children: React.ReactNode; tint: keyof typeof TINTS }) {
  return <span className={`inline-block whitespace-nowrap rounded-md px-1.5 py-px font-medium ${TINTS[tint]}`}>{children}</span>;
}

/* ---------- content ---------- */

const STEPS: { title: string; text: string }[] = [
  { title: 'Draw', text: 'Lay out components, trust zones and the protocols between them on a canvas.' },
  { title: 'Analyse', text: 'A rule engine maps the design to OWASP Top 10, STRIDE and MITRE ATT&CK, with a risk score and recommendations.' },
  { title: 'Harden', text: 'Self-healing proposes a hardened version of the design and re-scans it to measure the difference.' },
  { title: 'Attack demonstration', text: 'Real attacks such as a port scan or SQL injection run against throwaway containers on an isolated lab VM.' },
  { title: 'Report', text: 'Save designs, keep attack history and export a PDF report to bring to a design review.' },
];

const BREACHES: { name: string; year: string; people: string; facts: string[]; question: string; source: string }[] = [
  {
    name: 'Equifax',
    year: '2017',
    people: '148 million consumers',
    facts: [
      'An Internet-facing dispute portal ran an unpatched Apache Struts flaw.',
      'Unencrypted credentials on a file share let attackers reach 48 unrelated databases.',
      'It went undetected for 76 days because a monitoring device’s certificate had expired.',
    ],
    question: 'Exposure, segmentation, where secrets live and how monitoring works are all visible on an architecture diagram.',
    source: 'US House Oversight Committee staff report, Dec 2018',
  },
  {
    name: 'Capital One',
    year: '2019',
    people: 'About 100 million US and 6 million Canadian people',
    facts: [
      'Capital One described the cause as a “configuration vulnerability”.',
      'The OCC fined it $80 million, citing a failure to assess risk before moving to the cloud.',
    ],
    question: 'Assessing the risk of a design before migrating it is the step the regulator said was missing.',
    source: 'Capital One; OCC news release 2020-101',
  },
  {
    name: 'MOVEit Transfer',
    year: '2023',
    people: 'Exploited by the CL0P ransomware gang',
    facts: ['SQL injection in an Internet-facing file-transfer web application (CVE-2023-34362).'],
    question: 'What sits on the Internet edge, and what it can reach behind it, is a design decision.',
    source: 'CISA and FBI joint advisory AA23-158A',
  },
];

const BUILT_ON: [string, string][] = [
  ['OWASP Top 10', '2021 categories'],
  ['STRIDE', 'threat categories'],
  ['MITRE ATT&CK', 'technique ids'],
  ['CWE', 'weakness ids on findings'],
  ['225', 'component types'],
  ['31', 'benchmark designs'],
];

/** Small "+" marks where grid lines cross, as on a drafting sheet. */
function Cross({ className }: { className: string }) {
  return (
    <span aria-hidden="true" className={`pointer-events-none absolute z-10 select-none text-[13px] leading-none text-neutral-400 ${className}`}>
      +
    </span>
  );
}

/* ---------- page ---------- */

export function LandingPage() {
  return (
    <SiteFrame sectionLinks>
      <main id="main">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="bg-paper">
          <div className="mx-auto max-w-[1200px] px-5 pb-20 pt-16 text-center sm:px-6 sm:pt-24">
            <h1
              id="hero-title"
              className="mx-auto max-w-[900px] text-[40px] font-semibold leading-[1.04] tracking-[-0.035em] text-ink sm:text-[56px] lg:text-[64px]"
            >
              <span className="text-ink-3">Find the security flaws</span>
              <br />
              before you build anything
            </h1>
            <p className="mx-auto mt-6 max-w-[720px] text-[17px] leading-relaxed text-ink-2 sm:text-[19px]">
              Draw your architecture, check it against <HeroChip tint="violet">OWASP Top 10</HeroChip>,{' '}
              <HeroChip tint="blue">STRIDE</HeroChip> and <HeroChip tint="teal">MITRE ATT&amp;CK</HeroChip>, then harden it
              and watch real attacks run in a contained lab.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/app" className={btnPrimary}>
                Open the app
              </Link>
              <Link href="/sign-up" className={btnSecondary}>
                Create an account
              </Link>
            </div>
            <p role="note" className="mx-auto mt-6 max-w-xl text-[13px] text-ink-3">
              <span className="mr-1.5 inline-block rounded bg-amber-50 px-1.5 py-px font-mono text-[10.5px] font-semibold uppercase tracking-wider text-amber-900 ring-1 ring-inset ring-amber-200">
                Note
              </span>
              {VALIDATION_NOTICE}
            </p>

            <div className="mt-14 sm:mt-16">
              <AnalysisWindow />
            </div>
          </div>
        </section>

        {/* What the analysis is built on (no logos: plain facts) */}
        <section aria-labelledby="built-on-title" className="bg-paper pb-20 sm:pb-24">
          <div className="mx-auto max-w-[1000px] px-5 sm:px-6">
            <h2 id="built-on-title" className="text-center font-mono text-[12px] uppercase tracking-[0.16em] text-ink-3">
              What the analysis is built on
            </h2>
            <div className="relative mt-6">
              <Cross className="-left-[4px] -top-[7px]" />
              <Cross className="-right-[4px] -top-[7px]" />
              <Cross className="-bottom-[6px] -left-[4px]" />
              <Cross className="-bottom-[6px] -right-[4px]" />
              <dl className="grid grid-cols-2 border-l border-t border-hair bg-white sm:grid-cols-3">
                {BUILT_ON.map(([value, label]) => (
                  <div key={value} className="relative flex flex-col items-center justify-center border-b border-r border-hair px-3 py-6 text-center">
                    <dt className="order-last mt-1 text-[13px] text-ink-3">{label}</dt>
                    <dd className="text-[20px] font-semibold tracking-[-0.02em] text-ink sm:text-[22px]">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* How it works */}
        <Section
          id="how-it-works"
          paper
          pill={<Pill icon={Workflow} tint="violet">How it works</Pill>}
          title="From a sketch to evidence"
          subtitle="Threat modelling usually lives in a document nobody updates. Here it stays attached to the diagram, so the design is checked again every time it changes."
        >
          <ol className="grid gap-4 md:grid-cols-6">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className={`rounded-xl border border-hair bg-white p-6 shadow-[0_1px_2px_rgb(0_0_0/0.03)] ${i < 3 ? 'md:col-span-2' : 'md:col-span-3'}`}
              >
                <p className="font-mono text-[13px] text-violet" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </p>
                <h3 className="mt-2 text-[20px] font-semibold tracking-[-0.02em] text-ink">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{s.text}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* Model */}
        <Section
          id="model"
          pill={<Pill icon={Boxes} tint="blue">Model</Pill>}
          title="Draw the system you actually run"
          subtitle="Not generic boxes: real component types, trust zones and protocols, each with detailed security properties."
        >
          <div className="grid gap-5 lg:grid-cols-3">
            <Card
              className="lg:col-span-2"
              title="Properties that mean something"
              text="Every component carries detailed settings, from network exposure to how it authenticates and where it sends logs."
            >
              <PropertiesPanel />
            </Card>
            <Card title="225 component types" text="Web servers, databases, Kubernetes, IoT/OT, SaaS and AI components.">
              <CatalogPanel />
            </Card>
            <Card title="Trust zones" text="Frames such as Internet, DMZ and private subnet show where each boundary is.">
              <ZonesPanel />
            </Card>
            <Card
              className="lg:col-span-2"
              title="Real protocols on every connection"
              text="HTTPS, mTLS, MySQL over TLS and many more, so a plaintext hop across a boundary is visible."
            >
              <ProtocolsPanel />
            </Card>
          </div>
        </Section>

        {/* Harden and test */}
        <Section
          id="harden"
          paper
          pill={<Pill icon={ShieldCheck} tint="green">Harden and test</Pill>}
          title="See the fix, then see the attack"
          subtitle="Self-healing proposes a hardened design and measures the difference. The Attack Lab runs real attacks against throwaway containers."
        >
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Self-healing" text="A hardened version of your design, re-scanned and compared side by side with the original.">
              <HealingDiff />
            </Card>
            <Card
              title="Attack demonstration"
              text={
                <>
                  Real containers on an isolated lab VM. Lab networks are firewalled from the host, and labs are cleaned up
                  automatically. Today the lab is built from a fixed template, not from your exact design, so treat it as an
                  attack demonstration.
                </>
              }
            >
              <LabLog />
            </Card>
          </div>
        </Section>

        {/* Why design-stage */}
        <Section
          id="why"
          pill={<Pill icon={Landmark} tint="amber">Why design-stage</Pill>}
          title="Many breaches start as a decision on a diagram"
          subtitle={
            <>
              A flaw found while the system is still a drawing costs a conversation and an edit; found in production it costs
              far more. Some of the best-documented breaches involved design-level weaknesses.
            </>
          }
        >
          <div className="grid gap-5 lg:grid-cols-3">
            {BREACHES.map((b) => (
              <article key={b.name} className="flex flex-col rounded-xl border border-hair bg-white p-6 shadow-[0_1px_2px_rgb(0_0_0/0.03)]">
                <p className="font-mono text-[13px] text-violet">{b.year}</p>
                <h3 className="mt-1 text-[20px] font-semibold tracking-[-0.02em] text-ink">{b.name}</h3>
                <p className="mt-0.5 text-[14px] text-ink-2">{b.people}</p>
                <ul className="mt-4 space-y-2 text-[14.5px] leading-relaxed text-ink">
                  {b.facts.map((f) => (
                    <li key={f} className="flex gap-2.5">
                      <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-ink-3" aria-hidden="true" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 rounded-md border border-hair bg-paper px-3 py-2 text-[13.5px] leading-relaxed text-ink-2">
                  <span className="font-semibold text-ink">Design question: </span>
                  {b.question}
                </p>
                <p className="mt-auto pt-4 font-mono text-[11.5px] text-ink-3">Source: {b.source}</p>
              </article>
            ))}
          </div>
          <p className="mt-6 text-center text-[14px] text-ink-3">
            These cases explain why the problem matters. We do not claim Breachboard would have stopped any of them.
          </p>
        </Section>

        {/* AI and data */}
        <Section
          id="ai-and-data"
          paper
          pill={<Pill icon={Lock} tint="teal">AI and your data</Pill>}
          title="AI is optional, and off until you say so"
          subtitle="The Security Copilot, AI suggestions and architecture generation use Groq. You see a data notice first, and data is sent only with your consent."
        >
          <div className="grid gap-5 lg:grid-cols-3">
            <Card
              className="lg:col-span-2"
              title="Notice first, consent before anything is sent"
              text="Before any AI feature runs you see what would be sent and to whom. Without consent, nothing is sent."
            >
              <ConsentNotice />
            </Card>
            <Card title="An off switch" text="Turn AI off from the account menu at any time. The rule-based analysis works without it.">
              <AccountMenu />
            </Card>
          </div>
          <p className="mt-6 text-center text-[14px] text-ink-3">
            Every service that receives data is listed in the{' '}
            <Link href="/privacy" className="text-violet underline underline-offset-4 hover:text-ink">
              privacy notice (draft)
            </Link>
            .
          </p>
        </Section>

        {/* Honest status */}
        <Section
          id="status"
          pill={<Pill icon={Gauge} tint="amber">Honest status</Pill>}
          title="How we measure it, and where it stands"
          subtitle={<p>{VALIDATION_NOTICE}</p>}
        >
          <div className="grid gap-5 lg:grid-cols-3">
            <Card
              className="lg:col-span-2"
              title="A public benchmark"
              text="The analysis is measured against 31 designs kept in the repository: good designs, bad designs and reconstructions of real breaches, each labelled with the issues it should raise."
            >
              <BenchmarkTable />
            </Card>
            <Card title="Not accurate enough to rely on alone" text="Current results show the engine still misses a significant share of real issues and raises many findings that are not real problems.">
              <ul className="space-y-3 text-[14.5px] leading-relaxed text-ink">
                <li className="flex gap-2.5">
                  <ScanSearch className="mt-0.5 h-4 w-4 shrink-0 text-violet" aria-hidden="true" />
                  Use it to start a security conversation, not to end one.
                </li>
                <li className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet" aria-hidden="true" />
                  Findings, scores and lab results should be reviewed by a person who knows the system.
                </li>
                <li className="flex gap-2.5">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet" aria-hidden="true" />
                  It is not a penetration test, a compliance audit or a guarantee that a system is secure.
                </li>
              </ul>
            </Card>
            <Card title="Reports for a person to review" text="Export a PDF of the findings to bring to a design review.">
              <ReportPreview />
            </Card>
            <Card
              className="lg:col-span-2"
              title="Saved designs and attack history"
              text="Pick up where you left off: designs and past lab runs are saved in the app, in your browser’s storage."
            >
              <SavedDesigns />
            </Card>
          </div>
        </Section>

        {/* Closing call to action */}
        <section aria-labelledby="cta-title" className="grid-paper border-t border-hair">
          <div className="mx-auto max-w-[1200px] px-5 py-24 text-center sm:px-6">
            <h2 id="cta-title" className="text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[44px]">
              Bring a threat model to your next design review
            </h2>
            <p className="mx-auto mt-4 max-w-[560px] text-[17px] leading-relaxed text-ink-2">
              Sketch the architecture you are planning and see what the analysis raises, before the first line of
              infrastructure code.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/app" className={btnPrimary}>
                Open the app <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/sign-in" className={btnSecondary}>
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>
    </SiteFrame>
  );
}
