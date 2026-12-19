"use client";

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Coins,
  FileDown,
  FileText,
  Loader2,
  Lock,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  ShieldPlus,
  Target,
  TrendingDown,
  Wand2,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CustomNode, CustomEdge } from '../../types';
import { API_BASE_URL, errorMessage, postJson } from '../../config/api';
import {
  BackendConnection,
  BackendNode,
  flowToHealingArchitecture,
} from '../../utils/architectureConversion';
import { downloadHealingReport } from '../../utils/healingReport';
import { Modal } from '../ui/modal';
import { Button } from '../ui/button';
import { Badge, SeverityBadge, SEVERITY_COLORS, type BadgeTone } from '../ui/badge';
import { categoryColor, componentIcon, typeLabel } from '../../utils/componentVisuals';
import { getComponentByType } from '../../utils/componentRegistry';
import { cn } from '../../utils/cn';

interface HealingModalProps {
  isOpen: boolean;
  onClose: () => void;
  architecture: {
    nodes: CustomNode[];
    edges: CustomEdge[];
  };
  /** Called when the user asks to review the healed architecture side by side. */
  onViewComparison: (result: HealingResult) => void;
}


export interface HealingResult {
  healing_summary: {
    original_architecture_id: string;
    analysis_timestamp: string;
    total_vulnerabilities_found: number;
    overall_risk_score: number;
    /** Risk score of the proposed architecture, measured by re-scanning it. */
    risk_score_after?: number;
    security_posture: string;
    security_posture_after?: string;
    mitigations_applied: number;
  };
  vulnerability_analysis: {
    overall_risk_score: number;
    security_posture: string;
    total_vulnerabilities: number;
    severity_breakdown: {
      critical: number;
      high: number;
      medium: number;
      low: number;
    };
    vulnerable_attacks: Array<{
      attack_id: string;
      attack_name: string;
      vulnerable: boolean;
      severity: string;
      affected_components: string[];
      vulnerabilities: string[];
      exploit_path: string;
      impact: string;
    }>;
    architecture_weaknesses: string[];
    compliance_violations: string[];
  };
  healed_architecture: {
    id: string;
    metadata: Record<string, unknown>;
    nodes: BackendNode[];
    connections: BackendConnection[];
  };
  recommendations: {
    immediate_actions: Array<{
      action: string;
      priority: string;
      effort: string;
      cost: string;
      impact: string;
    }>;
    short_term_improvements: unknown[];
    long_term_initiatives: unknown[];
    monitoring_guidelines: unknown[];
    compliance_requirements: unknown[];
    estimated_total_cost: string;
    implementation_timeline: string;
    risk_reduction: string;
  };
  changes_summary: {
    components_added: number;
    connections_modified: number;
    security_controls_added: string[];
    /** One line per added control, then one for encrypted connections. */
    improvements?: string[];
  };
}

type HealingStage = 'idle' | 'analyzing' | 'generating' | 'complete' | 'error';

// ---------- helpers shared with the comparison view ----------

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** 72.456 -> "72.5", 40 -> "40" */
export const formatScore = (value: number): string => String(Math.round(value * 10) / 10);

/** Severity tone for a 0-100 risk score. */
export function riskTone(score: number): 'critical' | 'high' | 'medium' | 'low' {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
}

export interface RiskStory {
  before: number | null;
  after: number | null;
  /** Percentage reduction, 0-100 */
  reductionPct: number | null;
  postureBefore: string | null;
  postureAfter: string | null;
}

/** Before/after risk, using the measured re-scan when the backend sent it. */
export function riskStory(result: HealingResult): RiskStory {
  const before =
    finite(result.healing_summary?.overall_risk_score) ?? finite(result.vulnerability_analysis?.overall_risk_score);
  const parsedPct = Number.parseFloat(String(result.recommendations?.risk_reduction ?? '').replace('%', ''));
  let after = finite(result.healing_summary?.risk_score_after);
  let reductionPct: number | null = Number.isFinite(parsedPct) ? parsedPct : null;
  if (after === null && before !== null && reductionPct !== null) {
    after = Math.max(0, before * (1 - reductionPct / 100));
  }
  if (reductionPct === null && before !== null && after !== null && before > 0) {
    reductionPct = ((before - after) / before) * 100;
  }
  return {
    before,
    after,
    reductionPct,
    postureBefore: result.healing_summary?.security_posture || result.vulnerability_analysis?.security_posture || null,
    postureAfter: result.healing_summary?.security_posture_after || null,
  };
}

export interface HealingChange {
  key: string;
  icon: LucideIcon;
  tile: string;
  iconClass: string;
  title: string;
  detail?: string;
}

/** The concrete changes the proposal makes, as display rows. */
export function healingChanges(result: HealingResult): HealingChange[] {
  const summary = result.changes_summary;
  const controls = summary?.security_controls_added ?? [];
  const improvements = summary?.improvements ?? [];
  const rows: HealingChange[] = controls.map((type, index) => {
    const category = getComponentByType(type)?.category ?? 'security';
    const color = categoryColor(category);
    return {
      key: `control-${type}-${index}`,
      icon: componentIcon(type, category),
      tile: color.tile,
      iconClass: color.text,
      title: `Add ${typeLabel(type)}`,
      detail: improvements[index],
    };
  });
  const encrypted = finite(summary?.connections_modified) ?? 0;
  if (encrypted > 0) {
    rows.push({
      key: 'encrypt',
      icon: Lock,
      tile: 'bg-emerald-500/12 ring-emerald-400/25',
      iconClass: 'text-emerald-300',
      title: `Encrypt ${encrypted} connection${encrypted === 1 ? '' : 's'}`,
      detail: improvements[controls.length] ?? 'Previously unencrypted traffic is moved to TLS.',
    });
  }
  return rows;
}

const PRIORITY_TONE: Record<string, BadgeTone> = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
};

const STEPS: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: ScanSearch, title: 'Scan for vulnerabilities', text: 'Check the design against the OWASP, STRIDE and MITRE ATT&CK rule sets.' },
  { icon: Target, title: 'Analyse exploit paths', text: 'Rate severity and impact, and find which components each attack reaches.' },
  { icon: ShieldCheck, title: 'Propose a hardened design', text: 'Add the missing security controls and encrypt connections, then re-scan it.' },
  { icon: FileText, title: 'Actionable report', text: 'Prioritised actions with cost and timeline estimates, exportable as PDF.' },
];

function StatCard({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-2 text-lg font-semibold tabular-nums text-zinc-50">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.min(100, Math.max(0, score))}%`, backgroundColor: SEVERITY_COLORS[riskTone(score)] }}
      />
    </div>
  );
}

/** Risk score before and after, with the measured reduction between them. */
export function RiskBeforeAfter({ story, compact = false }: { story: RiskStory; compact?: boolean }) {
  if (story.before === null) return null;
  return (
    <div className={cn('grid items-stretch gap-3', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-[1fr_auto_1fr]')}>
      <div className="rounded-xl border border-line bg-surface-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Risk now</span>
          {story.postureBefore && <SeverityBadge severity={story.postureBefore} />}
        </div>
        <div className="mt-2 flex items-baseline gap-1">
          <span className="text-2xl font-semibold tabular-nums text-zinc-50">{formatScore(story.before)}</span>
          <span className="text-xs text-zinc-500">/ 100</span>
        </div>
        <ScoreBar score={story.before} />
      </div>

      {!compact && (
        <div className="flex items-center justify-center">
          {story.reductionPct !== null ? (
            <div className="flex flex-col items-center gap-1 text-emerald-300">
              <TrendingDown className="h-4 w-4" />
              <span className="text-sm font-semibold tabular-nums">−{formatScore(story.reductionPct)}%</span>
            </div>
          ) : (
            <ArrowRight className="h-4 w-4 text-zinc-500" />
          )}
        </div>
      )}

      {story.after !== null && (
        <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.05] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-300/80">After healing</span>
            {story.postureAfter && <SeverityBadge severity={story.postureAfter} />}
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-semibold tabular-nums text-zinc-50">{formatScore(story.after)}</span>
            <span className="text-xs text-zinc-500">/ 100</span>
            {compact && story.reductionPct !== null && (
              <span className="ml-auto flex items-center gap-1 text-[13px] font-semibold tabular-nums text-emerald-300">
                <TrendingDown className="h-3.5 w-3.5" />−{formatScore(story.reductionPct)}%
              </span>
            )}
          </div>
          <ScoreBar score={story.after} />
        </div>
      )}
    </div>
  );
}

/** Rows describing each change the healing proposes. */
export function ChangeList({ changes }: { changes: HealingChange[] }) {
  if (changes.length === 0) {
    return <p className="text-[13px] text-zinc-500">No changes were needed: the scan found nothing the healer can fix automatically.</p>;
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-2">
      {changes.map(({ key, icon: Icon, tile, iconClass, title, detail }) => (
        <li key={key} className="flex items-start gap-3 px-4 py-3">
          <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1', tile)}>
            <Icon className={cn('h-4 w-4', iconClass)} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-zinc-100">{title}</div>
            {detail && <div className="mt-0.5 text-xs leading-relaxed text-zinc-400">{detail}</div>}
          </div>
          <Badge tone="success" className="mt-1">New</Badge>
        </li>
      ))}
    </ul>
  );
}

/**
 * Mount this only while it is open: its state (stage, result) then resets each
 * time, so it never shows a result for an architecture that has since changed.
 */
export const HealingModal: React.FC<HealingModalProps> = ({
  isOpen,
  onClose,
  architecture,
  onViewComparison
}) => {
  const [stage, setStage] = useState<HealingStage>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [healingResult, setHealingResult] = useState<HealingResult | null>(null);
  const [error, setError] = useState<string>('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  if (!isOpen) return null;

  const startHealing = async () => {
    try {
      setStage('analyzing');
      setProgress(30);
      setStatusMessage('Scanning the architecture and generating a secured design');
      setError('');

      const result = await postJson<HealingResult>('heal', {
        architecture: flowToHealingArchitecture(architecture.nodes, architecture.edges)
      });

      setProgress(100);
      setStatusMessage('Healing complete');
      setHealingResult(result);
      setStage('complete');
    } catch (err) {
      setStage('error');
      setError(errorMessage(err));
      setStatusMessage('Healing failed');
    }
  };

  const downloadPdfReport = async () => {
    setIsDownloadingPdf(true);
    setPdfError('');
    try {
      await downloadHealingReport(architecture.nodes, architecture.edges);
    } catch (err) {
      setPdfError(`Could not download the PDF report: ${errorMessage(err)}`);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const nameById = new Map(architecture.nodes.map((node) => [node.id, node.data?.name || node.id]));
  const busy = stage === 'analyzing' || stage === 'generating';

  let footer: React.ReactNode;
  if (stage === 'complete' && healingResult) {
    footer = (
      <>
        {pdfError && (
          <span role="alert" className="mr-auto text-[13px] text-red-300">{pdfError}</span>
        )}
        <Button variant="secondary" onClick={downloadPdfReport} disabled={isDownloadingPdf}>
          {isDownloadingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          {isDownloadingPdf ? 'Preparing report…' : 'Download Report (PDF)'}
        </Button>
        <Button variant="primary" onClick={() => onViewComparison(healingResult)}>
          View Comparison
          <ArrowRight className="h-4 w-4" />
        </Button>
      </>
    );
  } else if (stage === 'error') {
    footer = (
      <>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button variant="primary" onClick={() => setStage('idle')}>
          <RotateCcw className="h-4 w-4" />
          Try Again
        </Button>
      </>
    );
  } else if (stage === 'idle') {
    footer = (
      <>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button variant="primary" onClick={startHealing}>
          <Wand2 className="h-4 w-4" />
          Start Healing Process
        </Button>
      </>
    );
  }

  return (
    <Modal
      onClose={onClose}
      icon={ShieldPlus}
      tone="success"
      size="lg"
      title="Architecture Healing"
      description="Find weaknesses, then propose a hardened design and measure how much it reduces risk."
      footer={footer}
    >
      {stage === 'idle' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <div key={title} className="flex gap-3 rounded-xl border border-line bg-surface-2 p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-zinc-300 ring-1 ring-white/10">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-100">
                    <span className="mr-1.5 font-mono text-xs tabular-nums text-zinc-500">{index + 1}</span>
                    {title}
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-zinc-500">
            Your current architecture is not changed. You review the proposal side by side before accepting it.
          </p>
        </div>
      )}

      {busy && (
        <div className="flex flex-col items-center py-10 text-center" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-300" />
          <h3 className="mt-4 text-sm font-semibold text-zinc-100">{statusMessage}</h3>
          <p className="mt-1 text-[13px] text-zinc-500">Running the rule-based analysis…</p>
          <div className="mt-6 w-full max-w-md">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-500" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-2 text-xs tabular-nums text-zinc-500">{progress}%</div>
          </div>
        </div>
      )}

      {stage === 'complete' && healingResult && (
        <HealingResultBody result={healingResult} nameById={nameById} />
      )}

      {stage === 'error' && (
        <div className="space-y-4">
          <div role="alert" className="rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200">
            <div className="flex items-center gap-2 font-semibold text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <h3>Healing Failed</h3>
            </div>
            <p className="mt-1.5 break-words font-mono text-xs leading-relaxed text-red-200/90">{error}</p>
          </div>
          <p className="text-[13px] leading-relaxed text-zinc-400">
            The analysis backend is expected at{' '}
            <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-xs text-zinc-200">{API_BASE_URL}</code>.
            Check that it is running, or set{' '}
            <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-xs text-zinc-200">NEXT_PUBLIC_API_URL</code>.
          </p>
        </div>
      )}
    </Modal>
  );
};

function SectionHeading({ icon: Icon, children, extra }: { icon: LucideIcon; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <Icon className="h-4 w-4 text-zinc-500" />
      <h4 className="text-sm font-semibold text-zinc-100">{children}</h4>
      {extra}
    </div>
  );
}

function HealingResultBody({ result, nameById }: { result: HealingResult; nameById: Map<string, string> }) {
  const story = riskStory(result);
  const changes = healingChanges(result);
  const analysis = result.vulnerability_analysis;
  const breakdown = analysis?.severity_breakdown;
  const totalFindings = finite(analysis?.total_vulnerabilities);
  const attacks = (analysis?.vulnerable_attacks ?? []).filter((attack) => attack.vulnerable).slice(0, 8);
  const actions = (result.recommendations?.immediate_actions ?? []).slice(0, 5);
  const cost = result.recommendations?.estimated_total_cost;
  const timeline = result.recommendations?.implementation_timeline;

  return (
    <div className="space-y-6">
      <section>
        <SectionHeading icon={TrendingDown}>Risk before and after</SectionHeading>
        <RiskBeforeAfter story={story} />
        {story.before !== null && story.after === null && (
          <p className="mt-2 text-xs text-zinc-500">The backend did not report a re-scanned score for the proposal.</p>
        )}
      </section>

      <section>
        <SectionHeading
          icon={ShieldPlus}
          extra={changes.length > 0 ? <Badge tone="neutral">{changes.length}</Badge> : undefined}
        >
          Proposed changes
        </SectionHeading>
        <ChangeList changes={changes} />
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          icon={AlertTriangle}
          label="Findings"
          value={totalFindings ?? '–'}
          hint={
            breakdown
              ? [
                  ['critical', breakdown.critical],
                  ['high', breakdown.high],
                  ['medium', breakdown.medium],
                ]
                  .filter(([, count]) => finite(count))
                  .map(([label, count]) => `${count} ${label}`)
                  .join(' · ') || undefined
              : undefined
          }
        />
        <StatCard icon={Coins} label="Estimated cost" value={cost || '–'} />
        <StatCard icon={CalendarClock} label="Timeline" value={timeline || '–'} />
      </section>

      {attacks.length > 0 && (
        <section>
          <SectionHeading icon={Target} extra={<Badge tone="neutral">{attacks.length}</Badge>}>
            Attack vectors found
          </SectionHeading>
          <ul className="space-y-2">
            {attacks.map((attack, idx) => {
              const affected = (attack.affected_components ?? []).map((id) => nameById.get(id) ?? id);
              return (
                <li key={`${attack.attack_id ?? "attack"}-${idx}`} className="rounded-xl border border-line bg-surface-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-[13px] font-medium text-zinc-100">{attack.attack_name}</div>
                    <SeverityBadge severity={attack.severity} />
                  </div>
                  {attack.impact && <p className="mt-1 text-xs leading-relaxed text-zinc-400">{attack.impact}</p>}
                  {affected.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {affected.slice(0, 6).map((name, i) => (
                        <Badge key={`${name}-${i}`} tone="neutral">{name}</Badge>
                      ))}
                      {affected.length > 6 && <Badge tone="neutral">+{affected.length - 6}</Badge>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {actions.length > 0 && (
        <section>
          <SectionHeading icon={Zap}>Immediate actions</SectionHeading>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-2">
            {actions.map((action, idx) => (
              <li key={idx} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-[13px] font-medium text-zinc-100">{action.action}</div>
                  {action.priority && (
                    <Badge tone={PRIORITY_TONE[String(action.priority).toUpperCase()] ?? 'info'} className="capitalize">
                      {String(action.priority).toLowerCase()}
                    </Badge>
                  )}
                </div>
                {action.impact && <p className="mt-1 text-xs leading-relaxed text-zinc-400">{action.impact}</p>}
                {(action.effort || action.cost) && (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                    {action.effort && (
                      <span className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />Effort: {action.effort}</span>
                    )}
                    {action.cost && (
                      <span className="flex items-center gap-1"><Coins className="h-3.5 w-3.5" />Cost: {action.cost}</span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
