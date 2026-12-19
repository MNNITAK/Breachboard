/**
 * Architecture Comparison View
 * Side-by-side comparison of original vs corrected architecture
 */

'use client';

import React, { useMemo, useState } from 'react';
import { Node, Edge } from 'reactflow';
import {
  ArrowRight,
  Check,
  CircleCheck,
  GitCompare,
  Link2,
  ListChecks,
  PencilLine,
  Plus,
  ShieldCheck,
  ShieldOff,
  type LucideIcon,
} from 'lucide-react';
import { FlowCanvasWrapper } from './flow/FlowCanvas';
import { CustomNodeData, CustomEdgeData } from '../types';
import { SuggestedArchitecture } from '../types/attack';
import { backendArchitectureToFlow } from '../utils/architectureConversion';
import { componentIcon, categoryColor, typeLabel } from '../utils/componentVisuals';
import { cn } from '../utils/cn';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Badge } from './ui/badge';

interface ComparisonViewProps {
  isOpen: boolean;
  onClose: () => void;
  originalNodes: Node<CustomNodeData>[];
  originalEdges: Edge<CustomEdgeData>[];
  suggestedArchitecture: SuggestedArchitecture;
  onAccept: () => void;
  onReject: () => void;
}

type Tab = 'comparison' | 'changes' | 'recommendations';

export const ComparisonView: React.FC<ComparisonViewProps> = ({
  isOpen,
  onClose,
  originalNodes,
  originalEdges,
  suggestedArchitecture,
  onAccept,
  onReject,
}) => {
  const [selectedTab, setSelectedTab] = useState<Tab>('comparison');

  // Convert suggested architecture to React Flow format
  const { nodes: correctedNodes, edges: correctedEdges } = useMemo(
    () =>
      backendArchitectureToFlow(
        suggestedArchitecture.new_architecture.components,
        suggestedArchitecture.new_architecture.connections
      ),
    [suggestedArchitecture]
  );

  /** Node id -> component name and type, across both architectures. */
  const componentInfo = useMemo(() => {
    const info = new Map<string, { name: string; type?: string; category?: string }>();
    for (const node of [...correctedNodes, ...originalNodes]) {
      const name = node.data?.name?.trim();
      if (name) {
        info.set(node.id, {
          name,
          type: node.data.component_type || node.data.type,
          category: node.data.category,
        });
      }
    }
    for (const added of suggestedArchitecture.change_summary?.added_components ?? []) {
      if (added.id && added.label && !info.has(added.id)) info.set(added.id, { name: added.label, type: added.type });
    }
    return info;
  }, [correctedNodes, originalNodes, suggestedArchitecture]);

  if (!isOpen) return null;

  const summary = suggestedArchitecture.change_summary;
  const added = summary?.added_components ?? [];
  const modified = summary?.modified_components ?? [];
  const connections = summary?.added_connections ?? [];
  const improvements = (summary?.security_improvements ?? []).filter(Boolean);
  const mitigated = (summary?.mitigated_vulnerabilities ?? []).filter(Boolean);
  const totalChanges =
    typeof summary?.total_changes === 'number' && Number.isFinite(summary.total_changes)
      ? summary.total_changes
      : added.length + modified.length + connections.length;
  const mitigation = suggestedArchitecture.attack_mitigation;
  const techniques = (mitigation?.mitigation_techniques ?? [])
    .map((technique) => (typeof technique === 'string' ? technique : technique?.action ?? ''))
    .filter(Boolean);

  const nameOf = (id: string) => componentInfo.get(id)?.name ?? id;

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'comparison', label: 'Side-by-side' },
    { id: 'changes', label: 'Changes', count: totalChanges },
    { id: 'recommendations', label: 'Security improvements', count: improvements.length },
  ];

  return (
    <Modal
      onClose={onClose}
      icon={GitCompare}
      tone="accent"
      size="full"
      title="Architecture Comparison"
      description="Review the security improvements suggested for your architecture"
      padded={selectedTab !== 'comparison'}
      subheader={
        <div role="tablist" aria-label="Comparison views" className="flex gap-1 px-6">
          {tabs.map((tab) => {
            const active = selectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedTab(tab.id)}
                className={cn(
                  'relative flex h-10 items-center gap-2 px-3 text-[13px] font-medium transition-colors',
                  active ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
                )}
              >
                {tab.label}
                {tab.count !== undefined && <Badge tone="neutral" className="tabular-nums">{tab.count}</Badge>}
                {active && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-indigo-400" />}
              </button>
            );
          })}
        </div>
      }
      footer={
        <>
          <div className="mr-auto text-[13px] tabular-nums text-zinc-500">
            {totalChanges} {totalChanges === 1 ? 'change' : 'changes'} · {improvements.length}{' '}
            {improvements.length === 1 ? 'improvement' : 'improvements'}
          </div>
          <Button variant="secondary" onClick={onReject}>
            Keep Original
          </Button>
          <Button variant="primary" onClick={onAccept}>
            <Check className="h-4 w-4" />
            Accept Improved Architecture
          </Button>
        </>
      }
    >
      {selectedTab === 'comparison' && (
        <div className="grid h-full min-h-[420px] grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0">
          <CanvasPane
            dot="bg-red-400"
            title="Original architecture"
            subtitle={`${originalNodes.length} components · current state`}
          >
            <FlowCanvasWrapper nodes={originalNodes} edges={originalEdges} deleteEnabled={false} />
          </CanvasPane>
          <CanvasPane
            dot="bg-emerald-400"
            title="Improved architecture"
            subtitle={
              added.length > 0
                ? `${correctedNodes.length} components · ${added.length} added`
                : `${correctedNodes.length} components`
            }
          >
            <FlowCanvasWrapper nodes={correctedNodes} edges={correctedEdges} deleteEnabled={false} />
          </CanvasPane>
        </div>
      )}

      {selectedTab === 'changes' && (
        <div className="mx-auto max-w-4xl space-y-7">
          {added.length === 0 && modified.length === 0 && connections.length === 0 && (
            <EmptyState icon={ListChecks} title="No structural changes" hint="The suggestion does not add or modify components." />
          )}

          {added.length > 0 && (
            <Section icon={Plus} iconClass="text-emerald-300" title="Added components" count={added.length}>
              {added.map((component, index) => {
                const info = componentInfo.get(component.id);
                const Icon = componentIcon(component.type ?? info?.type, info?.category);
                const color = categoryColor(info?.category);
                return (
                  <div key={component.id || index} className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-4">
                    <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1', color.tile, color.text)}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium text-zinc-100">
                          {component.label || info?.name || (component.type ? typeLabel(component.type) : component.id)}
                        </span>
                        {component.type && <Badge tone="success">{typeLabel(component.type)}</Badge>}
                      </div>
                      {component.reason && <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{component.reason}</p>}
                    </div>
                  </div>
                );
              })}
            </Section>
          )}

          {modified.length > 0 && (
            <Section icon={PencilLine} iconClass="text-amber-300" title="Modified components" count={modified.length}>
              {modified.map((component, index) => (
                <div key={component.id || index} className="rounded-xl border border-line bg-surface-2 p-4">
                  <div className="text-[13px] font-medium text-zinc-100">{nameOf(component.id)}</div>
                  {(component.changes ?? []).length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {component.changes.map((change, idx) => (
                        <li key={idx} className="flex gap-2 text-[13px] text-zinc-300">
                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-zinc-500" />
                          {change}
                        </li>
                      ))}
                    </ul>
                  )}
                  {component.reason && <p className="mt-2 text-xs leading-relaxed text-zinc-500">{component.reason}</p>}
                </div>
              ))}
            </Section>
          )}

          {connections.length > 0 && (
            <Section icon={Link2} iconClass="text-indigo-300" title="New connections" count={connections.length}>
              {connections.map((connection, index) => (
                <div key={index} className="rounded-xl border border-line bg-surface-2 p-4">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-zinc-100">
                    <span>{nameOf(connection.source)}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{nameOf(connection.target)}</span>
                  </div>
                  {connection.reason && <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{connection.reason}</p>}
                </div>
              ))}
            </Section>
          )}
        </div>
      )}

      {selectedTab === 'recommendations' && (
        <div className="mx-auto max-w-4xl space-y-7">
          {mitigation && (
            <div className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Attack mitigation</div>
                  <div className="mt-0.5 text-sm font-semibold text-zinc-100">{mitigation.attack_name}</div>
                </div>
                <Badge tone={mitigation.prevented ? 'success' : 'danger'} dot>
                  {mitigation.prevented ? 'Prevented' : 'Not fully mitigated'}
                </Badge>
              </div>
              {techniques.length > 0 && (
                <div className="mt-4 border-t border-line pt-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Mitigation techniques</div>
                  <ul className="mt-2 space-y-1.5">
                    {techniques.map((technique, index) => (
                      <li key={index} className="flex gap-2 text-[13px] text-zinc-300">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-indigo-400" />
                        {technique}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <Section icon={ShieldCheck} iconClass="text-emerald-300" title="Security improvements" count={improvements.length}>
            {improvements.length === 0 ? (
              <p className="text-[13px] text-zinc-500">No security improvements were reported.</p>
            ) : (
              improvements.map((improvement, index) => (
                <div key={index} className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3">
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span className="text-[13px] leading-relaxed text-zinc-300">{improvement}</span>
                </div>
              ))
            )}
          </Section>

          <Section icon={ShieldOff} iconClass="text-red-300" title="Mitigated vulnerabilities" count={mitigated.length}>
            {mitigated.length === 0 ? (
              <p className="text-[13px] text-zinc-500">No mitigated vulnerabilities were reported.</p>
            ) : (
              mitigated.map((vulnerability, index) => (
                <div key={index} className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                  <span className="text-[13px] leading-relaxed text-zinc-300">{vulnerability}</span>
                </div>
              ))
            )}
          </Section>
        </div>
      )}
    </Modal>
  );
};

function CanvasPane({
  dot,
  title,
  subtitle,
  children,
}: {
  dot: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[360px] flex-col">
      <div className="flex items-center gap-2.5 border-b border-line px-5 py-3">
        <span className={cn('h-2 w-2 rounded-full', dot)} />
        <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
        <span className="text-xs tabular-nums text-zinc-500">{subtitle}</span>
      </div>
      <div className="relative flex-1 bg-canvas">{children}</div>
    </div>
  );
}

function Section({
  icon: Icon,
  iconClass,
  title,
  count,
  children,
}: {
  icon: LucideIcon;
  iconClass: string;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-100">
        <Icon className={cn('h-4 w-4', iconClass)} />
        {title}
        <Badge tone="neutral" className="tabular-nums">{count}</Badge>
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] text-zinc-400">
        <Icon className="h-4 w-4" />
      </div>
      <p className="mt-3 text-sm text-zinc-300">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] text-zinc-500">{hint}</p>
    </div>
  );
}
