/**
 * Architecture Versioning UI
 * Timeline view showing history of architecture improvements.
 * Mount it only while open: it reads saved versions from the browser on mount.
 */

'use client';

import React, { useState } from 'react';
import { Node, Edge } from 'reactflow';
import {
  Boxes,
  Cable,
  CalendarClock,
  Check,
  FolderOpen,
  GitCompareArrows,
  History,
  Inbox,
  MousePointerClick,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { CustomNodeData, CustomEdgeData } from '../types';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { categoryColor, componentIcon, typeLabel } from '../utils/componentVisuals';
import { cn } from '../utils/cn';

const VERSIONS_STORAGE_KEY = 'architecture_versions';

export interface ArchitectureVersion {
  id: string;
  version: number;
  timestamp: string;
  name: string;
  description: string;
  attack_mitigated?: string;
  changes_count: number;
  security_improvements: string[];
  nodes: Node<CustomNodeData>[];
  edges: Edge<CustomEdgeData>[];
}

interface ArchitectureVersioningProps {
  isOpen: boolean;
  onClose: () => void;
  currentNodes: Node<CustomNodeData>[];
  currentEdges: Edge<CustomEdgeData>[];
  onLoadVersion: (version: ArchitectureVersion) => void;
}

/** Read saved versions from this browser. Runs once, when the modal mounts. */
function readStoredVersions(): { versions: ArchitectureVersion[]; error: string | null } {
  try {
    const stored = localStorage.getItem(VERSIONS_STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return { versions: Array.isArray(parsed) ? (parsed as ArchitectureVersion[]) : [], error: null };
  } catch {
    return { versions: [], error: 'Saved versions could not be read from this browser.' };
  }
}

const nodeLabel = (node: Node<CustomNodeData>) => node.data?.name || node.id;

/** What `base` has that `other` lacks, and the reverse, by node id. */
export function compareVersions(base: ArchitectureVersion, other: ArchitectureVersion) {
  const baseIds = new Set(base.nodes.map(n => n.id));
  const otherIds = new Set(other.nodes.map(n => n.id));
  return {
    onlyInBase: base.nodes.filter(n => !otherIds.has(n.id)).map(nodeLabel),
    onlyInOther: other.nodes.filter(n => !baseIds.has(n.id)).map(nodeLabel),
    sharedCount: base.nodes.filter(n => otherIds.has(n.id)).length,
    connectionDelta: base.edges.length - other.edges.length,
  };
}

// ---------- display helpers (never show NaN / undefined) ----------

const countOf = (list: unknown): number => (Array.isArray(list) ? list.length : 0);

function formatDate(timestamp: string | undefined): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-line-strong bg-surface-2 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25';

function VersionMeta({ version }: { version: ArchitectureVersion }) {
  const changes = typeof version.changes_count === 'number' && Number.isFinite(version.changes_count) ? version.changes_count : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-zinc-500">
      <span className="flex items-center gap-1"><Boxes className="h-3.5 w-3.5" />{plural(countOf(version.nodes), 'node')}</span>
      <span className="flex items-center gap-1"><Cable className="h-3.5 w-3.5" />{plural(countOf(version.edges), 'edge')}</span>
      {changes > 0 && <span>{plural(changes, 'change')}</span>}
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: typeof Inbox; title: string; hint?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] text-zinc-400">
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-3 text-sm text-zinc-300">{title}</div>
      {hint && <div className="mt-1 text-[13px] text-zinc-500">{hint}</div>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-4">
      <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums text-zinc-50">{value}</div>
    </div>
  );
}

export const ArchitectureVersioning: React.FC<ArchitectureVersioningProps> = ({
  isOpen,
  onClose,
  currentNodes,
  currentEdges,
  onLoadVersion,
}) => {
  const [initial] = useState(readStoredVersions);
  const [versions, setVersions] = useState<ArchitectureVersion[]>(initial.versions);
  const [selectedVersion, setSelectedVersion] = useState<ArchitectureVersion | null>(null);
  const [isNaming, setIsNaming] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [compareWithId, setCompareWithId] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(initial.error);

  const persist = (updatedVersions: ArchitectureVersion[]): boolean => {
    try {
      localStorage.setItem(VERSIONS_STORAGE_KEY, JSON.stringify(updatedVersions));
      setVersions(updatedVersions);
      setStorageError(null);
      return true;
    } catch {
      setStorageError('The version could not be saved: browser storage is full or unavailable.');
      return false;
    }
  };

  const startNaming = () => {
    setDraftName(`Version ${versions.length + 1}`);
    setDraftDescription('');
    setIsNaming(true);
  };

  // Save current architecture as a new version
  const handleSaveVersion = () => {
    const versionName = draftName.trim();
    if (!versionName) return;

    const newVersion: ArchitectureVersion = {
      id: `v${Date.now()}`,
      version: versions.reduce((highest, v) => Math.max(highest, v.version), 0) + 1,
      timestamp: new Date().toISOString(),
      name: versionName,
      description: draftDescription.trim() || 'Architecture snapshot',
      changes_count: 0,
      security_improvements: [],
      nodes: currentNodes,
      edges: currentEdges,
    };

    if (persist([...versions, newVersion])) {
      setIsNaming(false);
      setSelectedVersion(newVersion);
    }
  };

  // Delete a version (after inline confirmation)
  const handleDeleteVersion = (versionId: string) => {
    if (persist(versions.filter(v => v.id !== versionId))) {
      setPendingDeleteId(null);
      setCompareWithId(null);
      setSelectedVersion(null);
    }
  };

  const compareWith = versions.find(v => v.id === compareWithId) ?? null;
  const comparison =
    selectedVersion && compareWith ? compareVersions(selectedVersion, compareWith) : null;

  if (!isOpen) return null;

  // Newest first in the list
  const listed = [...versions].reverse();

  return (
    <Modal
      onClose={onClose}
      icon={History}
      tone="accent"
      size="xl"
      title="Version History"
      description="Save snapshots of your architecture, compare them and load an earlier one."
      headerExtra={versions.length > 0 ? <Badge tone="neutral">{plural(versions.length, 'version')}</Badge> : undefined}
      padded={false}
      className="h-[86vh]"
    >
      <div className="flex h-full min-h-0">
        {/* Version list */}
        <aside className="flex w-80 shrink-0 flex-col border-r border-line bg-surface">
          <div className="shrink-0 border-b border-line p-4">
            {isNaming ? (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveVersion();
                }}
              >
                <input
                  autoFocus
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Version name"
                  aria-label="Version name"
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Description (optional)"
                  aria-label="Version description"
                  className={INPUT_CLASS}
                />
                <div className="flex gap-2 pt-1">
                  <Button type="submit" variant="primary" size="sm" disabled={!draftName.trim()} className="flex-1">
                    <Check className="h-4 w-4" />
                    Save version
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setIsNaming(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                variant="primary"
                onClick={startNaming}
                disabled={currentNodes.length === 0}
                className="w-full"
              >
                <Save className="h-4 w-4" />
                Save Current as New Version
              </Button>
            )}
            {currentNodes.length === 0 && !isNaming && (
              <p className="mt-2 text-xs text-zinc-500">Add components to the canvas to save a version.</p>
            )}
            {storageError && (
              <div role="alert" className="mt-3 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3 py-2 text-xs text-red-200">
                {storageError}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {versions.length === 0 ? (
              <EmptyState icon={Inbox} title="No versions saved yet" hint="Save the current canvas to create your first version." />
            ) : (
              <ul className="space-y-1.5 p-3">
                {listed.map((version) => {
                  const selected = selectedVersion?.id === version.id;
                  const date = formatDate(version.timestamp);
                  return (
                    <li key={version.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedVersion(version)}
                        aria-current={selected ? 'true' : undefined}
                        className={cn(
                          'w-full rounded-xl border p-3 text-left transition-colors',
                          selected
                            ? 'border-indigo-400/50 bg-accent-soft ring-1 ring-indigo-400/30'
                            : 'border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3'
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <Badge tone={selected ? 'accent' : 'neutral'} className="font-mono">v{version.version}</Badge>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-zinc-100">{version.name || 'Untitled'}</span>
                        </div>
                        {date && <div className="mt-1.5 text-xs text-zinc-500">{date}</div>}
                        {version.attack_mitigated && (
                          <div className="mt-1.5 flex items-center gap-1 text-xs text-emerald-300">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Mitigated: {version.attack_mitigated}</span>
                          </div>
                        )}
                        <div className="mt-2">
                          <VersionMeta version={version} />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Version details */}
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {selectedVersion ? (
            <VersionDetails
              version={selectedVersion}
              versions={versions}
              pendingDelete={pendingDeleteId === selectedVersion.id}
              onAskDelete={() => setPendingDeleteId(selectedVersion.id)}
              onCancelDelete={() => setPendingDeleteId(null)}
              onDelete={() => handleDeleteVersion(selectedVersion.id)}
              onLoad={() => onLoadVersion(selectedVersion)}
              compareWithId={compareWithId}
              onCompareWith={setCompareWithId}
              comparison={comparison}
              compareWith={compareWith}
            />
          ) : (
            <EmptyState
              icon={MousePointerClick}
              title="Select a version to view details"
              hint={versions.length > 0 ? 'Pick one from the list to load, compare or delete it.' : undefined}
            />
          )}
        </div>
      </div>
    </Modal>
  );
};

interface VersionDetailsProps {
  version: ArchitectureVersion;
  versions: ArchitectureVersion[];
  pendingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
  onLoad: () => void;
  compareWithId: string | null;
  onCompareWith: (id: string | null) => void;
  comparison: ReturnType<typeof compareVersions> | null;
  compareWith: ArchitectureVersion | null;
}

function VersionDetails({
  version,
  versions,
  pendingDelete,
  onAskDelete,
  onCancelDelete,
  onDelete,
  onLoad,
  compareWithId,
  onCompareWith,
  comparison,
  compareWith,
}: VersionDetailsProps) {
  const date = formatDate(version.timestamp);
  const nodes = Array.isArray(version.nodes) ? version.nodes : [];
  const improvements = Array.isArray(version.security_improvements) ? version.security_improvements : [];

  return (
    <div className="space-y-6 p-6">
      {/* Title + actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone="accent" className="font-mono">v{version.version}</Badge>
            <h3 className="truncate text-base font-semibold text-zinc-50">{version.name || 'Untitled'}</h3>
          </div>
          {version.description && <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">{version.description}</p>}
          {date && (
            <div className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
              <CalendarClock className="h-3.5 w-3.5" />
              Saved {date}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {pendingDelete ? (
            <>
              <span className="text-[13px] text-zinc-300">Delete this version?</span>
              <Button variant="danger" size="sm" onClick={onDelete}>Delete</Button>
              <Button variant="secondary" size="sm" onClick={onCancelDelete}>Keep</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={onAskDelete} className="hover:text-red-300">
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
              <Button variant="primary" size="sm" onClick={onLoad}>
                <FolderOpen className="h-4 w-4" />
                Load This Version
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Components" value={nodes.length} />
        <Stat label="Connections" value={countOf(version.edges)} />
        <Stat label="Security features" value={improvements.length} />
      </div>

      {/* Compare */}
      <section className="rounded-xl border border-line bg-surface-2 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-zinc-500" />
            <h4 className="text-sm font-semibold text-zinc-100">Compare</h4>
          </div>
          <select
            value={compareWithId ?? ''}
            onChange={(e) => onCompareWith(e.target.value || null)}
            disabled={versions.length < 2}
            aria-label="Compare with another version"
            className={cn(INPUT_CLASS, 'ml-auto w-64 disabled:opacity-50')}
          >
            <option value="">
              {versions.length < 2 ? 'Save 2 versions to compare' : 'Compare with…'}
            </option>
            {versions
              .filter(v => v.id !== version.id)
              .map(v => (
                <option key={v.id} value={v.id}>
                  v{v.version} · {v.name}
                </option>
              ))}
          </select>
        </div>

        {comparison && compareWith && (
          <div className="mt-4 border-t border-line pt-4">
            <div className="grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center gap-2 font-medium text-emerald-300">
                  <Plus className="h-3.5 w-3.5" />
                  Only in {version.name}
                  <Badge tone="neutral">{comparison.onlyInBase.length}</Badge>
                </div>
                {comparison.onlyInBase.length === 0 ? (
                  <div className="text-zinc-500">None</div>
                ) : (
                  <ul className="space-y-1 text-zinc-300">
                    {comparison.onlyInBase.map((name, i) => <li key={i} className="truncate">{name}</li>)}
                  </ul>
                )}
              </div>
              <div>
                <div className="mb-2 flex items-center gap-2 font-medium text-red-300">
                  <span className="w-3.5 text-center">−</span>
                  Only in {compareWith.name}
                  <Badge tone="neutral">{comparison.onlyInOther.length}</Badge>
                </div>
                {comparison.onlyInOther.length === 0 ? (
                  <div className="text-zinc-500">None</div>
                ) : (
                  <ul className="space-y-1 text-zinc-300">
                    {comparison.onlyInOther.map((name, i) => <li key={i} className="truncate">{name}</li>)}
                  </ul>
                )}
              </div>
            </div>
            <div className="mt-4 text-xs text-zinc-500">
              {plural(comparison.sharedCount, 'component')} in common · connections:{' '}
              {comparison.connectionDelta === 0
                ? 'same count'
                : `${comparison.connectionDelta > 0 ? '+' : ''}${comparison.connectionDelta}`}
            </div>
          </div>
        )}
      </section>

      {/* Security improvements */}
      {improvements.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-zinc-500" />
            <h4 className="text-sm font-semibold text-zinc-100">Security improvements</h4>
          </div>
          <ul className="space-y-1.5">
            {improvements.map((improvement, index) => (
              <li key={index} className="flex items-start gap-2 text-[13px] text-zinc-300">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>{improvement}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Components */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Boxes className="h-4 w-4 text-zinc-500" />
          <h4 className="text-sm font-semibold text-zinc-100">Components</h4>
          <Badge tone="neutral">{nodes.length}</Badge>
        </div>
        {nodes.length === 0 ? (
          <p className="text-[13px] text-zinc-500">This version has no components.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {nodes.map((node) => {
              const type = node.data?.component_type || node.data?.type || '';
              const Icon = componentIcon(type, node.data?.category);
              const color = categoryColor(node.data?.category);
              return (
                <div key={node.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-2 p-3">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1', color.tile)}>
                    <Icon className={cn('h-4 w-4', color.text)} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-zinc-100">
                      {node.data?.name || (type ? typeLabel(type) : node.id)}
                    </div>
                    {type && <div className="truncate text-xs text-zinc-500">{typeLabel(type)}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
