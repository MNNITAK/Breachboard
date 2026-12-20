/**
 * Product mockups for the landing page, drawn in HTML/CSS/SVG (no images, so the CSP is unaffected).
 * They use real Breachboard rule ids, catalogue property names and protocol labels, on an example
 * design. They are illustrations of the interface, not results of a real scan, and say so.
 */
import type { ReactNode } from 'react';

type Sev = 'Critical' | 'High' | 'Medium' | 'STRIDE' | 'ATT&CK';

const SEV_STYLE: Record<Sev, string> = {
  Critical: 'bg-red-50 text-red-700 ring-red-200',
  High: 'bg-orange-50 text-orange-700 ring-orange-200',
  Medium: 'bg-amber-50 text-amber-800 ring-amber-200',
  STRIDE: 'bg-violet-50 text-violet-700 ring-violet-200',
  'ATT&CK': 'bg-sky-50 text-sky-800 ring-sky-200',
};

export function Chip({ kind, children }: { kind: Sev; children?: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${SEV_STYLE[kind]}`}>
      {children ?? kind}
    </span>
  );
}

const mono = 'font-mono';

/** Frame used around every embedded mockup. */
export function Frame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-lg border border-hair bg-white text-[12px] text-ink ${className}`}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Hero: the analysis screen                                           */
/* ------------------------------------------------------------------ */

const FINDINGS: { sev: Sev; id: string; title: string }[] = [
  { sev: 'Critical', id: 'OWASP-A02-001', title: 'Unencrypted Database Connection' },
  { sev: 'Critical', id: 'OWASP-A09-001', title: 'No Security Logging or SIEM' },
  { sev: 'High', id: 'OWASP-A01-002', title: 'Direct Database Access Without API Gateway' },
  { sev: 'High', id: 'OWASP-A07-002', title: 'No Rate Limiting - Brute Force Attack Risk' },
  { sev: 'Medium', id: 'OWASP-A04-002', title: 'Single Point of Failure - No Database Redundancy' },
  { sev: 'Medium', id: 'OWASP-A06-002', title: 'No Patch Management System' },
  { sev: 'STRIDE', id: 'STRIDE-T-001', title: 'Unencrypted Data Flow from Web server' },
  { sev: 'ATT&CK', id: 'T1557', title: 'Man-in-the-Middle' },
];

function CanvasSvg() {
  // Drawn close to the size it is shown at (the canvas column is ~430-560px wide), so the
  // text renders at 11-13px instead of being scaled down to ~7px.
  const box = (x: number, y: number, w: number, title: string, sub: string, dot: string, selected = false) => (
    <g>
      <rect x={x} y={y} width={w} height={42} rx={7} fill="#fff" stroke={selected ? '#6d28d9' : '#d4d4d4'} strokeWidth={selected ? 1.5 : 1} />
      <rect x={x + 8} y={y + 13} width={16} height={16} rx={4} fill={dot} fillOpacity={0.14} />
      <circle cx={x + 16} cy={y + 21} r={3.5} fill={dot} />
      <text x={x + 31} y={y + 19} fontSize={13} fontWeight={600} fill="#171717">{title}</text>
      <text x={x + 31} y={y + 33} fontSize={11} fill="#6b6b6b">{sub}</text>
    </g>
  );
  const zone = (x: number, y: number, w: number, h: number, label: string, color: string, fill: string) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={fill} stroke={color} strokeOpacity={0.55} strokeDasharray="4 3" />
      <text x={x + 10} y={y + 18} fontSize={11} fontWeight={600} fill={color}>{label}</text>
    </g>
  );
  const label = (x: number, y: number, text: string, bad = false) => (
    <g>
      <rect x={x - text.length * 3.05 - 6} y={y - 9} width={text.length * 6.1 + 12} height={17} rx={4} fill={bad ? '#fef2f2' : '#fff'} stroke={bad ? '#fca5a5' : '#e5e5e5'} />
      <text x={x} y={y + 3.5} fontSize={10} textAnchor="middle" fill={bad ? '#b91c1c' : '#525252'} style={{ fontFamily: 'var(--font-mono)' }}>{text}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 470 316" className="mx-auto block h-auto w-full max-w-[540px]" role="img" aria-labelledby="canvas-title">
      <title id="canvas-title">
        Example design: a browser on the Internet reaches a WAF and a web server in a DMZ, which call an orders API and a MySQL
        database in a private subnet. The web server to database connection uses plaintext MySQL and is selected.
      </title>
      {zone(8, 20, 110, 284, 'Internet', '#b45309', '#fffbeb')}
      {zone(130, 20, 150, 284, 'DMZ', '#0f766e', '#f0fdfa')}
      {zone(292, 20, 170, 284, 'Private subnet', '#1d4ed8', '#eff6ff')}
      <g fill="none" strokeWidth={1.25}>
        <path d="M116,181 C128,181 128,101 140,101" stroke="#a3a3a3" />
        <path d="M205,122 L205,200" stroke="#a3a3a3" />
        <path d="M270,214 C286,214 286,101 302,101" stroke="#a3a3a3" />
        <path d="M270,228 C286,228 286,251 302,251" stroke="#dc2626" strokeWidth={1.75} strokeDasharray="4 3" />
      </g>
      {box(14, 160, 102, 'Browser', 'Web browser', '#0284c7')}
      {box(140, 80, 130, 'WAF', 'Web app firewall', '#db2777')}
      {box(140, 200, 130, 'Web server', 'Compute', '#7c3aed')}
      {box(302, 80, 150, 'Orders API', 'Kubernetes pod', '#7c3aed')}
      {box(302, 230, 150, 'Customer DB', 'Relational DB (SQL)', '#059669', true)}
      {label(128, 141, 'HTTPS')}
      {label(205, 161, 'HTTPS')}
      {label(286, 157, 'mTLS')}
      {label(300, 288, 'MySQL (plaintext)', true)}
      <circle cx={286} cy={240} r={7} fill="#dc2626" />
      <text x={286} y={244} fontSize={10} fontWeight={700} textAnchor="middle" fill="#fff">!</text>
    </svg>
  );
}

export function AnalysisWindow() {
  return (
    <div className="overflow-hidden rounded-xl border border-hair bg-white text-left text-[12px] text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04),0_24px_60px_-24px_rgb(0_0_0/0.18)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hair px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-ink-3">
            Design: <span className="font-semibold text-ink">checkout-service</span>
          </span>
          <span className="hidden items-center gap-1 sm:flex" aria-hidden="true">
            <span className="rounded-md bg-neutral-100 px-2 py-1 font-medium">Findings</span>
            <span className="px-2 py-1 text-ink-3">STRIDE</span>
            <span className="px-2 py-1 text-ink-3">ATT&amp;CK</span>
            <span className="px-2 py-1 text-ink-3">Self-healing</span>
          </span>
        </div>
        <span className="rounded border border-hair bg-paper px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ink-3">
          Example design
        </span>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,280px)]">
        {/* Findings list */}
        <div className="border-b border-hair lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-hair px-4 py-2 text-[11px] font-semibold">
            <span>Findings</span>
            <span className="font-normal text-ink-3">OWASP · STRIDE · ATT&amp;CK</span>
          </div>
          <ol>
            {FINDINGS.map((f, i) => (
              <li
                key={f.id}
                className={`flex items-start gap-2.5 border-b border-hair/70 px-4 py-2 last:border-b-0 ${i === 0 ? 'bg-violet-soft/60' : ''}`}
              >
                <span className="w-3 shrink-0 pt-px text-right text-ink-3">{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <Chip kind={f.sev} />
                    <span className={`${mono} text-[10.5px] text-violet`}>{f.id}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-[12px]">{f.title}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* Canvas */}
        <div className="hidden border-r border-hair bg-[radial-gradient(#e7e5e4_1px,transparent_1px)] p-3 [background-size:14px_14px] lg:block">
          <CanvasSvg />
        </div>

        {/* Details */}
        <div className="p-4">
          <div className="flex items-center gap-1.5">
            <Chip kind="Critical" />
            <span className={`${mono} text-[10.5px] text-violet`}>OWASP-A02-001</span>
          </div>
          <h3 className="mt-1.5 text-[14px] font-semibold leading-snug">Unencrypted Database Connection</h3>
          <dl className="mt-3 space-y-1.5 text-[11.5px]">
            {[
              ['Connection', 'Web server → Customer DB'],
              ['Protocol', 'MySQL / MariaDB (plaintext)'],
              ['Crosses', 'DMZ → Private subnet'],
              ['OWASP', 'A02:2021 Cryptographic Failures'],
              ['CWE', 'CWE-319'],
              ['STRIDE', 'Tampering (STRIDE-T-001)'],
              ['ATT&CK', 'T1557 Man-in-the-Middle'],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[72px_1fr] gap-2">
                <dt className="text-ink-3">{k}</dt>
                <dd className={k === 'CWE' ? mono : ''}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 rounded-md border border-hair bg-paper p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-3">Mitigation</p>
            <p className="mt-1 text-[11.5px] leading-relaxed">
              Enable TLS for database connections: switch the connection to <span className={mono}>MySQL / MariaDB over TLS</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Model section                                                       */
/* ------------------------------------------------------------------ */

export function PropertiesPanel() {
  const groups: { name: string; rows: [string, string, boolean?][] }[] = [
    {
      name: 'basic',
      rows: [['basic.engine', 'MySQL']],
    },
    {
      name: 'security',
      rows: [
        ['security.network_exposure', 'Public endpoint (open)', true],
        ['security.auth_method', 'Password (MD5/legacy)'],
        ['security.tls_in_transit', 'TLS 1.2+'],
        ['security.encryption_at_rest', 'Provider-managed keys'],
      ],
    },
    {
      name: 'backup_recovery / monitoring',
      rows: [
        ['backup_recovery.backup_frequency', 'Daily'],
        ['monitoring.log_sink', 'SIEM'],
      ],
    },
  ];
  return (
    <Frame>
      <div className="flex items-center gap-1.5 border-b border-hair px-3.5 py-2 text-ink-3">
        <span>Designs</span>/<span>customer-portal</span>/<span className="font-semibold text-ink">Customer database</span>
      </div>
      <div className="px-3.5 pb-3 pt-3">
        <p className="text-[15px] font-semibold">
          Customer database <span className="ml-1 text-[12px] font-normal text-ink-3">Relational database (SQL)</span>
        </p>
        <p className={`${mono} mt-0.5 text-[10.5px] text-ink-3`}>type: relational_database · zone: public_subnet</p>
        <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {groups.map((g) => (
            <div key={g.name} className={g.name === 'security' ? 'sm:row-span-2' : ''}>
              <p className="mb-1 text-[11px] font-semibold">{g.name}</p>
              <dl>
                {g.rows.map(([k, v, hot]) => (
                  <div
                    key={k}
                    className={`grid grid-cols-[1fr_auto] items-center gap-3 border-t border-hair py-1.5 ${hot ? '-mx-1.5 border-l-2 border-l-violet bg-violet-soft/60 px-1.5' : ''}`}
                  >
                    <dt className={`${mono} truncate text-[10.5px] text-ink-2`}>{k}</dt>
                    <dd className="rounded border border-hair bg-white px-1.5 py-px text-[11px]">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

export function CatalogPanel() {
  const groups: [string, string[]][] = [
    ['Compute & runtime', ['Web server', 'Kubernetes pod', 'Kubernetes cluster']],
    ['Data & storage', ['Relational database (SQL)', 'Vector database']],
    ['AI & machine learning', ['Hosted LLM API', 'Self-hosted model server']],
    ['Industrial, IoT & specialised', ['PLC', 'Historian']],
    ['External services', ['SaaS application']],
  ];
  return (
    <Frame>
      <div className="border-b border-hair px-3 py-2">
        <div className="rounded-md border border-hair bg-paper px-2 py-1 text-ink-3">Search 225 components…</div>
      </div>
      <div className="space-y-2.5 px-3 py-2.5">
        {groups.map(([name, items]) => (
          <div key={name}>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-3">{name}</p>
            <ul className="mt-1 flex flex-wrap gap-1">
              {items.map((i) => (
                <li key={i} className="rounded border border-hair bg-white px-1.5 py-0.5 text-[11px]">
                  {i}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Frame>
  );
}

export function ZonesPanel() {
  const node = (label: string) => (
    <span className="block rounded border border-hair bg-white px-1.5 py-1 text-center text-[10.5px] shadow-sm">{label}</span>
  );
  return (
    <Frame className="p-3">
      <div className="grid grid-cols-[0.8fr_1fr_1.2fr] gap-2">
        <div className="rounded-md border border-dashed border-amber-600/60 bg-amber-50/60 p-1.5">
          <p className="text-[10px] font-semibold text-amber-800">Internet</p>
          <div className="mt-6">{node('Browser')}</div>
        </div>
        <div className="rounded-md border border-dashed border-teal-700/60 bg-teal-50/60 p-1.5">
          <p className="text-[10px] font-semibold text-teal-800">DMZ</p>
          <div className="mt-2 space-y-2">
            {node('WAF')}
            {node('Web server')}
          </div>
        </div>
        <div className="rounded-md border border-dashed border-blue-700/60 bg-blue-50/60 p-1.5">
          <p className="text-[10px] font-semibold text-blue-800">Private subnet</p>
          <div className="mt-2 rounded border border-dashed border-blue-700/40 p-1">
            <p className="text-[9.5px] font-semibold text-blue-800">Data subnet</p>
            <div className="mt-1">{node('Customer DB')}</div>
          </div>
        </div>
      </div>
      <p className={`${mono} mt-2.5 text-[10px] text-ink-3`}>Zones: internet · dmz · private_subnet · data_subnet</p>
    </Frame>
  );
}

export function ProtocolsPanel() {
  const rows: [string, string, string, boolean][] = [
    ['HTTPS (HTTP/1.1 or HTTP/2 over TLS)', 'Web & API', '443', true],
    ['HTTP/1.1 (plaintext)', 'Web & API', '80', false],
    ['Service mesh mTLS (Istio, Linkerd, Envoy)', 'RPC & service mesh', '', true],
    ['MySQL / MariaDB (plaintext)', 'Database & cache', '3306', false],
    ['MySQL / MariaDB over TLS', 'Database & cache', '3306', true],
  ];
  return (
    <Frame>
      <div className="flex items-center justify-between gap-3 border-b border-hair px-3.5 py-2">
        <span>
          <span className="text-ink-3">Connection </span>
          <span className="font-semibold">Web server → Customer DB</span>
        </span>
        <span className="hidden text-ink-3 sm:inline">Protocol</span>
      </div>
      <table className="w-full text-left">
        <caption className="sr-only">Example protocol choices for a connection</caption>
        <thead className="text-[10.5px] text-ink-3">
          <tr className="border-b border-hair">
            <th scope="col" className="px-3.5 py-1.5 font-medium">Protocol</th>
            <th scope="col" className="hidden px-2 py-1.5 font-medium sm:table-cell">Group</th>
            <th scope="col" className="px-2 py-1.5 font-medium">Port</th>
            <th scope="col" className="px-3.5 py-1.5 text-right font-medium">Encrypted</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, group, port, enc], i) => (
            <tr key={name} className={`border-b border-hair/70 last:border-b-0 ${i === 3 ? 'bg-red-50/70' : ''}`}>
              <td className="px-3.5 py-1.5">{name}</td>
              <td className="hidden px-2 py-1.5 text-ink-3 sm:table-cell">{group}</td>
              <td className={`${mono} px-2 py-1.5 text-ink-3`}>{port || '–'}</td>
              <td className="px-3.5 py-1.5 text-right">
                {enc ? <span className="text-emerald-700">Yes</span> : <span className="font-medium text-red-700">No</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Harden and test                                                     */
/* ------------------------------------------------------------------ */

export function HealingDiff() {
  const rows: { kind: '-' | '+'; text: string }[] = [
    { kind: '-', text: 'Web server → Customer DB  protocol: MySQL / MariaDB (plaintext)' },
    { kind: '+', text: 'Web server → Customer DB  protocol: MySQL / MariaDB over TLS' },
    { kind: '+', text: 'API gateway added between Web server and Orders API' },
    { kind: '+', text: 'SIEM added; Web server, Orders API and Customer DB send logs' },
  ];
  return (
    <Frame>
      <div className="flex items-center justify-between border-b border-hair px-3.5 py-2">
        <span className="font-semibold">Self-healing proposal</span>
        <span className="rounded border border-hair px-1.5 py-px text-[10px] uppercase tracking-wider text-ink-3">Example</span>
      </div>
      <ul className={`${mono} text-[11px]`}>
        {rows.map((r) => (
          <li
            key={r.text}
            className={`flex gap-2 border-b border-hair/70 px-3.5 py-1.5 last:border-b-0 ${r.kind === '-' ? 'bg-red-50/70 text-red-800' : 'bg-emerald-50/70 text-emerald-800'}`}
          >
            <span aria-hidden="true">{r.kind}</span>
            <span className="sr-only">{r.kind === '-' ? 'Removed:' : 'Added:'}</span>
            <span className="min-w-0 break-words">{r.text}</span>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 border-t border-hair text-[11px]">
        <div className="border-r border-hair px-3.5 py-2">
          <p className="text-ink-3">Before</p>
          <p className="mt-0.5 font-medium">Original design scanned</p>
        </div>
        <div className="px-3.5 py-2">
          <p className="text-ink-3">After</p>
          <p className="mt-0.5 font-medium">Proposal re-scanned and compared</p>
        </div>
      </div>
    </Frame>
  );
}

export function LabLog() {
  const lines: [string, string, string][] = [
    ['14:02:11', 'lab', 'Lab network created (internal, no route to the host)'],
    ['14:02:14', 'lab', 'Containers started: web, api, db (from the lab template)'],
    ['14:02:20', 'port_scan', 'Scanning the lab web container…'],
    ['14:02:27', 'port_scan', 'Open: 80/tcp http, 3306/tcp mysql'],
    ['14:02:31', 'sql_injection', "Testing the login form with ' OR '1'='1"],
    ['14:02:36', 'sql_injection', 'Injection payload accepted by the lab web app'],
    ['14:17:11', 'cleanup', 'Lab removed: containers and network deleted'],
  ];
  return (
    <Frame>
      <div className="flex items-center justify-between border-b border-hair px-3.5 py-2">
        <span className="font-semibold">Attack Lab run</span>
        <span className="rounded border border-hair px-1.5 py-px text-[10px] uppercase tracking-wider text-ink-3">Example log</span>
      </div>
      <ol className={`${mono} space-y-1 px-3.5 py-2.5 text-[10.5px] leading-relaxed`}>
        {lines.map(([t, src, msg]) => (
          <li key={t + msg} className="grid grid-cols-[52px_1fr] gap-2 sm:grid-cols-[52px_84px_1fr]">
            <span className="text-ink-3">{t}</span>
            <span className={`hidden sm:inline ${src === 'cleanup' || src === 'lab' ? 'text-teal-700' : 'text-violet'}`}>{src}</span>
            <span className="min-w-0 break-words text-ink">{msg}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* AI and data                                                         */
/* ------------------------------------------------------------------ */

export function ConsentNotice() {
  return (
    <Frame className="p-4">
      <p className="text-[13px] font-semibold">Before you use the AI features</p>
      <p className="mt-1.5 leading-relaxed text-ink-2">
        To answer, the design on your canvas, the rule engine&apos;s findings for it and your question are sent to Groq. The
        analysis itself does not need AI.
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2" aria-hidden="true">
        <span className="rounded-md border border-hair px-2.5 py-1 font-medium">Keep AI off</span>
        <span className="rounded-md bg-ink px-2.5 py-1 font-medium text-white">Turn AI on</span>
      </div>
    </Frame>
  );
}

export function AccountMenu() {
  return (
    <Frame className="py-1.5">
      {['Manage account', 'Turn AI features off', 'Privacy and your data', 'Sign out'].map((item, i) => (
        <p key={item} className={`px-3.5 py-1.5 ${i === 1 ? 'bg-violet-soft/60 font-medium' : 'text-ink-2'}`}>
          {item}
        </p>
      ))}
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Honest status                                                       */
/* ------------------------------------------------------------------ */

export function BenchmarkTable() {
  const groups: [string, number, string][] = [
    ['Known good', 8, 'three-tier web, static site, serverless API, Kubernetes…'],
    ['Known bad', 10, 'public database, RDP open to the Internet, login over HTTP…'],
    ['Real breaches', 4, 'reconstructions of Capital One, Equifax, Target, MOVEit'],
    ['Modern / awkward', 9, 'privileged pod, CI/CD with production keys, factory OT…'],
  ];
  const measures: [string, string, boolean][] = [
    ['Recall on critical/high issues', '≥ 0.85', false],
    ['Precision', '≥ 0.70', false],
    ['Severity within one level', '≥ 0.80', true],
    ['Critical findings on good designs', '0', false],
  ];
  return (
    <Frame>
      <div className="flex items-center justify-between border-b border-hair px-3.5 py-2">
        <span className="font-semibold">Benchmark · 31 designs</span>
        <span className={`${mono} text-[10.5px] text-ink-3`}>benchmarks/</span>
      </div>
      <div className="grid md:grid-cols-2">
        <table className="w-full text-left md:border-r md:border-hair">
          <caption className="sr-only">Benchmark design groups</caption>
          <thead className="text-[10.5px] text-ink-3">
            <tr className="border-b border-hair">
              <th scope="col" className="px-3.5 py-1.5 font-medium">Group</th>
              <th scope="col" className="px-3.5 py-1.5 text-right font-medium">Designs</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([g, n, ex]) => (
              <tr key={g} className="border-b border-hair/70 last:border-b-0 align-top">
                <td className="px-3.5 py-1.5">
                  <span className="font-medium">{g}</span>
                  <span className="block text-[10.5px] text-ink-3">{ex}</span>
                </td>
                <td className={`${mono} px-3.5 py-1.5 text-right`}>{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full border-t border-hair text-left md:border-t-0">
          <caption className="sr-only">Targets and whether the current engine meets them</caption>
          <thead className="text-[10.5px] text-ink-3">
            <tr className="border-b border-hair">
              <th scope="col" className="px-3.5 py-1.5 font-medium">Measure</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Target</th>
              <th scope="col" className="px-3.5 py-1.5 text-right font-medium">Today</th>
            </tr>
          </thead>
          <tbody>
            {measures.map(([m, t, met]) => (
              <tr key={m} className="border-b border-hair/70 last:border-b-0">
                <td className="px-3.5 py-2">{m}</td>
                <td className={`${mono} px-2 py-2 text-ink-3`}>{t}</td>
                <td className="px-3.5 py-2 text-right">
                  {met ? (
                    <span className="rounded bg-emerald-50 px-1.5 py-px text-[10.5px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">Met</span>
                  ) : (
                    <span className="rounded bg-amber-50 px-1.5 py-px text-[10.5px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200">Not yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-hair px-3.5 py-2 text-[10.5px] text-ink-3">
        Labels are provisional and need external review. Results are only as good as the labels.
      </p>
    </Frame>
  );
}

export function ReportPreview() {
  return (
    <Frame className="p-4">
      <div className="mx-auto max-w-[260px] rounded border border-hair bg-white p-3.5 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.2)]">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-3">PDF report</p>
        <p className="mt-1 text-[13px] font-semibold">checkout-service</p>
        <p className="text-[10.5px] text-ink-3">Design-stage analysis · review before acting</p>
        <div className="mt-3 space-y-1.5">
          {FINDINGS.slice(0, 4).map((f) => (
            <div key={f.id} className="flex items-center gap-1.5">
              <Chip kind={f.sev} />
              <span className="truncate text-[10.5px]">{f.title}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-1" aria-hidden="true">
          <div className="h-1.5 w-full rounded bg-neutral-100" />
          <div className="h-1.5 w-5/6 rounded bg-neutral-100" />
          <div className="h-1.5 w-2/3 rounded bg-neutral-100" />
        </div>
      </div>
    </Frame>
  );
}

export function SavedDesigns() {
  const rows: [string, string, string, string][] = [
    ['checkout-service', '5 components', 'Analysed · example', 'Port scan, SQL injection'],
    ['customer-portal', '7 components', 'Healed version saved', 'Port scan'],
    ['factory-ot', '12 components', 'Draft', '–'],
    ['rag-assistant', '9 components', 'Analysed · example', '–'],
  ];
  return (
    <Frame>
      <table className="w-full text-left">
        <caption className="sr-only">Example list of saved designs</caption>
        <thead className="text-[10.5px] text-ink-3">
          <tr className="border-b border-hair">
            <th scope="col" className="px-3.5 py-1.5 font-medium">Design</th>
            <th scope="col" className="hidden px-2 py-1.5 font-medium sm:table-cell">Size</th>
            <th scope="col" className="px-2 py-1.5 font-medium">Status</th>
            <th scope="col" className="hidden px-3.5 py-1.5 font-medium md:table-cell">Lab history</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, size, status, lab]) => (
            <tr key={name} className="border-b border-hair/70 last:border-b-0">
              <td className={`${mono} px-3.5 py-2 text-[11px] font-medium`}>{name}</td>
              <td className="hidden px-2 py-2 text-ink-3 sm:table-cell">{size}</td>
              <td className="px-2 py-2">{status}</td>
              <td className="hidden px-3.5 py-2 text-ink-3 md:table-cell">{lab}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}
