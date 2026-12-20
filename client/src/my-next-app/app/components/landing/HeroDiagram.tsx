/**
 * Illustration for the landing page hero: a small architecture drawn the way the builder draws it
 * (trust-zone frames, components, protocol-labelled connections) with one example finding.
 * Pure SVG, no script, so it works under the strict CSP. It is an illustration, not a real scan.
 */

type Node = { x: number; y: number; w: number; label: string; sub: string; color: string };

const NODES: Record<string, Node> = {
  users: { x: 28, y: 150, w: 96, label: 'Browser', sub: 'Client', color: '#38bdf8' },
  waf: { x: 186, y: 86, w: 112, label: 'WAF', sub: 'Security', color: '#f472b6' },
  web: { x: 186, y: 214, w: 112, label: 'Web server', sub: 'Compute', color: '#a78bfa' },
  api: { x: 372, y: 86, w: 128, label: 'Orders API', sub: 'Kubernetes pod', color: '#a78bfa' },
  db: { x: 372, y: 250, w: 128, label: 'MySQL', sub: 'Database', color: '#34d399' },
};
const H = 46;

function center(n: Node) {
  return { cx: n.x + n.w / 2, cy: n.y + H / 2 };
}

function Zone({ x, y, w, h, label, color }: { x: number; y: number; w: number; h: number; label: string; color: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill={color} fillOpacity={0.05} stroke={color} strokeOpacity={0.45} strokeDasharray="6 5" />
      <rect x={x + 10} y={y - 10} width={label.length * 6.6 + 16} height={20} rx={6} fill="#0e1015" stroke={color} strokeOpacity={0.6} />
      <text x={x + 18} y={y + 4} fill={color} fontSize={11} fontWeight={600} fontFamily="ui-sans-serif, system-ui">
        {label}
      </text>
    </g>
  );
}

function Box({ n }: { n: Node }) {
  return (
    <g>
      <rect x={n.x} y={n.y} width={n.w} height={H} rx={10} fill="#14171e" stroke="rgb(255 255 255 / 0.14)" />
      <rect x={n.x + 10} y={n.y + 12} width={22} height={22} rx={6} fill={n.color} fillOpacity={0.18} stroke={n.color} strokeOpacity={0.6} />
      <circle cx={n.x + 21} cy={n.y + 23} r={4} fill={n.color} />
      <text x={n.x + 40} y={n.y + 21} fill="#f4f4f5" fontSize={12} fontWeight={600} fontFamily="ui-sans-serif, system-ui">
        {n.label}
      </text>
      <text x={n.x + 40} y={n.y + 35} fill="#a1a1aa" fontSize={10} fontFamily="ui-sans-serif, system-ui">
        {n.sub}
      </text>
    </g>
  );
}

function Edge({ from, to, label, bad = false }: { from: Node; to: Node; label: string; bad?: boolean }) {
  const a = center(from);
  const b = center(to);
  // Leave from the right/bottom edge of the source box, arrive at the left/top edge of the target.
  const horizontal = Math.abs(b.cx - a.cx) > Math.abs(b.cy - a.cy);
  const x1 = horizontal ? from.x + from.w : a.cx;
  const y1 = horizontal ? a.cy : from.y + H;
  const x2 = horizontal ? to.x : b.cx;
  const y2 = horizontal ? b.cy : to.y;
  const mx = (x1 + x2) / 2;
  const d = horizontal ? `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`;
  const stroke = bad ? '#f87171' : '#818cf8';
  const lx = horizontal ? mx - (bad ? 8 : 0) : x1 + 8;
  // The flagged edge carries its label below the line, leaving the midpoint for the finding marker.
  const ly = horizontal ? (y1 + y2) / 2 + (bad ? 30 : -8) : (y1 + y2) / 2;
  return (
    <g>
      <path d={d} fill="none" stroke={stroke} strokeOpacity={0.85} strokeWidth={1.75} className="landing-flow" strokeDasharray="5 5" />
      <text
        x={lx}
        y={ly}
        textAnchor={horizontal ? 'middle' : 'start'}
        fill={bad ? '#fca5a5' : '#c7d2fe'}
        fontSize={10}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        paintOrder="stroke"
        stroke="#08090c"
        strokeWidth={4}
      >
        {label}
      </text>
    </g>
  );
}

export function HeroDiagram() {
  const n = NODES;
  return (
    <figure className="relative">
      <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface/80 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)]">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" aria-hidden="true" />
          <span className="ml-2 text-xs text-zinc-400">checkout-service.design</span>
        </div>
        <svg
          viewBox="0 0 528 330"
          className="block h-auto w-full"
          role="img"
          aria-labelledby="hero-diagram-title hero-diagram-desc"
        >
          <title id="hero-diagram-title">Example architecture with a finding</title>
          <desc id="hero-diagram-desc">
            A browser on the Internet reaches a WAF and web server in a DMZ, which call an orders API and a MySQL database in a
            private subnet. The connection from the web server to MySQL is unencrypted and is flagged as a finding.
          </desc>
          <defs>
            <pattern id="hero-grid" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.8" fill="rgb(255 255 255 / 0.06)" />
            </pattern>
          </defs>
          <rect width="528" height="330" fill="url(#hero-grid)" />
          <Zone x={14} y={64} w={124} h={238} label="Internet" color="#fbbf24" />
          <Zone x={168} y={64} w={148} h={238} label="DMZ" color="#f472b6" />
          <Zone x={352} y={64} w={164} h={238} label="Private subnet" color="#34d399" />
          <Edge from={n.users} to={n.waf} label="HTTPS" />
          <Edge from={n.waf} to={n.web} label="HTTPS" />
          <Edge from={n.web} to={n.api} label="mTLS" />
          <Edge from={n.web} to={n.db} label="MySQL, no TLS" bad />
          {Object.values(n).map((node) => (
            <Box key={node.label} n={node} />
          ))}
          {/* Finding marker on the flagged connection */}
          <g>
            <circle cx={336} cy={256} r={9} fill="#7f1d1d" stroke="#f87171" />
            <text x={336} y={260} textAnchor="middle" fill="#fecaca" fontSize={12} fontWeight={700} fontFamily="ui-sans-serif, system-ui">
              !
            </text>
          </g>
          <text x={14} y={30} fill="#71717a" fontSize={10} fontFamily="ui-sans-serif, system-ui" letterSpacing="0.08em">
            ILLUSTRATION
          </text>
        </svg>
      </div>

      {/* Example finding card, as the analysis panel shows it */}
      <div className="relative mt-4 rounded-xl border border-red-400/30 bg-surface-2 p-4 shadow-2xl sm:ml-auto sm:mr-6 sm:-mt-6 sm:w-[22rem]">
        <p className="text-xs font-semibold uppercase tracking-wider text-red-300">Example finding · High</p>
        <p className="mt-1 text-sm font-medium text-zinc-100">Database traffic crosses a trust boundary unencrypted</p>
        <ul className="mt-2 flex flex-wrap gap-1.5 text-[11px]" aria-label="Mapped to">
          <li className="rounded-md bg-white/[0.06] px-2 py-0.5 text-zinc-300">OWASP A02 Cryptographic Failures</li>
          <li className="rounded-md bg-white/[0.06] px-2 py-0.5 text-zinc-300">STRIDE: Information disclosure</li>
          <li className="rounded-md bg-white/[0.06] px-2 py-0.5 text-zinc-300">ATT&amp;CK T1040</li>
        </ul>
        <p className="mt-2 text-xs text-zinc-400">Fix: MySQL over TLS between the DMZ and the private subnet.</p>
      </div>
      <figcaption className="sr-only">Illustration of a design in the builder with one example finding.</figcaption>
    </figure>
  );
}
