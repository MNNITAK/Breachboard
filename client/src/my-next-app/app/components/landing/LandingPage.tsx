/**
 * Public landing page (served at /). Server component, no client JavaScript of its own.
 *
 * Honesty rules for this page (tests/landingPage.test.ts checks some of them): keep the
 * validation notice, no superlatives such as "audit-grade" or "catches every", no invented
 * statistics, customers or testimonials, and no claim that the tool would have stopped a real breach.
 */
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  Bot,
  Boxes,
  CircleCheck,
  Container,
  Eye,
  FileText,
  FlaskConical,
  Gauge,
  History,
  Lock,
  Network,
  PenTool,
  Scale,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { HeroDiagram } from './HeroDiagram';

export const VALIDATION_NOTICE = 'Design-stage security analysis tool; results under independent validation.';

const PIPELINE: { icon: LucideIcon; step: string; title: string; text: string; color: string }[] = [
  {
    icon: PenTool,
    step: '01',
    title: 'Draw',
    text: 'Lay out components, trust zones and the protocols between them on a canvas.',
    color: 'text-sky-300 bg-sky-400/10 ring-sky-400/30',
  },
  {
    icon: ScanSearch,
    step: '02',
    title: 'Analyse',
    text: 'A rule engine maps the design to OWASP Top 10, STRIDE and MITRE ATT&CK, with a risk score.',
    color: 'text-indigo-300 bg-indigo-400/10 ring-indigo-400/30',
  },
  {
    icon: Wrench,
    step: '03',
    title: 'Harden',
    text: 'Self-healing proposes a hardened version and re-scans it, so you see the difference.',
    color: 'text-emerald-300 bg-emerald-400/10 ring-emerald-400/30',
  },
  {
    icon: Swords,
    step: '04',
    title: 'Attack demonstration',
    text: 'Real attacks such as a port scan or SQL injection run against throwaway lab containers.',
    color: 'text-rose-300 bg-rose-400/10 ring-rose-400/30',
  },
  {
    icon: FileText,
    step: '05',
    title: 'Report',
    text: 'Save designs, keep attack history and export a PDF report to discuss with your team.',
    color: 'text-amber-300 bg-amber-400/10 ring-amber-400/30',
  },
];

const BREACHES: { name: string; year: string; people: string; facts: string[]; lesson: string; source: string }[] = [
  {
    name: 'Equifax',
    year: '2017',
    people: '148 million consumers',
    facts: [
      'An Internet-facing dispute portal ran an unpatched Apache Struts flaw.',
      'Unencrypted credentials on a file share let attackers reach 48 unrelated databases.',
      'It went undetected for 76 days because a monitoring device’s certificate had expired.',
    ],
    lesson: 'Exposure, segmentation, secret storage and monitoring are all decided on the architecture diagram.',
    source: 'US House Oversight Committee staff report, December 2018',
  },
  {
    name: 'Capital One',
    year: '2019',
    people: 'About 100 million US and 6 million Canadian people',
    facts: [
      'Capital One described the cause as a “configuration vulnerability”.',
      'The OCC fined it $80 million, citing a failure to assess risk before moving to the cloud.',
    ],
    lesson: 'Assessing the risk of a design before migrating it was the step the regulator said was missing.',
    source: 'Capital One; OCC news release 2020-101',
  },
  {
    name: 'MOVEit Transfer',
    year: '2023',
    people: 'Exploited by the CL0P ransomware gang',
    facts: [
      'SQL injection in an Internet-facing file-transfer web application (CVE-2023-34362).',
    ],
    lesson: 'What sits on the Internet edge, and what it can reach behind it, is a design decision.',
    source: 'CISA and FBI joint advisory AA23-158A',
  },
];

const FEATURES: { icon: LucideIcon; title: string; text: string; points: string[] }[] = [
  {
    icon: Boxes,
    title: 'A canvas that speaks infrastructure',
    text: 'Model the system you actually run, not a generic box diagram.',
    points: [
      '225 component types: web servers, databases, Kubernetes, IoT/OT, SaaS and AI components',
      'Trust-zone frames such as Internet, DMZ and private subnet',
      'Connections with real protocols (HTTPS, mTLS, MySQL over TLS…), each with detailed security properties',
    ],
  },
  {
    icon: ShieldAlert,
    title: 'Rule-based threat analysis',
    text: 'Explicit rules check the design itself; the analysis does not need AI.',
    points: [
      'OWASP Top 10 findings, STRIDE threats and MITRE ATT&CK techniques',
      'A risk score for the whole design',
      'A recommendation for each finding',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Self-healing designs',
    text: 'Go from “what is wrong” to “what would better look like”.',
    points: [
      'Proposes a hardened version of your design',
      'Re-scans the proposal and measures the difference',
      'Compare before and after side by side',
    ],
  },
  {
    icon: FlaskConical,
    title: 'Attack Lab',
    text: 'See an attack happen instead of reading about it.',
    points: [
      'Builds a small set of real containers on an isolated lab VM',
      'Runs real attacks such as a port scan and SQL injection',
      'Lab networks are firewalled from the host, and everything is cleaned up automatically',
    ],
  },
  {
    icon: Sparkles,
    title: 'Optional AI assistance',
    text: 'Ask questions about your design in plain language, if you choose to.',
    points: [
      'Security Copilot to discuss findings',
      'AI suggestions and architecture generation from a description',
      'Off until you accept the data notice; you can turn it off at any time',
    ],
  },
  {
    icon: History,
    title: 'Keep and share your work',
    text: 'Pick up where you left off and bring the results to a review.',
    points: ['Saved designs', 'Attack history', 'PDF reports'],
  },
];

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 border-t border-line">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300">{eyebrow}</p>
        <h2 id={`${id}-title`} className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          {title}
        </h2>
        {intro ? <div className="mt-4 max-w-3xl text-base leading-relaxed text-zinc-300">{intro}</div> : null}
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}

const primaryBtn =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-[0_1px_0_0_rgb(255_255_255/0.15)_inset,0_8px_24px_-8px_rgb(99_102_241/0.7)] transition-colors hover:bg-accent-hover';
const secondaryBtn =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-2 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-surface-3 hover:text-white';

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <rect x="1" y="1" width="30" height="30" rx="8" fill="#14171e" stroke="#6366f1" strokeOpacity="0.7" />
        <path d="M16 6 L25 10 V16 C25 21.5 21 25 16 27 C11 25 7 21.5 7 16 V10 Z" fill="#6366f1" fillOpacity="0.25" stroke="#a5b4fc" strokeWidth="1.5" />
        <path d="M11.5 16.5 L14.8 19.5 L20.5 13" fill="none" stroke="#e0e7ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-base font-semibold tracking-tight text-white">Breachboard</span>
    </span>
  );
}

export function LandingPage() {
  return (
    <div className="h-screen overflow-y-auto scroll-smooth bg-canvas text-zinc-200">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/" aria-label="Breachboard home" className="rounded-md">
            <Logo />
          </Link>
          <ul className="hidden items-center gap-6 text-sm text-zinc-300 md:flex">
            <li><a className="hover:text-white" href="#how-it-works">How it works</a></li>
            <li><a className="hover:text-white" href="#why">Why design-stage</a></li>
            <li><a className="hover:text-white" href="#features">Features</a></li>
            <li><a className="hover:text-white" href="#status">Honest status</a></li>
          </ul>
          <div className="flex items-center gap-2">
            <Link href="/sign-in" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:text-white sm:inline-flex">
              Sign in
            </Link>
            <Link href="/app" className={primaryBtn.replace('px-5', 'px-4').replace('py-2.5', 'py-2')}>
              Open the app
            </Link>
          </div>
        </nav>
      </header>

      <main id="main">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(60% 50% at 20% 0%, rgb(99 102 241 / 0.20), transparent 70%), radial-gradient(40% 40% at 90% 30%, rgb(244 114 182 / 0.10), transparent 70%)',
            }}
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pb-24 pt-16 sm:pt-24 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface-2/70 px-3 py-1 text-xs font-medium text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Threat modelling for architecture diagrams
              </p>
              <h1 id="hero-title" className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
                Find the security flaws in your architecture{' '}
                <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-pink-300 bg-clip-text text-transparent">
                  before you build it.
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-zinc-300">
                Draw your system, its trust zones and the protocols between them. Breachboard checks the design against
                OWASP Top 10, STRIDE and MITRE ATT&amp;CK, proposes a hardened version, and lets you watch real attacks
                play out in a contained lab.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/app" className={primaryBtn}>
                  Open the app <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link href="/sign-up" className={secondaryBtn}>
                  Create an account
                </Link>
              </div>
              <p
                role="note"
                className="mt-8 flex max-w-xl items-start gap-2.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-100"
              >
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>{VALIDATION_NOTICE}</span>
              </p>
            </div>
            <div className="lg:pl-6">
              <HeroDiagram />
            </div>
          </div>

          {/* What is in the box: counts of the product itself, not usage statistics */}
          <div className="relative border-t border-line bg-surface/60">
            <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-px px-6 lg:grid-cols-4">
              {[
                ['225', 'component types on the canvas'],
                ['3', 'frameworks: OWASP Top 10, STRIDE, MITRE ATT&CK'],
                ['5', 'steps from drawing to report'],
                ['31', 'public benchmark designs it is measured against'],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col gap-1 py-6 pr-4">
                  <dt className="text-sm text-zinc-400">{label}</dt>
                  <dd className="order-first text-2xl font-semibold tracking-tight text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Pipeline */}
        <Section
          id="how-it-works"
          eyebrow="How it works"
          title="From a sketch to evidence, in one place"
          intro={
            <p>
              Threat modelling usually lives in a document nobody updates. Breachboard keeps it attached to the diagram, so
              the design can be checked again every time it changes.
            </p>
          }
        >
          <ol className="relative grid gap-4 md:grid-cols-5">
            <li aria-hidden="true" className="pointer-events-none absolute left-[10%] right-[10%] top-9 hidden h-px bg-gradient-to-r from-sky-400/50 via-indigo-400/50 to-amber-400/50 md:block" />
            {PIPELINE.map(({ icon: Icon, step, title, text, color }) => (
              <li key={step} className="relative rounded-xl border border-line bg-surface-2 p-5">
                <div className="flex items-center justify-between">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${color}`}>
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs text-zinc-500" aria-hidden="true">{step}</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-white">
                  <span className="sr-only">Step {Number(step)}: </span>
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{text}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* Why design-stage */}
        <Section
          id="why"
          eyebrow="Why design-stage security matters"
          title="Many breaches start as a decision on a diagram"
          intro={
            <>
              <p>
                A flaw found while the system is still a drawing costs a conversation and an edit. The same flaw found in
                production costs a migration, an incident, or worse. Some of the best-documented breaches involved
                design-level weaknesses: what was exposed to the Internet, how networks were segmented, where secrets were
                kept, and whether anyone would notice.
              </p>
              <p className="mt-3 text-sm text-zinc-400">
                These cases explain why the problem matters. We do not claim Breachboard would have stopped any of them.
              </p>
            </>
          }
        >
          <div className="grid gap-5 lg:grid-cols-3">
            {BREACHES.map((b) => (
              <article key={b.name} className="flex flex-col rounded-xl border border-line bg-surface-2/60 p-6">
                <header>
                  <p className="font-mono text-xs text-rose-300">{b.year}</p>
                  <h3 className="mt-1 text-xl font-semibold text-white">{b.name}</h3>
                  <p className="mt-1 text-sm text-zinc-300">{b.people}</p>
                </header>
                <ul className="mt-4 space-y-2 text-sm leading-relaxed text-zinc-300">
                  {b.facts.map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-rose-300" aria-hidden="true" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 rounded-lg bg-white/[0.04] px-3 py-2 text-sm text-indigo-100">
                  <span className="font-semibold">Design question: </span>
                  {b.lesson}
                </p>
                <p className="mt-auto pt-4 text-xs text-zinc-400">
                  <span className="font-semibold text-zinc-300">Source: </span>
                  {b.source}
                </p>
              </article>
            ))}
          </div>
        </Section>

        {/* Features */}
        <Section
          id="features"
          eyebrow="What you get"
          title="Everything from the first box to the final report"
        >
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, points }) => (
              <article key={title} className="rounded-xl border border-line bg-surface-2/60 p-6 transition-colors hover:border-line-strong">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-indigo-300 ring-1 ring-indigo-400/30">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-1 text-sm text-zinc-400">{text}</p>
                <ul className="mt-4 space-y-2 text-sm text-zinc-300">
                  {points.map((p) => (
                    <li key={p} className="flex gap-2">
                      <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="mt-8 grid gap-5 rounded-xl border border-rose-400/20 bg-rose-500/[0.05] p-6 md:grid-cols-[auto_1fr]">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-400/10 text-rose-300 ring-1 ring-rose-400/30">
              <Container className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-white">About the Attack Lab</h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">
                Today the lab is built from a fixed template, not from your exact design, so treat it as an attack
                demonstration of the kind of weakness your design has. Attacks only target the lab&apos;s own throwaway
                containers: lab networks are firewalled from the host, and labs are removed automatically.
              </p>
            </div>
          </div>
        </Section>

        {/* AI and data */}
        <Section
          id="ai-and-data"
          eyebrow="AI and your data"
          title="AI is optional, and you decide what leaves the app"
        >
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Eye,
                title: 'Notice first',
                text: 'Before any AI feature runs, you see a data notice explaining what would be sent and to whom.',
              },
              {
                icon: Lock,
                title: 'Sent only with consent',
                text: 'With your consent, the design, its findings and your question are sent to Groq to generate the answer. Without it, nothing is sent.',
              },
              {
                icon: Bot,
                title: 'Off switch',
                text: 'Turn AI off from the account menu at any time. The rule-based analysis works without it.',
              },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-xl border border-line bg-surface-2/60 p-6">
                <Icon className="h-5 w-5 text-indigo-300" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-white">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-300">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-zinc-400">
            Details of every service that receives data are in the{' '}
            <Link href="/privacy" className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200">
              privacy notice (draft)
            </Link>
            .
          </p>
        </Section>

        {/* Honest status */}
        <Section
          id="status"
          eyebrow="Honest status"
          title="How we measure it, and where it stands"
          intro={<p>{VALIDATION_NOTICE}</p>}
        >
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-2/60 p-6">
              <Scale className="h-5 w-5 text-indigo-300" aria-hidden="true" />
              <h3 className="mt-3 text-base font-semibold text-white">A public benchmark</h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">
                The analysis is measured against a benchmark of 31 designs kept in the repository: good designs, bad
                designs, and reconstructions of real breaches, each labelled with the issues it should raise. The labels
                are provisional and still need external review.
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.06] p-6">
              <Gauge className="h-5 w-5 text-amber-300" aria-hidden="true" />
              <h3 className="mt-3 text-base font-semibold text-white">Not accurate enough to rely on alone</h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">
                Current results show the engine still misses a significant share of real issues and raises many findings
                that are not real problems. Use it to start a security conversation, not to end one.
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2/60 p-6">
              <Network className="h-5 w-5 text-indigo-300" aria-hidden="true" />
              <h3 className="mt-3 text-base font-semibold text-white">A person reviews the findings</h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">
                Findings, scores and lab results should be reviewed by someone who knows the system. Breachboard is not a
                penetration test, a compliance audit or a guarantee that a system is secure.
              </p>
            </div>
          </div>
        </Section>

        {/* Closing call to action */}
        <section aria-labelledby="cta-title" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <div
              className="relative overflow-hidden rounded-2xl border border-line-strong px-8 py-12 text-center sm:px-16"
              style={{
                background:
                  'radial-gradient(70% 120% at 50% 0%, rgb(99 102 241 / 0.22), transparent 70%), var(--color-surface)',
              }}
            >
              <h2 id="cta-title" className="text-3xl font-semibold tracking-tight text-white">
                Bring your next design review a threat model
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-zinc-300">
                Sketch the architecture you are planning and see what the analysis raises, before the first line of
                infrastructure code.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/app" className={primaryBtn}>
                  Open the app <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link href="/sign-in" className={secondaryBtn}>
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Logo />
            <p className="mt-2 text-xs">{VALIDATION_NOTICE}</p>
          </div>
          <nav aria-label="Legal">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              <li>
                <Link href="/privacy" className="underline-offset-4 hover:text-white hover:underline">
                  Privacy (draft)
                </Link>
              </li>
              <li>
                <Link href="/terms" className="underline-offset-4 hover:text-white hover:underline">
                  Terms (draft)
                </Link>
              </li>
              <li>
                <Link href="/app" className="underline-offset-4 hover:text-white hover:underline">
                  Open the app
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
