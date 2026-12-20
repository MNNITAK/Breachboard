/**
 * Product mockups for the landing page, drawn in HTML/CSS/SVG (no images, so the CSP is unaffected).
 * They use real Breachboard rule ids, catalogue property names and protocol labels, on an example
 * design. They are illustrations of the interface, not results of a real scan, and say so.
 */
import type { ReactNode } from 'react';
import { Boxes, Database, Globe, Server, ShieldCheck } from 'lucide-react';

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

/*
 * Example canvas, built from HTML so text renders at real sizes in the page fonts.
 * Layout: x in % of the pane width, y in px. The connector SVG uses the same system
 * (viewBox 0 0 100 H, preserveAspectRatio none, non-scaling strokes).
 */
const CANVAS_H = 300;

type NodeSpec = { x: number; y: number; w: number; title: string; sub: string; Icon: typeof Server; tone: string; selected?: boolean; badge?: number };

const NODES: NodeSpec[] = [
  { x: 5, y: 77, w: 19, title: 'Browser', sub: 'Client', Icon: Globe, tone: 'bg-sky-50 text-sky-700 ring-sky-200' },
  { x: 32.5, y: 77, w: 26, title: 'WAF', sub: 'App firewall', Icon: ShieldCheck, tone: 'bg-pink-50 text-pink-700 ring-pink-200' },
  { x: 32.5, y: 197, w: 26, title: 'Web server', sub: 'Compute', Icon: Server, tone: 'bg-violet-50 text-violet-700 ring-violet-200', badge: 3 },
  { x: 67, y: 77, w: 28.5, title: 'Orders API', sub: 'Kubernetes pod', Icon: Boxes, tone: 'bg-violet-50 text-violet-700 ring-violet-200' },
  { x: 67, y: 197, w: 28.5, title: 'Customer DB', sub: 'MySQL', Icon: Database, tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', selected: true, badge: 2 },
];

const ZONES = [
  { x: 2, w: 25, label: 'Internet', id: 'internet', cls: 'border-amber-300 bg-amber-50/50 text-amber-800' },
  { x: 29.5, w: 32, label: 'DMZ', id: 'dmz', cls: 'border-teal-300 bg-teal-50/50 text-teal-800' },
  { x: 64, w: 34, label: 'Private subnet', id: 'private_subnet', cls: 'border-blue-300 bg-blue-50/50 text-blue-800' },
];

function Arrow({ x, y, dir, bad = false }: { x: number; y: number; dir: 'right' | 'down'; bad?: boolean }) {
  const c = bad ? '#dc2626' : '#a3a3a3';
  const style =
    dir === 'right'
      ? { left: `calc(${x}% - 6px)`, top: y - 4, borderLeft: `6px solid ${c}`, borderTop: '4px solid transparent', borderBottom: '4px solid transparent' }
      : { left: `calc(${x}% - 4px)`, top: y - 6, borderTop: `6px solid ${c}`, borderLeft: '4px solid transparent', borderRight: '4px solid transparent' };
  return <span aria-hidden="true" className="absolute h-0 w-0" style={style} />;
}

function Tag({ x, y, text, bad = false }: { x: number; y: number; text: string; bad?: boolean }) {
  return (
    <span
      className={`${mono} absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-[4px] border px-1 py-px text-[10px] leading-[14px] ${
        bad ? 'border-red-200 bg-red-50 text-red-700' : 'border-hair bg-white text-ink-2'
      }`}
      style={{ left: `${x}%`, top: y }}
    >
      {text}
    </span>
  );
}

function CanvasMock() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-hair bg-white/90 px-3 py-2 text-[11px]">
        <span className="text-ink-3">
          checkout-service <span className="px-1 text-neutral-300">/</span> <span className="font-medium text-ink">Canvas</span>
        </span>
        <span className="flex items-center gap-2 text-ink-3">
          <span>5 components · 4 connections</span>
          <span className="rounded border border-hair bg-white px-1.5 py-px">100%</span>
        </span>
      </div>

      <div className="relative mx-3 mt-3" style={{ height: CANVAS_H }} role="img" aria-label="Example design: a browser on the Internet reaches a WAF and a web server in a DMZ, which call an orders API over mTLS and a MySQL database over plaintext in a private subnet. The database is selected.">
        {ZONES.map((z) => (
          <div key={z.id} className={`absolute rounded-lg border border-dashed ${z.cls}`} style={{ left: `${z.x}%`, width: `${z.w}%`, top: 8, bottom: 0 }}>
            <div className="flex items-center justify-between px-2.5 pt-2 text-[11px] font-semibold">
              <span>{z.label}</span>
            </div>
          </div>
        ))}

        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${CANVAS_H}`} preserveAspectRatio="none" aria-hidden="true">
          <g fill="none" strokeWidth={1.25} vectorEffect="non-scaling-stroke">
            <path d="M24,100 H32.5" stroke="#a3a3a3" vectorEffect="non-scaling-stroke" />
            <path d="M45.5,123 V197" stroke="#a3a3a3" vectorEffect="non-scaling-stroke" />
            <path d="M58.5,212 H62.8 V100 H67" stroke="#a3a3a3" vectorEffect="non-scaling-stroke" />
            <path d="M58.5,228 H67" stroke="#dc2626" strokeWidth={1.75} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        <Arrow x={32.5} y={100} dir="right" />
        <Arrow x={45.5} y={197} dir="down" />
        <Arrow x={67} y={100} dir="right" />
        <Arrow x={67} y={228} dir="right" bad />

        <Tag x={28.2} y={100} text="HTTPS" />
        <Tag x={45.5} y={160} text="HTTPS" />
        <Tag x={62.8} y={156} text="mTLS" />
        <Tag x={62.8} y={258} text="MySQL · plaintext" bad />

        {NODES.map((n) => (
          <div
            key={n.title}
            className={`absolute flex h-[46px] items-center gap-2 rounded-lg border bg-white px-2 shadow-[0_1px_2px_rgb(0_0_0/0.05)] ${
              n.selected ? 'border-violet ring-2 ring-violet/20' : 'border-neutral-300'
            }`}
            style={{ left: `${n.x}%`, width: `${n.w}%`, top: n.y }}
          >
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ring-1 ring-inset ${n.tone}`}>
              <n.Icon className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[12px] font-semibold text-ink">{n.title}</span>
              <span className="block truncate text-[10.5px] text-ink-3">{n.sub}</span>
            </span>
            {n.badge ? (
              <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9.5px] font-semibold text-white">
                {n.badge}
              </span>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-auto flex items-center gap-4 px-3 py-2.5 text-[10.5px] text-ink-3">
        <span className="flex items-center gap-1.5"><span className="h-px w-5 bg-neutral-400" /> encrypted</span>
        <span className="flex items-center gap-1.5"><span className="w-5 border-t-[1.5px] border-dashed border-red-600" /> plaintext</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-red-600" /> findings on component</span>
      </div>
    </div>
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
        <div className="hidden border-r border-hair bg-[radial-gradient(#e7e5e4_1px,transparent_1px)] [background-size:14px_14px] lg:block">
          <CanvasMock />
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
