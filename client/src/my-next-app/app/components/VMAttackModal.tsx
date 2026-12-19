/**
 * VM Attack Simulation Modal
 * Model-based attack scenarios against the current architecture: no real systems are touched.
 */

import React, { useState, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  CircleCheck,
  Clock,
  Loader2,
  Percent,
  Play,
  RotateCcw,
  ShieldAlert,
  SquareTerminal,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { Architecture } from '../types';
import { errorMessage, postJson } from '../config/api';
import { useAsyncResult } from '../utils/useAsyncResult';
import { humanize } from '../utils/componentVisuals';
import { cn } from '../utils/cn';
import { Modal } from './ui/modal';
import { LiveLabPanel } from './LiveLabPanel';
import { Button } from './ui/button';
import { Badge, SeverityBadge } from './ui/badge';

interface VMAttackScenario {
  id: string;
  name: string;
  description: string;
  category: string;
  severity: string;
  success_probability: number;
  estimated_duration: string;
  affected_components: string[];
}

interface VMAttackScenariosResponse {
  scenarios?: VMAttackScenario[];
}

interface VMAttackResult {
  success?: boolean;
  compromised_nodes?: string[];
  attack_timeline?: Array<string | Record<string, unknown>>;
}

interface VMAttackModalProps {
  onClose: () => void;
  architecture: Architecture;
}

/** Timeline entries are strings today; tolerate structured entries without crashing. */
const timelineText = (step: string | Record<string, unknown>): string => {
  if (typeof step === 'string') return step;
  const description = step.description ?? step.action ?? step.name;
  return typeof description === 'string' ? description : JSON.stringify(step);
};

const formatProbability = (value: unknown): string | null =>
  typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value * 100)}%` : null;

const INTENSITY_LEVELS = ['low', 'medium', 'high'];
const STEALTH_LEVELS = ['noisy', 'normal', 'stealthy'];

/** Mount this only while it is open: it loads scenarios for the architecture it is given. */
const VMAttackModal: React.FC<VMAttackModalProps> = ({ onClose, architecture }) => {
  const [selectedScenario, setSelectedScenario] = useState<VMAttackScenario | null>(null);
  const [attackConfig, setAttackConfig] = useState({
    intensity: 'medium',
    stealth_level: 'normal',
    speed: 'normal',
    scope: 'multiple_targets'
  });
  const [executing, setExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<VMAttackResult | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  // Load VM attack scenarios
  const loadScenarios = useCallback(
    () => postJson<VMAttackScenariosResponse>('vm-attack-scenarios', { architecture }),
    [architecture]
  );
  const { state: scenarioState, retry: loadAttackScenarios } = useAsyncResult(loadScenarios);
  const loading = scenarioState.status === 'loading';
  const vmScenarios = scenarioState.status === 'success' ? scenarioState.data.scenarios ?? [] : [];
  const error =
    executionError ??
    (scenarioState.status === 'error'
      ? `Could not load attack scenarios: ${scenarioState.error}`
      : null);

  /** Scenario and result payloads refer to components by id or name; show names. */
  const componentName = useMemo(() => {
    const names = new Map<string, string>();
    for (const node of architecture.nodes ?? []) {
      if (node.id && node.name) names.set(node.id, node.name);
    }
    return (ref: string) => names.get(ref) ?? ref;
  }, [architecture]);

  // Execute VM attack
  const executeAttack = async (scenario: VMAttackScenario) => {
    setExecuting(true);
    setExecutionError(null);
    try {
      const result = await postJson<VMAttackResult>('vm-attack-execute', {
        architecture,
        attack_id: scenario.id,
        config: attackConfig
      });
      setExecutionResult(result);
    } catch (err) {
      setExecutionError(`The simulation did not run: ${errorMessage(err)}`);
    } finally {
      setExecuting(false);
    }
  };

  const backToScenarios = () => {
    setExecutionResult(null);
    setSelectedScenario(null);
    setExecutionError(null);
  };

  const view: 'list' | 'configure' | 'result' = executionResult
    ? 'result'
    : selectedScenario
      ? 'configure'
      : 'list';

  let footer: React.ReactNode = undefined;
  if (view === 'configure' && selectedScenario) {
    footer = (
      <>
        <Button variant="secondary" onClick={backToScenarios} disabled={executing} className="mr-auto">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button variant="primary" onClick={() => executeAttack(selectedScenario)} disabled={executing}>
          {executing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {executing ? 'Running simulation...' : 'Execute Attack Simulation'}
        </Button>
      </>
    );
  } else if (view === 'result') {
    footer = (
      <Button variant="secondary" onClick={backToScenarios}>
        <RotateCcw className="h-4 w-4" />
        New attack
      </Button>
    );
  }

  const affected = (selectedScenario?.affected_components ?? []).filter(Boolean);
  const compromised = (executionResult?.compromised_nodes ?? []).filter(Boolean);
  const timeline = executionResult?.attack_timeline ?? [];

  return (
    <Modal
      onClose={onClose}
      icon={SquareTerminal}
      tone="danger"
      size="lg"
      title="VM Attack Simulation"
      description="Model-based simulation: no real systems are attacked"
      footer={footer}
    >
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200"
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            {!selectedScenario && (
              <Button variant="secondary" size="xs" onClick={loadAttackScenarios} className="-my-0.5">
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </Button>
            )}
          </div>
        )}

        {view === 'list' && <LiveLabPanel architecture={architecture} />}

        {/* Scenario list */}
        {view === 'list' && (
          <section>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-100">Available attack scenarios</h3>
              {!loading && !error && (
                <span className="text-xs tabular-nums text-zinc-500">
                  {vmScenarios.length} {vmScenarios.length === 1 ? 'scenario' : 'scenarios'}
                </span>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading scenarios for this architecture...
              </div>
            ) : vmScenarios.length === 0 ? (
              <EmptyState
                icon={SquareTerminal}
                title={error ? 'No scenarios to show' : 'No attack scenarios found'}
                hint={
                  error
                    ? 'Retry once the simulation backend is reachable.'
                    : 'The backend found no attack scenarios for this architecture.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {vmScenarios.map((scenario) => {
                  const probability = formatProbability(scenario.success_probability);
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => {
                        setSelectedScenario(scenario);
                        setExecutionError(null);
                      }}
                      className="flex flex-col rounded-xl border border-line bg-surface-2 p-4 text-left transition-colors hover:border-line-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-[13px] font-medium leading-5 text-zinc-100">{scenario.name}</span>
                        {scenario.severity && <SeverityBadge severity={scenario.severity} />}
                      </div>
                      {scenario.description && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">{scenario.description}</p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-500">
                        {scenario.category && <Badge tone="neutral">{humanize(scenario.category)}</Badge>}
                        {scenario.estimated_duration && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {scenario.estimated_duration}
                          </span>
                        )}
                        {probability && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Percent className="h-3.5 w-3.5" />
                            {probability} success
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Configuration */}
        {view === 'configure' && selectedScenario && (
          <section className="space-y-5">
            <div className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-zinc-50">{selectedScenario.name}</h3>
                {selectedScenario.severity && <SeverityBadge severity={selectedScenario.severity} />}
              </div>
              {selectedScenario.description && (
                <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">{selectedScenario.description}</p>
              )}
              {affected.length > 0 && (
                <div className="mt-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Affects</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {affected.map((ref) => (
                      <Badge key={ref} tone="neutral">
                        {componentName(ref)}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Segmented
                label="Attack intensity"
                options={INTENSITY_LEVELS}
                value={attackConfig.intensity}
                onChange={(intensity) => setAttackConfig({ ...attackConfig, intensity })}
              />
              <Segmented
                label="Stealth level"
                options={STEALTH_LEVELS}
                value={attackConfig.stealth_level}
                onChange={(stealth_level) => setAttackConfig({ ...attackConfig, stealth_level })}
              />
            </div>
          </section>
        )}

        {/* Results */}
        {view === 'result' && executionResult && (
          <section className="space-y-5">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Results</div>
              <h3 className="mt-0.5 text-sm font-semibold text-zinc-100">{selectedScenario?.name}</h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <ResultStat
                icon={executionResult.success ? ShieldAlert : CircleCheck}
                tone={executionResult.success ? 'danger' : 'success'}
                label="Outcome"
                value={executionResult.success ? 'Attack succeeded' : 'Attack failed'}
              />
              <ResultStat label="Compromised" value={String(compromised.length)} numeric />
              <ResultStat label="Steps" value={String(timeline.length)} numeric />
            </div>

            {compromised.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-zinc-100">Compromised components</h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {compromised.map((ref) => (
                    <Badge key={ref} tone="danger">
                      {componentName(ref)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {timeline.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-zinc-100">Attack timeline</h4>
                <ol className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                  {timeline.map((step, index) => (
                    <li
                      key={index}
                      className="flex gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[13px] text-zinc-300"
                    >
                      <span className="w-5 shrink-0 text-right font-mono text-xs leading-5 tabular-nums text-zinc-500">
                        {index + 1}
                      </span>
                      <span className="leading-5">{timelineText(step)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
};

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[13px] font-medium text-zinc-200">{label}</div>
      <div role="group" aria-label={label} className="grid grid-cols-3 gap-0.5 rounded-lg border border-line-strong bg-surface-2 p-0.5">
        {options.map((option) => {
          const active = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option)}
              className={cn(
                'h-8 rounded-md text-[13px] font-medium transition-colors',
                active ? 'bg-accent-soft text-indigo-200 ring-1 ring-inset ring-indigo-400/30' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              )}
            >
              {humanize(option)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ResultStat({
  label,
  value,
  icon: Icon,
  tone,
  numeric,
}: {
  label: string;
  value: string;
  icon?: LucideIcon;
  tone?: 'success' | 'danger';
  numeric?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-4">
      <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">{label}</div>
      <div
        className={cn(
          'mt-1.5 flex items-center gap-2',
          numeric ? 'text-2xl font-semibold tabular-nums text-zinc-50' : 'text-sm font-medium',
          tone === 'success' && 'text-emerald-300',
          tone === 'danger' && 'text-red-300'
        )}
      >
        {Icon && <Icon className="h-4 w-4" />}
        {value}
      </div>
    </div>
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

export default VMAttackModal;
