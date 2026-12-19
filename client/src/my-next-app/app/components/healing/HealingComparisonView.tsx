"use client";

import React, { useEffect, useId, useMemo, useState } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  CalendarClock,
  Check,
  Coins,
  Columns2,
  FileDown,
  GitCompareArrows,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Target,
  TrendingDown,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  ChangeList,
  HealingResult,
  RiskBeforeAfter,
  healingChanges,
  riskStory,
} from './HealingModal';
import { CustomNode, CustomEdge } from '../../types';
import { errorMessage } from '../../config/api';
import { resolveComponentType } from '../../utils/architectureConversion';
import { downloadHealingReport } from '../../utils/healingReport';
import { getComponentByType } from '../../utils/componentRegistry';
import { categoryColor, componentIcon, typeLabel } from '../../utils/componentVisuals';
import { Button } from '../ui/button';
import { Badge, SeverityBadge, SEVERITY_COLORS } from '../ui/badge';
import { cn } from '../../utils/cn';

interface HealingComparisonViewProps {
  healingResult: HealingResult;
  originalArchitecture: {
    nodes: CustomNode[];
    edges: CustomEdge[];
  };
  onAccept: () => void;
  onReject: () => void;
  onClose: () => void;
}

type NodeStatus = 'normal' | 'at-risk' | 'added';

const EDGE_NEUTRAL = '#52525b';
const EDGE_SECURED = '#34d399';

/** Label for a node in the comparison panes: icon tile, name and type. */
function NodeLabel({ name, type, category, status }: { name: string; type: string; category?: string; status: NodeStatus }) {
  const color = categoryColor(category);
  const icon = React.createElement(componentIcon(type, category), { className: cn('h-3.5 w-3.5', color.text) });
  return (
    <div className="flex items-center gap-2 text-left">
      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1', color.tile)}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-medium leading-4 text-zinc-100">{name}</div>
        <div className="truncate text-[10px] leading-4 text-zinc-500">{typeLabel(type)}</div>
      </div>
      {status === 'added' && <Badge tone="success" className="px-1 text-[10px]">New</Badge>}
      {status === 'at-risk' && <Badge tone="danger" className="px-1 text-[10px]">Risk</Badge>}
    </div>
  );
}

const nodeStyle = (status: NodeStatus): React.CSSProperties => ({
  background: '#14171e',
  border: `1px solid ${status === 'added' ? 'rgb(52 211 153 / 0.6)' : status === 'at-risk' ? 'rgb(248 113 113 / 0.55)' : 'rgb(255 255 255 / 0.13)'}`,
  borderRadius: 10,
  padding: 8,
  width: 190,
  color: '#e4e4e7',
  boxShadow: '0 4px 14px rgb(0 0 0 / 0.35)',
});

function PaneHeader({ icon: Icon, tone, title, meta }: { icon: LucideIcon; tone: 'danger' | 'success'; title: string; meta?: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-b border-line bg-surface px-4 py-2.5">
      <Icon className={cn('h-4 w-4', tone === 'danger' ? 'text-red-300' : 'text-emerald-300')} />
      <h3 className="text-[13px] font-semibold text-zinc-100">{title}</h3>
      {meta && <span className="truncate text-xs text-zinc-500">{meta}</span>}
    </div>
  );
}

function SideSection({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-center gap-2">
        <Icon className="h-4 w-4 text-zinc-500" />
        <h4 className="text-sm font-semibold text-zinc-100">{title}</h4>
      </div>
      {children}
    </section>
  );
}

export const HealingComparisonView: React.FC<HealingComparisonViewProps> = ({
  healingResult,
  originalArchitecture,
  onAccept,
  onReject,
  onClose
}) => {
  const [activeView, setActiveView] = useState<'split' | 'original' | 'healed'>('split');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const titleId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const downloadPdfReport = async () => {
    setIsDownloadingPdf(true);
    setPdfError('');
    try {
      await downloadHealingReport(originalArchitecture.nodes, originalArchitecture.edges);
    } catch (err) {
      setPdfError(`Could not download the PDF report: ${errorMessage(err)}`);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const analysis = healingResult.vulnerability_analysis;
  const vulnerableAttacks = useMemo(
    () => (analysis?.vulnerable_attacks ?? []).filter((attack) => attack.vulnerable),
    [analysis]
  );

  // Components that at least one exploitable attack reaches
  const atRiskIds = useMemo(
    () => new Set(vulnerableAttacks.flatMap((attack) => attack.affected_components ?? [])),
    [vulnerableAttacks]
  );

  const originalIds = useMemo(() => new Set(originalArchitecture.nodes.map((node) => node.id)), [originalArchitecture]);
  const nameById = useMemo(
    () => new Map(originalArchitecture.nodes.map((node) => [node.id, node.data?.name || node.id])),
    [originalArchitecture]
  );

  const originalNodes: Node[] = useMemo(() =>
    originalArchitecture.nodes.map(node => {
      const type = node.data?.component_type || node.data?.type || 'server';
      const status: NodeStatus = atRiskIds.has(node.id) ? 'at-risk' : 'normal';
      return {
        id: node.id,
        type: 'default',
        position: node.position,
        data: {
          label: <NodeLabel name={node.data?.name || typeLabel(type)} type={type} category={node.data?.category} status={status} />,
          category: node.data?.category,
        },
        style: nodeStyle(status),
      };
    })
  , [originalArchitecture, atRiskIds]);

  const originalEdges: Edge[] = useMemo(() =>
    originalArchitecture.edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'smoothstep',
      style: { stroke: EDGE_NEUTRAL, strokeWidth: 1.5 },
      animated: false
    }))
  , [originalArchitecture]);

  const healedNodes: Node[] = useMemo(() =>
    (healingResult.healed_architecture?.nodes ?? []).map((node, idx) => {
      const id = node.id || `node-${idx}`;
      const type = resolveComponentType(node);
      const category = node.category || getComponentByType(type)?.category;
      const status: NodeStatus = originalIds.has(id) ? 'normal' : 'added';
      return {
        id,
        type: 'default',
        position: node.position || { x: (idx % 3) * 220 + 100, y: Math.floor(idx / 3) * 150 + 100 },
        data: {
          label: <NodeLabel name={node.name || node.label || nameById.get(id) || typeLabel(type)} type={type} category={category} status={status} />,
          category,
          added: status === 'added',
        },
        style: nodeStyle(status),
      };
    })
  , [healingResult, originalIds, nameById]);

  const healedEdges: Edge[] = useMemo(() =>
    (healingResult.healed_architecture?.connections ?? []).map((conn, idx) => {
      const encrypted = conn.type === 'encrypted' || conn.encrypted === true || conn.properties?.encrypted === true;
      return {
        id: conn.id || `edge-${idx}`,
        source: conn.source,
        target: conn.target,
        type: 'smoothstep',
        style: { stroke: encrypted ? EDGE_SECURED : EDGE_NEUTRAL, strokeWidth: 1.5 },
        animated: encrypted,
      };
    })
  , [healingResult]);

  const story = riskStory(healingResult);
  const changes = healingChanges(healingResult);
  const breakdown = analysis?.severity_breakdown;
  const totalFindings = typeof analysis?.total_vulnerabilities === 'number' ? analysis.total_vulnerabilities : null;
  const added = healingResult.changes_summary?.components_added;
  const cost = healingResult.recommendations?.estimated_total_cost;
  const timeline = healingResult.recommendations?.implementation_timeline;

  const severityRows = (['critical', 'high', 'medium', 'low'] as const)
    .map((key) => ({ key, count: breakdown?.[key] }))
    .filter((row): row is { key: typeof row.key; count: number } => typeof row.count === 'number' && Number.isFinite(row.count));
  const maxSeverity = Math.max(1, ...severityRows.map((row) => row.count));

  const views: Array<{ id: typeof activeView; label: string; icon: LucideIcon }> = [
    { id: 'split', label: 'Side by side', icon: Columns2 },
    { id: 'original', label: 'Original', icon: ShieldAlert },
    { id: 'healed', label: 'Proposed', icon: ShieldCheck },
  ];

  const flowProps = { fitView: true, minZoom: 0.2, proOptions: { hideAttribution: true } } as const;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex flex-col bg-canvas animate-fade-in"
    >
      {/* Header */}
      <header className="flex shrink-0 items-center gap-3.5 border-b border-line bg-surface px-5 py-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-400/25">
          <GitCompareArrows className="h-[18px] w-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate text-[15px] font-semibold leading-6 text-zinc-50">
            Architecture Healing · Comparison View
          </h2>
          <p className="truncate text-[13px] leading-5 text-zinc-400">
            Review the original design next to the proposed hardened one, then accept or reject it.
          </p>
        </div>

        <div role="tablist" aria-label="Layout" className="flex shrink-0 rounded-lg border border-line-strong bg-surface-2 p-0.5">
          {views.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeView === id}
              onClick={() => setActiveView(id)}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                activeView === id ? 'bg-surface-3 text-zinc-50 shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Panes + analysis */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1">
          {(activeView === 'split' || activeView === 'original') && (
            <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', activeView === 'split' && 'border-r border-line')}>
              <PaneHeader
                icon={ShieldAlert}
                tone="danger"
                title="Original"
                meta={[
                  `${originalArchitecture.nodes.length} components`,
                  totalFindings !== null ? `${totalFindings} findings` : null,
                  atRiskIds.size > 0 ? `${atRiskIds.size} at risk` : null,
                ].filter(Boolean).join(' · ')}
              />
              <div className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
                <ReactFlow nodes={originalNodes} edges={originalEdges} {...flowProps}>
                  <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="rgb(255 255 255 / 0.08)" />
                  <Controls showInteractive={false} />
                  <MiniMap
                    pannable
                    zoomable
                    nodeColor={(node) => (atRiskIds.has(node.id) ? SEVERITY_COLORS.critical : categoryColor(node.data?.category).hex)}
                    maskColor="rgb(8 9 12 / 0.75)"
                    style={{ background: '#0e1015' }}
                  />
                </ReactFlow>
              </div>
            </div>
          )}

          {(activeView === 'split' || activeView === 'healed') && (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <PaneHeader
                icon={ShieldCheck}
                tone="success"
                title="Proposed"
                meta={[
                  `${healedNodes.length} components`,
                  typeof added === 'number' && added > 0 ? `+${added} security controls` : null,
                ].filter(Boolean).join(' · ')}
              />
              <div className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
                <ReactFlow nodes={healedNodes} edges={healedEdges} {...flowProps}>
                  <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="rgb(255 255 255 / 0.08)" />
                  <Controls showInteractive={false} />
                  <MiniMap
                    pannable
                    zoomable
                    nodeColor={(node) => (node.data?.added ? EDGE_SECURED : categoryColor(node.data?.category).hex)}
                    maskColor="rgb(8 9 12 / 0.75)"
                    style={{ background: '#0e1015' }}
                  />
                </ReactFlow>
              </div>
            </div>
          )}
        </div>

        {/* Analysis panel */}
        <aside className="hidden w-[340px] shrink-0 overflow-y-auto border-l border-line bg-surface lg:block">
          <div className="space-y-6 p-5">
            {story.before !== null && (
              <SideSection icon={TrendingDown} title="Risk score">
                <RiskBeforeAfter story={story} compact />
              </SideSection>
            )}

            {severityRows.length > 0 && (
              <SideSection icon={ShieldAlert} title="Findings by severity">
                <div className="space-y-2">
                  {severityRows.map(({ key, count }) => (
                    <div key={key} className="flex items-center gap-3">
                      <span className="w-16 text-xs capitalize text-zinc-400">{key}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${(count / maxSeverity) * 100}%`, backgroundColor: SEVERITY_COLORS[key] }}
                        />
                      </div>
                      <span className="w-6 text-right font-mono text-xs tabular-nums text-zinc-300">{count}</span>
                    </div>
                  ))}
                </div>
              </SideSection>
            )}

            <SideSection icon={ShieldPlus} title="Proposed changes">
              <ChangeList changes={changes} />
            </SideSection>

            {vulnerableAttacks.length > 0 && (
              <SideSection icon={Target} title="Top vulnerabilities">
                <ul className="space-y-2">
                  {vulnerableAttacks.slice(0, 5).map((attack, idx) => {
                    const affected = (attack.affected_components ?? []).map((id) => nameById.get(id) ?? id);
                    return (
                      <li key={`${attack.attack_id ?? "attack"}-${idx}`} className="rounded-xl border border-line bg-surface-2 px-3.5 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13px] font-medium text-zinc-100">{attack.attack_name}</span>
                          <SeverityBadge severity={attack.severity} />
                        </div>
                        {attack.impact && <p className="mt-1 text-xs leading-relaxed text-zinc-400">{attack.impact}</p>}
                        {affected.length > 0 && (
                          <p className="mt-1.5 truncate text-[11px] text-zinc-500">Affects {affected.join(', ')}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </SideSection>
            )}

            {(cost || timeline) && (
              <div className="grid grid-cols-2 gap-2">
                {cost && (
                  <div className="rounded-xl border border-line bg-surface-2 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      <Coins className="h-3.5 w-3.5" />Cost
                    </div>
                    <div className="mt-1.5 text-[13px] font-semibold text-zinc-100">{cost}</div>
                  </div>
                )}
                {timeline && (
                  <div className="rounded-xl border border-line bg-surface-2 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      <CalendarClock className="h-3.5 w-3.5" />Timeline
                    </div>
                    <div className="mt-1.5 text-[13px] font-semibold text-zinc-100">{timeline}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Footer: always above the React Flow panes */}
      <footer className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="secondary" onClick={downloadPdfReport} disabled={isDownloadingPdf}>
            {isDownloadingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            {isDownloadingPdf ? 'Preparing report…' : 'Download Report (PDF)'}
          </Button>
          {pdfError && <span role="alert" className="truncate text-[13px] text-red-300">{pdfError}</span>}
        </div>

        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" onClick={onReject}>
            <X className="h-4 w-4" />
            Reject
          </Button>
          <Button variant="success" onClick={onAccept}>
            <Check className="h-4 w-4" />
            Accept Secured Architecture
          </Button>
        </div>
      </footer>
    </div>
  );
};
