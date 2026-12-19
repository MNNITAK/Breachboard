/**
 * Live lab: starts real containers for the current diagram on the lab VM (via /lab,
 * which requires sign-in and adds the lab secret server-side), lists attacks, runs
 * them and tears the environment down. One lab at a time, shared by all users.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Container, FlaskConical, Loader2, Play, Power, RotateCcw, TriangleAlert } from 'lucide-react';
import type { Architecture } from '../types';
import { Button } from './ui/button';
import { Badge, SeverityBadge } from './ui/badge';

interface LabComponent {
  id: string;
  name: string;
  type: string;
  lab_type: string;
  status: string;
}

interface LabEnvironment {
  environment_id: string;
  state: string;
  expires_in: number;
  components: LabComponent[];
  skipped: Array<{ name: string; type: string; reason: string }>;
  attacks_run: Array<{ attack_id: string; at: number }>;
}

interface LabStatus {
  busy: boolean;
  mine: boolean;
  busy_for: number;
  environment: LabEnvironment | null;
  ttl_seconds: number;
}

interface LabAttack {
  id: string;
  name?: string;
  description?: string;
  severity?: string;
}

interface AttackFinding {
  target: string;
  title: string;
  severity: string;
  evidence: string;
}

interface AttackResult {
  attack_id?: string;
  simulated?: boolean;
  results?: {
    attack_type?: string;
    success?: boolean;
    error?: string;
    findings?: AttackFinding[];
    systems_compromised?: string[];
    data_accessed?: string[];
    lateral_movement?: string[];
    duration_seconds?: number;
  };
  impact?: { business_impact?: string };
  recommendations?: string[];
}

const LAB_BASE = '/lab/lab';

async function labFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${LAB_BASE}${path}`, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new Error('Cannot reach the live lab.');
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Non-JSON error body.
  }
  if (!response.ok) {
    const detail = body && typeof body === 'object' ? (body as Record<string, unknown>).detail : null;
    const error = new Error(typeof detail === 'string' ? detail : `Live lab returned ${response.status}`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return body as T;
}

const minutes = (seconds: number) => `${Math.max(1, Math.ceil(seconds / 60))} min`;

export function LiveLabPanel({ architecture }: { architecture: Architecture }) {
  const [status, setStatus] = useState<LabStatus | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [attacks, setAttacks] = useState<LabAttack[]>([]);
  const [results, setResults] = useState<AttackResult[]>([]);

  const environment = status?.mine ? status.environment : null;

  const refresh = useCallback(async () => {
    try {
      const next = await labFetch<LabStatus>('/status');
      setStatus(next);
      setUnavailable(null);
      if (next.mine && next.environment) {
        const list = await labFetch<{ attacks: LabAttack[] }>(`/environments/${next.environment.environment_id}/attacks`);
        setAttacks(list.attacks);
      } else {
        setAttacks([]);
      }
    } catch (err) {
      setUnavailable(err instanceof Error ? err.message : 'The live lab is unavailable.');
    }
  }, []);

  useEffect(() => {
    // Initial status load from the lab; state is set once the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(null);
      await refresh();
    }
  };

  const start = () =>
    run('start', async () => {
      await labFetch('/environments', {
        method: 'POST',
        body: JSON.stringify({ architecture: { nodes: architecture.nodes.map(({ id, type, name }) => ({ id, type, name })) } }),
      });
      setResults([]);
    });

  const stop = () =>
    run('stop', async () => {
      if (environment) await labFetch(`/environments/${environment.environment_id}`, { method: 'DELETE' });
      setResults([]);
    });

  const attack = (attackId: string) =>
    run(attackId, async () => {
      if (!environment) return;
      const { result } = await labFetch<{ result: AttackResult }>(`/environments/${environment.environment_id}/attacks`, {
        method: 'POST',
        body: JSON.stringify({ attack_id: attackId }),
      });
      setResults((previous) => [result, ...previous].slice(0, 5));
    });

  return (
    <section className="rounded-xl border border-line bg-surface-2/60 p-4" aria-label="Live lab">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-emerald-300" />
          <h3 className="text-sm font-semibold text-zinc-100">Live lab</h3>
          <Badge tone="info">real containers</Badge>
          <Badge tone="danger">real attacks</Badge>
        </div>
        <Button variant="ghost" size="xs" onClick={() => void refresh()} disabled={busy !== null} aria-label="Refresh live lab status">
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {unavailable ? (
        <p className="text-[13px] text-zinc-400">{unavailable}</p>
      ) : !status ? (
        <p className="flex items-center gap-2 text-[13px] text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking the lab...
        </p>
      ) : !environment ? (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-zinc-400">
            Runs your diagram&apos;s web server, database, firewall and workstation as isolated, intentionally
            vulnerable containers on the lab VM (one of each, at most). The lab stops itself after{' '}
            {minutes(status.ttl_seconds)}.
          </p>
          {status.busy ? (
            <p className="text-[13px] text-amber-300">
              Someone else is using the lab. It frees up in about {minutes(status.busy_for)}.
            </p>
          ) : (
            <Button variant="primary" size="sm" onClick={start} disabled={busy !== null || architecture.nodes.length === 0}>
              {busy === 'start' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
              {busy === 'start' ? 'Starting containers (up to 2 min)...' : 'Start live lab'}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-zinc-300">
            <span>
              Running <span className="font-mono text-xs text-zinc-500">{environment.environment_id}</span>
            </span>
            <span className="text-zinc-500">· stops in {minutes(environment.expires_in)}</span>
            <Button variant="secondary" size="xs" onClick={stop} disabled={busy !== null} className="ml-auto">
              {busy === 'stop' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
              Stop lab
            </Button>
          </div>

          <ul className="grid gap-2 sm:grid-cols-2">
            {environment.components.map((component) => (
              <li key={component.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[13px]">
                <Container className="h-4 w-4 text-zinc-500" />
                <span className="flex-1 truncate text-zinc-200">{component.name}</span>
                <span className="font-mono text-xs text-zinc-500">{component.lab_type}</span>
                <Badge tone={component.status === 'running' ? 'success' : 'warning'} dot>
                  {component.status}
                </Badge>
              </li>
            ))}
          </ul>
          {environment.skipped.length > 0 && (
            <p className="text-xs text-zinc-500">
              Not in the lab: {environment.skipped.map((s) => `${s.name} (${s.reason})`).join('; ')}
            </p>
          )}

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Attacks</h4>
            <div className="flex flex-wrap gap-2">
              {attacks.map((item) => (
                <Button key={item.id} variant="secondary" size="xs" onClick={() => attack(item.id)} disabled={busy !== null} title={item.description}>
                  {busy === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  {item.name ?? item.id}
                </Button>
              ))}
            </div>
          </div>

          {results.map((result, index) => (
            <AttackReport key={index} result={result} />
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-red-300">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}
    </section>
  );
}

function AttackReport({ result }: { result: AttackResult }) {
  const details = result.results ?? {};
  const findings = details.findings ?? [];
  return (
    <article className="space-y-3 rounded-lg border border-line bg-black/30 p-3">
      <header className="flex flex-wrap items-center gap-2">
        <h4 className="text-[13px] font-semibold text-zinc-100">{details.attack_type ?? result.attack_id}</h4>
        <Badge tone={details.success ? 'danger' : 'success'} dot>
          {details.success ? 'succeeded' : 'blocked / nothing found'}
        </Badge>
        {result.impact?.business_impact && <Badge tone="neutral">impact: {result.impact.business_impact}</Badge>}
        {typeof details.duration_seconds === 'number' && (
          <span className="ml-auto text-xs tabular-nums text-zinc-500">{details.duration_seconds}s</span>
        )}
      </header>
      {details.error && <p className="text-[13px] text-red-300">{details.error}</p>}
      {findings.length > 0 ? (
        <ul className="space-y-1.5">
          {findings.map((finding, index) => (
            <li key={index} className="flex items-start gap-2 text-[13px]">
              <SeverityBadge severity={finding.severity} />
              <span className="flex-1 text-zinc-200">
                <span className="text-zinc-500">{finding.target}:</span> {finding.title}
                {finding.evidence && <span className="block font-mono text-[11px] text-zinc-500">{finding.evidence}</span>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        !details.error && <p className="text-[13px] text-zinc-400">No weaknesses found by this attack.</p>
      )}
      {(details.systems_compromised?.length ?? 0) > 0 && (
        <p className="text-xs text-zinc-400">Compromised: {details.systems_compromised?.join(', ')}</p>
      )}
      {(details.data_accessed?.length ?? 0) > 0 && (
        <p className="text-xs text-zinc-400">Data read: {details.data_accessed?.join(', ')}</p>
      )}
      {(details.lateral_movement?.length ?? 0) > 0 && (
        <p className="text-xs text-zinc-400">Movement: {details.lateral_movement?.join(', ')}</p>
      )}
      {(result.recommendations?.length ?? 0) > 0 && (
        <div>
          <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Fix</h5>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-zinc-300">
            {result.recommendations?.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
    </article>
  );
}
