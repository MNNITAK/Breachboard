/**
 * Security Dashboard Component
 * Displays rule-based security analysis, scores, and metrics
 */

'use client';

import React, { useState, useCallback, useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Crosshair,
  LayoutDashboard,
  Layers,
  Lightbulb,
  Loader2,
  RotateCw,
  ScanSearch,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { Architecture, ArchitectureNode } from '../types';
import { postJson } from '../config/api';
import { useAsyncResult } from '../utils/useAsyncResult';
import { useAiStatus } from '../config/ai';
import { SecurityCopilot } from './SecurityCopilot';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Badge, SeverityBadge, SEVERITY_COLORS, severityTone } from './ui/badge';
import { componentIcon } from '../utils/componentVisuals';
import { cn } from '../utils/cn';

interface SecurityDashboardProps {
  architecture: Architecture;
  isOpen: boolean;
  onClose: () => void;
}

interface SecurityAnalysis {
  architecture_id: string;
  timestamp: string;
  risk_assessment: {
    total_score: number;
    risk_level: string;
    severity_breakdown: {
      critical: number;
      high: number;
      medium: number;
      low: number;
      info?: number;
    };
    owasp_violations: number;
    stride_threats: number;
    mitre_techniques: number;
  };
  owasp_findings: OWASPFinding[];
  stride_threats: STRIDEThreat[];
  mitre_attack_techniques: MITRETechnique[];
  recommendations: Recommendation[];
  compliance_status: Record<string, unknown>;
}

interface OWASPFinding {
  rule_id: string;
  title: string;
  description: string;
  severity: string;
  owasp_category: string;
  affected_components: string[];
  cvss_score: number;
  cwe_id?: string;
  mitigation: string;
  /** The rule engine sends a label ("high" / "medium" / "low"); older payloads used a 0-1 number. */
  confidence?: string | number;
}

interface STRIDEThreat {
  threat_id: string;
  category: string;
  title: string;
  description: string;
  affected_asset: string;
  likelihood: string;
  impact: string;
  attack_vector: string;
  mitigations: string[];
}

interface MITRETechnique {
  technique_id: string;
  name: string;
  tactic: string;
  description: string;
  possible: boolean;
  affected_components: string[];
  attack_path: string | string[];  // Can be string or array
  detection_methods: string[];
  mitigations: string[];
}

interface Recommendation {
  title: string;
  description: string;
  priority: string;
  type?: string;
  cvss_score?: number;
  estimated_effort?: string;
  implementation_time?: string;
  affected_components?: string[];
  mitigation?: string;
}

type DashboardTab = 'overview' | 'owasp' | 'stride' | 'mitre' | 'recommendations' | 'copilot';

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const;

// ---------- formatting helpers (never render NaN / undefined) ----------

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function formatScore(value: unknown): string | null {
  if (!isNumber(value)) return null;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatConfidence(value: unknown): string | null {
  if (isNumber(value)) return `${Math.round(value <= 1 ? value * 100 : value)}%`;
  if (typeof value === 'string' && value.trim()) {
    const text = value.trim().toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  return null;
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function list<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}

// ---------- small building blocks ----------

const CARD = 'rounded-xl border border-line bg-surface-2 p-4';
const OVERLINE = 'text-[11px] font-medium uppercase tracking-wider text-zinc-500';

type NodeLookup = Map<string, ArchitectureNode>;

function ComponentChip({ id, nodes }: { id: string; nodes: NodeLookup }) {
  if (id === 'architecture') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white/[0.03] px-2 py-0.5 text-[12px] text-zinc-300">
        <Layers className="h-3.5 w-3.5 text-zinc-500" />
        Whole architecture
      </span>
    );
  }
  const node = nodes.get(id);
  const icon = React.createElement(componentIcon(node?.type, node?.category), {
    className: 'h-3.5 w-3.5 text-zinc-500',
  });
  const name = hasText(node?.name) ? node.name : null;
  return (
    <span
      title={name ? id : undefined}
      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white/[0.03] px-2 py-0.5 text-[12px] text-zinc-300"
    >
      {icon}
      {name ?? <span className="font-mono text-[11px]">{id}</span>}
    </span>
  );
}

function AffectedComponents({ ids, nodes, label = 'Affected components' }: { ids: string[]; nodes: NodeLookup; label?: string }) {
  const unique = [...new Set(ids.filter(hasText))];
  if (unique.length === 0) return null;
  return (
    <div className="mt-3">
      <div className={cn(OVERLINE, 'mb-1.5')}>{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {unique.map((id) => (
          <ComponentChip key={id} id={id} nodes={nodes} />
        ))}
      </div>
    </div>
  );
}

function Meta({ items }: { items: Array<string | null | undefined | false> }) {
  const shown = items.filter((item): item is string => hasText(item));
  if (shown.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
      {shown.map((item, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="text-zinc-700">·</span>}
          <span>{item}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

function Callout({
  icon: Icon,
  label,
  tone = 'emerald',
  children,
}: {
  icon: LucideIcon;
  label: string;
  tone?: 'emerald' | 'sky';
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-white/[0.02] px-3.5 py-3">
      <div className={cn('mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider', tone === 'emerald' ? 'text-emerald-300/90' : 'text-sky-300/90')}>
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="text-[13px] leading-relaxed text-zinc-300">{children}</div>
    </div>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1">
      {items.filter(hasText).map((item, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-zinc-500" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function FindingCard({
  badges,
  title,
  meta,
  children,
}: {
  badges: React.ReactNode;
  title: string;
  meta?: Array<string | null | undefined | false>;
  children?: React.ReactNode;
}) {
  return (
    <article className={cn(CARD, 'transition-colors hover:border-line-strong')}>
      <div className="flex flex-wrap items-center gap-1.5">{badges}</div>
      <h4 className="mt-2 text-sm font-semibold leading-snug text-zinc-50">{title}</h4>
      {meta && <Meta items={meta} />}
      {children}
    </article>
  );
}

function SectionHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-4">
      <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
      <p className="mt-0.5 text-[13px] text-zinc-500">{description}</p>
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04]">
        <Icon className="h-5 w-5 text-zinc-400" />
      </div>
      <p className="text-sm text-zinc-300">{title}</p>
      <p className="mt-1 text-[13px] text-zinc-500">{hint}</p>
    </div>
  );
}

function RiskGauge({ score, level }: { score: number | null; level: string }) {
  const color = SEVERITY_COLORS[level.toLowerCase()] ?? SEVERITY_COLORS.info;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const fraction = score === null ? 0 : Math.min(Math.max(score, 0), 100) / 100;
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="64" cy="64" r={radius} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth="10" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${circumference * fraction} ${circumference}`}
          className="transition-[stroke-dasharray] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-3xl font-semibold tabular-nums text-zinc-50">{formatScore(score) ?? '–'}</div>
        <div className="text-[11px] tabular-nums text-zinc-500">/ 100</div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(CARD, 'group text-left transition-colors hover:border-line-strong hover:bg-surface-3')}
    >
      <div className="flex items-center justify-between">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04] ring-1 ring-white/[0.06]">
          <Icon className="h-4 w-4 text-zinc-300" />
        </div>
        <ArrowRight className="h-4 w-4 text-zinc-600 transition-colors group-hover:text-zinc-300" />
      </div>
      <div className="mt-3 text-2xl font-semibold tabular-nums text-zinc-50">{value}</div>
      <div className="text-[13px] font-medium text-zinc-300">{label}</div>
      <div className="text-[12px] text-zinc-500">{hint}</div>
    </button>
  );
}

// ---------- dashboard ----------

export const SecurityDashboard: React.FC<SecurityDashboardProps> = ({
  architecture,
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const ai = useAiStatus();

  // The parent mounts this only while open, so the analysis runs once per opening
  const loadAnalysis = useCallback(
    () => postJson<SecurityAnalysis>('analyze', { architecture }),
    [architecture]
  );
  const { state, retry: analyzeArchitecture } = useAsyncResult(loadAnalysis);
  const loading = state.status === 'loading';
  const analysis = state.status === 'success' ? state.data : null;
  const error = state.status === 'error' ? state.error : null;

  // Findings reference components by id; show their names instead.
  const nodes: NodeLookup = useMemo(
    () => new Map(list(architecture?.nodes).map((node) => [node.id, node])),
    [architecture]
  );

  if (!isOpen) return null;

  const owasp = list(analysis?.owasp_findings);
  const stride = list(analysis?.stride_threats);
  const mitre = list(analysis?.mitre_attack_techniques);
  const recommendations = list(analysis?.recommendations);

  const tabs: Array<{ id: DashboardTab; label: string; icon: LucideIcon; count: number | null }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, count: null },
    { id: 'owasp', label: 'OWASP', icon: Shield, count: owasp.length },
    { id: 'stride', label: 'STRIDE', icon: AlertTriangle, count: stride.length },
    { id: 'mitre', label: 'MITRE ATT&CK', icon: Target, count: mitre.length },
    { id: 'recommendations', label: 'Recommendations', icon: Lightbulb, count: recommendations.length },
    // Only offered when the backend has an AI deployment configured.
    ...(ai.enabled ? [{ id: 'copilot' as const, label: 'Ask AI', icon: Sparkles, count: null }] : []),
  ];

  const tabBar = analysis ? (
    <div role="tablist" aria-label="Analysis sections" className="flex gap-1 overflow-x-auto px-6">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'relative flex h-10 shrink-0 items-center gap-2 px-3 text-[13px] font-medium transition-colors',
              active ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
            )}
          >
            <Icon className={cn('h-4 w-4', active ? 'text-indigo-300' : 'text-zinc-500')} />
            {tab.label}
            {tab.count !== null && (
              <Badge tone="neutral" className="tabular-nums">
                {tab.count}
              </Badge>
            )}
            {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-indigo-400" />}
          </button>
        );
      })}
    </div>
  ) : undefined;

  const renderOverview = (data: SecurityAnalysis) => {
    const risk = data.risk_assessment ?? ({} as SecurityAnalysis['risk_assessment']);
    const level = hasText(risk.risk_level) ? risk.risk_level : 'info';
    const score = isNumber(risk.total_score) ? risk.total_score : null;
    const breakdown = (risk.severity_breakdown ?? {}) as Record<string, number>;
    const severities = SEVERITY_ORDER.filter((s) => s !== 'info' || isNumber(breakdown.info) && breakdown.info > 0).map(
      (s) => ({ key: s, count: isNumber(breakdown[s]) ? breakdown[s] : 0 })
    );
    const totalIssues = severities.reduce((sum, s) => sum + s.count, 0);
    const priorities = recommendations
      .map((rec, index) => ({ rec, index }))
      .sort((a, b) => {
        const rank = (p: string) => {
          const i = SEVERITY_ORDER.indexOf(severityTone(p) as (typeof SEVERITY_ORDER)[number]);
          return i === -1 ? SEVERITY_ORDER.length : i;
        };
        return rank(a.rec.priority) - rank(b.rec.priority) || a.index - b.index;
      })
      .slice(0, 5)
      .map(({ rec }) => rec);

    return (
      <div className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-5">
          {/* Hero: risk score */}
          <section className={cn(CARD, 'p-5 lg:col-span-3')}>
            <div className={OVERLINE}>Overall risk</div>
            <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-center">
              <RiskGauge score={score} level={level} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-100">Risk level</span>
                  <SeverityBadge severity={level} />
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
                  {totalIssues} {totalIssues === 1 ? 'issue' : 'issues'} found by the OWASP, STRIDE and MITRE ATT&amp;CK
                  rule sets. Higher scores mean more exposure.
                </p>

                {/* Severity breakdown */}
                <div className="mt-4">
                  <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    {totalIssues > 0 &&
                      severities.map(({ key, count }) =>
                        count > 0 ? (
                          <div
                            key={key}
                            title={`${key}: ${count}`}
                            className="h-full first:rounded-l-full last:rounded-r-full [&:not(:first-child)]:border-l [&:not(:first-child)]:border-surface-2"
                            style={{ width: `${(count / totalIssues) * 100}%`, backgroundColor: SEVERITY_COLORS[key] }}
                          />
                        ) : null
                      )}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
                    {severities.map(({ key, count }) => (
                      <div key={key}>
                        <div className="text-xl font-semibold tabular-nums text-zinc-50">{count}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[12px] capitalize text-zinc-400">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SEVERITY_COLORS[key] }} />
                          {key}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Stat cards */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-2">
            <StatCard icon={Shield} label="OWASP findings" value={owasp.length} hint="Top 10 2021 rules" onClick={() => setActiveTab('owasp')} />
            <StatCard icon={AlertTriangle} label="STRIDE threats" value={stride.length} hint="Threat model issues" onClick={() => setActiveTab('stride')} />
            <StatCard icon={Target} label="MITRE techniques" value={mitre.length} hint="Possible attack vectors" onClick={() => setActiveTab('mitre')} />
            <StatCard icon={Lightbulb} label="Recommendations" value={recommendations.length} hint="Prioritised fixes" onClick={() => setActiveTab('recommendations')} />
          </div>
        </div>

        {/* Top priorities */}
        {priorities.length > 0 && (
          <section className={cn(CARD, 'p-0')}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="text-sm font-semibold text-zinc-100">Fix first</h3>
              <Button variant="ghost" size="xs" onClick={() => setActiveTab('recommendations')}>
                All recommendations
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            <ul className="divide-y divide-line">
              {priorities.map((rec, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-2.5">
                  <SeverityBadge severity={rec.priority} className="w-[72px] justify-start" />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-200">{rec.title}</span>
                  {formatScore(rec.cvss_score) && (
                    <span className="font-mono text-[11px] tabular-nums text-zinc-500">CVSS {formatScore(rec.cvss_score)}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  };

  const renderOwasp = () => (
    <div>
      <SectionHeader
        title="OWASP Top 10 2021"
        description={`${owasp.length} ${owasp.length === 1 ? 'vulnerability' : 'vulnerabilities'} detected by rule-based OWASP scanning`}
      />
      {owasp.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No OWASP findings" hint="None of the OWASP rules matched this architecture." />
      ) : (
        <div className="space-y-3">
          {owasp.map((finding, index) => {
            const confidence = formatConfidence(finding.confidence);
            const cvss = formatScore(finding.cvss_score);
            return (
              <FindingCard
                key={`${finding.rule_id}-${index}`}
                badges={<SeverityBadge severity={finding.severity} />}
                title={finding.title}
                meta={[
                  finding.rule_id,
                  finding.owasp_category,
                  cvss && `CVSS ${cvss}`,
                  finding.cwe_id,
                  confidence && `Confidence ${confidence}`,
                ]}
              >
                {hasText(finding.description) && (
                  <p className="mt-2.5 text-[13px] leading-relaxed text-zinc-400">{finding.description}</p>
                )}
                <AffectedComponents ids={list(finding.affected_components)} nodes={nodes} />
                {hasText(finding.mitigation) && (
                  <div className="mt-3">
                    <Callout icon={ShieldCheck} label="Mitigation">{finding.mitigation}</Callout>
                  </div>
                )}
              </FindingCard>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderStride = () => (
    <div>
      <SectionHeader
        title="STRIDE threat model"
        description={`${stride.length} ${stride.length === 1 ? 'threat' : 'threats'} identified across the six STRIDE categories`}
      />
      {stride.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No STRIDE threats" hint="The threat model found nothing for this architecture." />
      ) : (
        <div className="space-y-3">
          {stride.map((threat, index) => (
            <FindingCard
              key={`${threat.threat_id}-${index}`}
              badges={
                <>
                  <Badge tone="accent">{threat.category}</Badge>
                  {hasText(threat.likelihood) && (
                    <Badge tone={severityTone(threat.likelihood)}>Likelihood {threat.likelihood.toLowerCase()}</Badge>
                  )}
                  {hasText(threat.impact) && (
                    <Badge tone={severityTone(threat.impact)}>Impact {threat.impact.toLowerCase()}</Badge>
                  )}
                </>
              }
              title={threat.title}
              meta={[threat.threat_id]}
            >
              {hasText(threat.description) && (
                <p className="mt-2.5 text-[13px] leading-relaxed text-zinc-400">{threat.description}</p>
              )}
              {hasText(threat.attack_vector) && (
                <div className="mt-2.5 flex items-start gap-2 text-[13px] text-zinc-300">
                  <Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-red-300/80" />
                  <span>
                    <span className="text-zinc-500">Attack vector: </span>
                    {threat.attack_vector}
                  </span>
                </div>
              )}
              <AffectedComponents
                ids={hasText(threat.affected_asset) ? [threat.affected_asset] : []}
                nodes={nodes}
                label="Affected asset"
              />
              {list(threat.mitigations).length > 0 && (
                <div className="mt-3">
                  <Callout icon={ShieldCheck} label="Mitigations">
                    <BulletList items={threat.mitigations} />
                  </Callout>
                </div>
              )}
            </FindingCard>
          ))}
        </div>
      )}
    </div>
  );

  const renderMitre = () => (
    <div>
      <SectionHeader
        title="MITRE ATT&CK"
        description={`${mitre.length} possible attack ${mitre.length === 1 ? 'technique' : 'techniques'} mapped to this architecture`}
      />
      {mitre.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No ATT&CK techniques" hint="No mapped technique is possible against this architecture." />
      ) : (
        <div className="space-y-3">
          {mitre.map((technique, index) => {
            const path = (
              typeof technique.attack_path === 'string'
                ? technique.attack_path.split('→').map((s) => s.trim())
                : list(technique.attack_path)
            ).filter(hasText);
            const detection = list(technique.detection_methods);
            const mitigations = list(technique.mitigations);
            return (
              <FindingCard
                key={`${technique.technique_id}-${index}`}
                badges={
                  <>
                    <Badge tone="danger" className="font-mono">{technique.technique_id}</Badge>
                    {hasText(technique.tactic) && <Badge tone="neutral">{technique.tactic}</Badge>}
                  </>
                }
                title={technique.name}
              >
                {hasText(technique.description) && (
                  <p className="mt-2.5 text-[13px] leading-relaxed text-zinc-400">{technique.description}</p>
                )}
                <AffectedComponents ids={list(technique.affected_components)} nodes={nodes} />
                {path.length > 0 && (
                  <div className="mt-3">
                    <div className={cn(OVERLINE, 'mb-1.5')}>Attack path</div>
                    <ol className="flex flex-wrap items-center gap-1.5">
                      {path.map((step, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />}
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-red-500/[0.07] px-2 py-0.5 text-[12px] text-red-200/90 ring-1 ring-inset ring-red-400/15">
                            <span className="font-mono text-[10px] tabular-nums text-red-300/60">{i + 1}</span>
                            {step}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {(detection.length > 0 || mitigations.length > 0) && (
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {detection.length > 0 && (
                      <Callout icon={ScanSearch} label="Detection" tone="sky">
                        <BulletList items={detection} />
                      </Callout>
                    )}
                    {mitigations.length > 0 && (
                      <Callout icon={ShieldCheck} label="Mitigations">
                        <BulletList items={mitigations} />
                      </Callout>
                    )}
                  </div>
                )}
              </FindingCard>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderRecommendations = () => (
    <div>
      <SectionHeader
        title="Recommendations"
        description={`${recommendations.length} prioritised ${recommendations.length === 1 ? 'action' : 'actions'} to improve the security posture`}
      />
      {recommendations.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No recommendations" hint="There is nothing to fix right now." />
      ) : (
        <div className="space-y-3">
          {recommendations.map((rec, index) => {
            const cvss = formatScore(rec.cvss_score);
            const showMitigation = hasText(rec.mitigation) && rec.mitigation !== rec.description;
            return (
              <FindingCard
                key={index}
                badges={
                  <>
                    <SeverityBadge severity={rec.priority} />
                    {hasText(rec.type) && <Badge tone="neutral">{rec.type}</Badge>}
                  </>
                }
                title={rec.title}
                meta={[
                  cvss && `CVSS ${cvss}`,
                  hasText(rec.estimated_effort) && `Effort ${rec.estimated_effort.toLowerCase()}`,
                  rec.implementation_time,
                ]}
              >
                {hasText(rec.description) && (
                  <p className="mt-2.5 text-[13px] leading-relaxed text-zinc-400">{rec.description}</p>
                )}
                <AffectedComponents ids={list(rec.affected_components)} nodes={nodes} />
                {showMitigation && (
                  <div className="mt-3">
                    <Callout icon={ShieldCheck} label="How to fix">{rec.mitigation}</Callout>
                  </div>
                )}
              </FindingCard>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <Modal
      onClose={onClose}
      title="Security analysis"
      description="Rule-based analysis using the OWASP Top 10, STRIDE and MITRE ATT&CK frameworks"
      icon={ShieldCheck}
      size="full"
      subheader={tabBar}
      bodyClassName={analysis && activeTab === 'copilot' ? 'flex flex-col' : undefined}
    >
      {loading ? (
        <div className="flex h-full flex-col items-center justify-center py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-300" />
          <div className="mt-3 text-sm text-zinc-200">Analyzing security…</div>
          <div className="mt-1 text-[13px] text-zinc-500">Running OWASP, STRIDE and MITRE ATT&amp;CK checks</div>
        </div>
      ) : analysis ? (
        <>
          {activeTab === 'overview' && renderOverview(analysis)}
          {activeTab === 'owasp' && renderOwasp()}
          {activeTab === 'stride' && renderStride()}
          {activeTab === 'mitre' && renderMitre()}
          {activeTab === 'recommendations' && renderRecommendations()}

          {/* AI copilot tab: kept mounted so the conversation survives switching tabs */}
          {ai.enabled && (
            <div className={activeTab === 'copilot' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
              <SecurityCopilot architecture={architecture} deployment={ai.deployment} />
            </div>
          )}
        </>
      ) : (
        <div className="flex h-full flex-col items-center justify-center py-16 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04]">
            {error ? <AlertTriangle className="h-5 w-5 text-red-300" /> : <Swords className="h-5 w-5 text-zinc-400" />}
          </div>
          <div className="text-sm font-medium text-zinc-200">{error ? 'Analysis failed' : 'No analysis available'}</div>
          {error && (
            <p
              role="alert"
              className="mt-3 max-w-xl rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200"
            >
              {error}
            </p>
          )}
          <Button className="mt-4" onClick={analyzeArchitecture}>
            <RotateCw className="h-4 w-4" />
            {error ? 'Try again' : 'Run analysis'}
          </Button>
        </div>
      )}
    </Modal>
  );
};
