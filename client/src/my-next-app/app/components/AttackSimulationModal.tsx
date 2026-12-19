/**
 * Cyber Attack Simulation
 * Pick an attack from the catalog, configure its parameters and run it against the architecture.
 */

'use client';

import React, { useState, useEffect, useId } from 'react';
import { Crosshair, Loader2, Search, SearchX, Swords, Target, TriangleAlert } from 'lucide-react';
import { Node } from 'reactflow';
import {
  AttackData,
  AttackDefinition,
  ConfiguredAttack,
  AttackParameter,
  AttackParameterValue,
  AttackCategory,
  AttackDifficulty,
} from '../types/attack';
import { filterNodesBySelector, nodeOptionLabel } from '../utils/nodeSelector';
import { attackStorage } from '../utils/attackStorage';
import { humanize } from '../utils/componentVisuals';
import { cn } from '../utils/cn';
import { CustomNodeData } from '../types';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Badge, type BadgeTone } from './ui/badge';

interface AttackSimulationModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodes: Node<CustomNodeData>[]; // Available nodes for selection
  onRunAttack: (attack: ConfiguredAttack) => void;
}

const DIFFICULTY_TONES: Record<AttackDifficulty, BadgeTone> = {
  easy: 'success',
  medium: 'warning',
  hard: 'danger',
};

function difficultyTone(difficulty: string | undefined): BadgeTone {
  return (difficulty && DIFFICULTY_TONES[difficulty as AttackDifficulty]) || 'neutral';
}

function formatDuration(seconds: number | undefined): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}

const fieldClass =
  'w-full rounded-lg border border-line-strong bg-surface-2 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25';
const inputClass = cn(fieldClass, 'h-9');
const overline = 'text-[11px] font-medium uppercase tracking-wider text-zinc-500';

export const AttackSimulationModal: React.FC<AttackSimulationModalProps> = ({
  isOpen,
  onClose,
  nodes,
  onRunAttack,
}) => {
  const [attackCatalog, setAttackCatalog] = useState<AttackData | null>(null);
  const [selectedAttack, setSelectedAttack] = useState<AttackDefinition | null>(null);
  const [attackParameters, setAttackParameters] = useState<Record<string, AttackParameterValue>>({});
  const [catalogError, setCatalogError] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<AttackCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const fieldIdPrefix = useId();

  // Load the attack catalog the first time the modal opens
  useEffect(() => {
    if (!isOpen || attackCatalog) return;
    let cancelled = false;
    attackStorage.loadAttackCatalog().then((catalog) => {
      if (cancelled) return;
      setAttackCatalog(catalog);
      setCatalogError(catalog === null);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, attackCatalog]);

  const handleAttackSelect = (attack: AttackDefinition) => {
    // Start each attack from its catalog defaults
    const defaultParams: Record<string, AttackParameterValue> = {};
    Object.entries(attack.user_configurable_parameters).forEach(([key, param]) => {
      if ('default' in param) {
        defaultParams[key] = param.default;
      }
    });
    setSelectedAttack(attack);
    setAttackParameters(defaultParams);
  };

  const handleParameterChange = (paramName: string, value: AttackParameterValue) => {
    setAttackParameters((prev) => ({
      ...prev,
      [paramName]: value,
    }));
  };

  const handleRunAttack = () => {
    if (!selectedAttack) return;

    const configuredAttack: ConfiguredAttack = {
      attack_id: selectedAttack.attack_id,
      attack_name: selectedAttack.attack_name,
      category: selectedAttack.category,
      configured_at: new Date().toISOString(),
      parameters: attackParameters,
    };

    // Save to localStorage
    attackStorage.saveCurrentAttack(configuredAttack);

    // Trigger attack validation
    onRunAttack(configuredAttack);
  };

  const filteredAttacks = attackCatalog?.attacks.filter((attack) => {
    const matchesCategory = selectedCategory === 'all' || attack.category === selectedCategory;
    const matchesSearch =
      searchQuery === '' ||
      attack.attack_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      attack.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  if (!isOpen) return null;

  const isLoadingCatalog = !attackCatalog && !catalogError;
  const parameterEntries = selectedAttack ? Object.entries(selectedAttack.user_configurable_parameters) : [];
  const duration = formatDuration(selectedAttack?.typical_duration_seconds);

  return (
    <Modal
      onClose={onClose}
      icon={Crosshair}
      tone="danger"
      size="xl"
      title="Cyber Attack Simulation"
      description="Configure an attack and test how your architecture holds up against it"
      padded={false}
      footer={
        <>
          <div className="mr-auto min-w-0 truncate text-[13px] text-zinc-500">
            {selectedAttack ? (
              <>
                <span className="text-zinc-300">{selectedAttack.attack_name}</span>
                {parameterEntries.length > 0 &&
                  ` · ${parameterEntries.length} parameter${parameterEntries.length === 1 ? '' : 's'}`}
              </>
            ) : (
              'Select an attack to configure'
            )}
          </div>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleRunAttack} disabled={!selectedAttack}>
            <Swords className="h-4 w-4" />
            Run Attack Simulation
          </Button>
        </>
      }
    >
      <div className="grid h-[min(68vh,680px)] grid-cols-1 md:grid-cols-[minmax(300px,380px)_1fr]">
        {/* Attack list */}
        <div className="flex min-h-0 flex-col border-b border-line md:border-b-0 md:border-r">
          <div className="space-y-2 border-b border-line p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                aria-label="Search attacks"
                placeholder="Search attacks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(inputClass, 'pl-9')}
              />
            </div>
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as AttackCategory | 'all')}
              className={inputClass}
            >
              <option value="all">All categories</option>
              {attackCatalog?.attack_catalog.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {humanize(cat)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between px-4 pb-1 pt-3">
            <span className={overline}>Attacks</span>
            {filteredAttacks && (
              <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                {filteredAttacks.length}
                {attackCatalog && filteredAttacks.length !== attackCatalog.attacks.length &&
                  ` / ${attackCatalog.attacks.length}`}
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4 pt-2">
            {catalogError && (
              <div
                role="alert"
                className="flex gap-2.5 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200"
              >
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>The attack catalog could not be loaded. Reload the page to try again.</span>
              </div>
            )}

            {isLoadingCatalog && (
              <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading attack catalog...
              </div>
            )}

            {filteredAttacks?.length === 0 && (
              <EmptyState
                icon={SearchX}
                title="No attacks match"
                hint="Try a different search or category."
                className="py-12"
              />
            )}

            {filteredAttacks?.map((attack) => {
              const selected = selectedAttack?.attack_id === attack.attack_id;
              return (
                <button
                  key={attack.attack_id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleAttackSelect(attack)}
                  className={cn(
                    'w-full rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                    selected
                      ? 'border-indigo-400/50 bg-accent-soft ring-1 ring-indigo-400/30'
                      : 'border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3'
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[13px] font-medium leading-5 text-zinc-100">{attack.attack_name}</span>
                    {attack.difficulty && (
                      <Badge tone={difficultyTone(attack.difficulty)} className="capitalize">
                        {attack.difficulty}
                      </Badge>
                    )}
                  </div>
                  {attack.description && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">{attack.description}</p>
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    {attack.category && <Badge tone="neutral">{humanize(attack.category)}</Badge>}
                    {attack.mitre_attack_id && (
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500">{attack.mitre_attack_id}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Configuration */}
        <div className="min-h-0 overflow-y-auto">
          {selectedAttack ? (
            <div className="space-y-6 px-6 py-5">
              <section>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-zinc-50">{selectedAttack.attack_name}</h3>
                  {selectedAttack.mitre_attack_id && (
                    <Badge tone="neutral" className="font-mono tabular-nums">
                      {selectedAttack.mitre_attack_id}
                    </Badge>
                  )}
                </div>
                {selectedAttack.description && (
                  <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">{selectedAttack.description}</p>
                )}

                <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {selectedAttack.category && (
                    <Stat label="Category">{humanize(selectedAttack.category)}</Stat>
                  )}
                  {selectedAttack.difficulty && (
                    <Stat label="Difficulty">
                      <Badge tone={difficultyTone(selectedAttack.difficulty)} className="capitalize">
                        {selectedAttack.difficulty}
                      </Badge>
                    </Stat>
                  )}
                  {selectedAttack.detection_difficulty && (
                    <Stat label="Detection">
                      <span className="capitalize">{selectedAttack.detection_difficulty}</span>
                    </Stat>
                  )}
                  {duration && (
                    <Stat label="Typical duration">
                      <span className="font-mono tabular-nums">{duration}</span>
                    </Stat>
                  )}
                </dl>
              </section>

              <section>
                <h4 className="text-sm font-semibold text-zinc-100">Parameters</h4>
                {parameterEntries.length === 0 ? (
                  <p className="mt-2 text-[13px] text-zinc-500">This attack has no configurable parameters.</p>
                ) : (
                  <div className="mt-3 space-y-4">
                    {parameterEntries.map(([paramName, param]) => {
                      const fieldId = `${fieldIdPrefix}-${paramName}`;
                      return (
                        <div key={paramName} className="space-y-1.5">
                          <label htmlFor={fieldId} className="block text-[13px] font-medium text-zinc-200">
                            {param.label}
                            {param.required && <span className="ml-1 text-red-400">*</span>}
                          </label>
                          {param.description && <p className="text-xs text-zinc-500">{param.description}</p>}
                          <AttackParameterInput
                            id={fieldId}
                            parameter={param}
                            value={attackParameters[paramName]}
                            onChange={(value) => handleParameterChange(paramName, value)}
                            nodes={nodes}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <EmptyState
              icon={Target}
              title="Select an attack to configure"
              hint="Pick an attack from the list to see its details and set its parameters."
              className="h-full"
            />
          )}
        </div>
      </div>
    </Modal>
  );
};

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <dt className={overline}>{label}</dt>
      <dd className="mt-1 text-[13px] font-medium text-zinc-200">{children}</dd>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  hint,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', className)}>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] text-zinc-400">
        <Icon className="h-4 w-4" />
      </div>
      <p className="mt-3 text-sm text-zinc-300">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] text-zinc-500">{hint}</p>
    </div>
  );
}

/**
 * Parameter Input Component
 */
interface AttackParameterInputProps {
  id: string;
  parameter: AttackParameter;
  value: AttackParameterValue;
  onChange: (value: AttackParameterValue) => void;
  nodes: Node<CustomNodeData>[];
}

const AttackParameterInput: React.FC<AttackParameterInputProps> = ({
  id,
  parameter,
  value,
  onChange,
  nodes,
}) => {
  const selectedOptions = (e: React.ChangeEvent<HTMLSelectElement>) =>
    Array.from(e.target.selectedOptions, (option) => option.value).filter(Boolean);

  switch (parameter.type) {
    case 'text':
      return (
        <input
          id={id}
          type="text"
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      );

    case 'textarea':
      return (
        <textarea
          id={id}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          className={cn(fieldClass, 'py-2 font-mono text-[13px]')}
        />
      );

    case 'number':
    case 'slider': {
      const fallback = Number.isFinite(parameter.default) ? parameter.default : Number.isFinite(parameter.min) ? parameter.min : 0;
      const current = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
      return (
        <div className="flex items-center gap-3">
          <input
            type="range"
            aria-label={parameter.label}
            min={parameter.min}
            max={parameter.max}
            value={current}
            onChange={(e) => onChange(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-indigo-500"
          />
          <input
            id={id}
            type="number"
            min={parameter.min}
            max={parameter.max}
            value={current}
            onChange={(e) => onChange(Number(e.target.value))}
            className={cn(inputClass, 'w-24 font-mono tabular-nums')}
          />
        </div>
      );
    }

    case 'select':
      return (
        <select
          id={id}
          value={typeof value === 'string' ? value : parameter.default}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        >
          {parameter.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );

    case 'multiselect':
      return (
        <select
          id={id}
          multiple
          value={Array.isArray(value) ? value : parameter.default}
          onChange={(e) => onChange(selectedOptions(e))}
          className={cn(fieldClass, 'min-h-[104px] py-1.5')}
        >
          {parameter.options.map((option) => (
            <option key={option} value={option} className="rounded px-1.5 py-1">
              {option}
            </option>
          ))}
        </select>
      );

    case 'boolean':
      return (
        <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13px] text-zinc-300">
          <input
            id={id}
            type="checkbox"
            checked={typeof value === 'boolean' ? value : parameter.default}
            onChange={(e) => onChange(e.target.checked)}
            className="h-4 w-4 cursor-pointer rounded border-line-strong accent-indigo-500"
          />
          Enabled
        </label>
      );

    case 'node_selector': {
      const matchingNodes = filterNodesBySelector(nodes, parameter.filter);
      if (matchingNodes.length === 0) {
        return (
          <div className="flex gap-2.5 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3.5 py-3 text-[13px] text-amber-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              {nodes.length === 0
                ? 'Add components to the canvas to choose a target.'
                : `No component on the canvas matches this target (${parameter.filter}).`}
            </div>
          </div>
        );
      }

      if (parameter.multiple) {
        return (
          <select
            id={id}
            multiple
            value={Array.isArray(value) ? value : []}
            onChange={(e) => onChange(selectedOptions(e))}
            className={cn(fieldClass, 'min-h-[104px] py-1.5')}
          >
            {matchingNodes.map((node) => (
              <option key={node.id} value={node.id} className="rounded px-1.5 py-1">
                {nodeOptionLabel(node)}
              </option>
            ))}
          </select>
        );
      }

      return (
        <select
          id={id}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        >
          <option value="">Select a component...</option>
          {matchingNodes.map((node) => (
            <option key={node.id} value={node.id}>
              {nodeOptionLabel(node)}
            </option>
          ))}
        </select>
      );
    }

    default:
      return null;
  }
};
