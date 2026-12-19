/**
 * Case Study Analysis Modal Component
 * Analyzes current architecture against historical cybersecurity incidents from VCDB
 */

'use client';
import React, { useState, useCallback } from 'react';
import { Node, Edge } from 'reactflow';
import {
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  Database,
  FileSearch,
  Gauge,
  Info,
  Lightbulb,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Swords,
  Target,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Modal } from '../ui/modal';
import { Button } from '../ui/button';
import { Badge, type BadgeTone } from '../ui/badge';
import { CustomNodeData, CustomEdgeData } from '../../types';
import { postJson } from '../../config/api';
import { useAsyncResult } from '../../utils/useAsyncResult';
import { cn } from '../../utils/cn';

interface CaseStudyAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodes: Node<CustomNodeData>[];
  edges: Edge<CustomEdgeData>[];
  architectureName: string;
}

interface CaseStudyResult {
  similar_cases: Array<{
    incident_id: string;
    industry: string;
    country: string;
    actor: string;
    action: string;
    asset: string;
    impact_overall_rating: string;
    summary: string;
    /** Only present for results from a real incident dataset. */
    distance?: number;
    year?: string;
  }>;
  analysis: {
    risk_patterns: string[];
    recommendations: string[];
    /** Only present for results from a real incident dataset. */
    confidence_score?: number;
  };
  meta: {
    total_cases_analyzed: number;
    search_strategy: string;
    vcdb_available: boolean;
  };
}

/** Older backends return `{ suggestions, analysis_summary, similar_cases }`, possibly wrapped. */
interface LegacyCaseStudyResult {
  similar_cases?: CaseStudyResult['similar_cases'];
  suggestions?: string[];
  analysis_summary?: {
    total_cases_found?: number;
    common_vulnerabilities?: string[];
  };
}

type CaseStudyPayload = CaseStudyResult | LegacyCaseStudyResult;
type CaseStudyResponse = CaseStudyPayload | { case_study_results: CaseStudyPayload };

const IMPACT_TONES: Record<string, BadgeTone> = {
  severe: 'critical',
  critical: 'critical',
  major: 'high',
  high: 'high',
  moderate: 'medium',
  medium: 'medium',
  minor: 'low',
  low: 'low',
};

const impactTone = (rating: string | undefined): BadgeTone =>
  IMPACT_TONES[String(rating ?? '').toLowerCase()] ?? 'neutral';

/** Text worth showing: not empty, and not a placeholder like "undefined" or "Unknown". */
const present = (value: unknown): value is string | number => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'string') return false;
  const text = value.trim().toLowerCase();
  return text !== '' && text !== 'undefined' && text !== 'null' && text !== 'nan';
};

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const CaseStudyAnalysisModal: React.FC<CaseStudyAnalysisModalProps> = ({
  isOpen,
  onClose,
  nodes,
  edges,
  architectureName
}) => {
  const [selectedIncident, setSelectedIncident] = useState<string | null>(null);

  // The parent mounts this only while open, so the analysis runs once per opening
  const loadCaseStudies = useCallback(async (): Promise<CaseStudyResult> => {
    if (!nodes.length) {
      throw new Error('No architecture components to analyze');
    }

    const architecture = {
      metadata: {
        company_name: architectureName,
        architecture_type: "custom",
        security_level: "medium",
        description: `Architecture analysis for ${architectureName}`
      },
      nodes: nodes.map(node => ({
        id: node.id,
        type: node.type,
        category: node.data?.category || 'compute',
        name: node.data?.name || node.id,
        properties: node.data || {}
      })),
      connections: edges.map(edge => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: edge.data?.type || 'connection',
        properties: edge.data || {}
      }))
    };

    const result = await postJson<CaseStudyResponse>('analyze-case-studies', {
      architecture,
      attack: null // Can be extended to include specific attack context
    });

    // Handle both old and new response formats
    const caseStudyData: CaseStudyPayload =
      'case_study_results' in result ? result.case_study_results : result;

    // If the data has the old format, convert it to new format
    if ('suggestions' in caseStudyData && caseStudyData.suggestions && caseStudyData.analysis_summary) {
      return {
        similar_cases: caseStudyData.similar_cases || [],
        analysis: {
          risk_patterns: [
            `Found ${caseStudyData.analysis_summary?.total_cases_found || 0} similar historical incidents`,
            "Analysis based on historical incident patterns",
            ...(caseStudyData.analysis_summary?.common_vulnerabilities || []).slice(0, 2)
          ],
          recommendations: caseStudyData.suggestions || [],
          confidence_score: 0.8
        },
        meta: {
          total_cases_analyzed: caseStudyData.analysis_summary?.total_cases_found || 0,
          search_strategy: "Historical incident analysis",
          vcdb_available: false
        }
      };
    }

    return caseStudyData as CaseStudyResult;
  }, [nodes, edges, architectureName]);

  const { state, retry: handleAnalyze } = useAsyncResult(loadCaseStudies);
  const isAnalyzing = state.status === 'loading';
  const analysisResult = state.status === 'success' ? state.data : null;
  const error = state.status === 'error' ? state.error : null;

  if (!isOpen) return null;

  const cases = analysisResult?.similar_cases ?? [];
  const riskPatterns = (analysisResult?.analysis?.risk_patterns ?? []).filter(present);
  const recommendations = (analysisResult?.analysis?.recommendations ?? []).filter(present);
  const meta = analysisResult?.meta;
  const confidence = analysisResult?.analysis?.confidence_score;

  return (
    <Modal
      onClose={onClose}
      icon={BookOpen}
      tone="accent"
      size="xl"
      title="Case Study Analysis"
      description={
        architectureName
          ? `Historical incidents similar to ${architectureName}`
          : 'Historical incidents similar to your architecture'
      }
      headerExtra={
        <Button variant="secondary" size="sm" onClick={handleAnalyze} disabled={isAnalyzing || !nodes.length}>
          {isAnalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
          {isAnalyzing ? 'Analyzing...' : 'Re-analyze'}
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Overview */}
        {meta && !isAnalyzing && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {isFiniteNumber(meta.total_cases_analyzed) && (
              <StatCard icon={Database} label={meta.vcdb_available ? 'Cases analyzed' : 'Patterns checked'}>
                <span className="text-2xl font-semibold tabular-nums text-zinc-50">
                  {meta.total_cases_analyzed.toLocaleString()}
                </span>
              </StatCard>
            )}
            <StatCard icon={FileSearch} label="Data source">
              {meta.vcdb_available ? (
                <Badge tone="success" dot>VCDB dataset</Badge>
              ) : (
                <Badge tone="warning" dot>Illustrative examples</Badge>
              )}
            </StatCard>
            {isFiniteNumber(confidence) && (
              <StatCard icon={Gauge} label="Confidence">
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-semibold tabular-nums text-zinc-50">{Math.round(confidence * 100)}%</span>
                  <div className="h-1.5 flex-1 rounded-full bg-white/[0.06]">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        confidence >= 0.8 ? 'bg-emerald-400' : confidence >= 0.6 ? 'bg-amber-400' : 'bg-red-400'
                      )}
                      style={{ width: `${Math.min(100, Math.max(0, confidence * 100))}%` }}
                    />
                  </div>
                </div>
              </StatCard>
            )}
          </div>
        )}

        {meta && !meta.vcdb_available && !isAnalyzing && (
          <div className="flex gap-2.5 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3.5 py-3 text-[13px] text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>The incident dataset is not available, so these are illustrative examples, not real incidents.</span>
          </div>
        )}

        {/* Loading */}
        {isAnalyzing && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-300" />
            <p className="mt-4 text-sm text-zinc-300">Analyzing architecture</p>
            <p className="mt-1 max-w-sm text-[13px] text-zinc-500">
              Comparing your components and connections with historical security incidents.
            </p>
          </div>
        )}

        {/* Error */}
        {error && !isAnalyzing && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200"
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <div className="font-medium">Analysis failed</div>
              <div className="mt-0.5 text-red-200/80">{error}</div>
            </div>
            {nodes.length > 0 && (
              <Button variant="secondary" size="xs" onClick={handleAnalyze}>
                <RotateCcw className="h-3.5 w-3.5" />
                Try again
              </Button>
            )}
          </div>
        )}

        {/* Results */}
        {analysisResult && !isAnalyzing && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_1fr]">
            <section>
              <SectionHeading icon={Swords} title="Similar historical incidents" count={cases.length} />
              {cases.length === 0 ? (
                <EmptyState icon={FileSearch} title="No similar incidents" hint="No historical incident matched this architecture." />
              ) : (
                <div className="space-y-2.5">
                  {cases.map((incident, index) => {
                    const key = incident.incident_id || String(index);
                    const expanded = selectedIncident === key;
                    const match = isFiniteNumber(incident.distance)
                      ? Math.round(Math.min(1, Math.max(0, 1 - incident.distance)) * 100)
                      : null;
                    const facts: Array<{ icon: LucideIcon; label: string; value: unknown }> = [
                      { icon: Building2, label: 'Industry', value: incident.industry },
                      { icon: MapPin, label: 'Location', value: incident.country },
                      { icon: CalendarDays, label: 'Year', value: incident.year },
                      { icon: UserRound, label: 'Actor', value: incident.actor },
                    ];
                    const shownFacts = facts.filter((fact) => present(fact.value));
                    return (
                      <div
                        key={key}
                        className={cn(
                          'rounded-xl border transition-colors',
                          expanded
                            ? 'border-indigo-400/50 bg-accent-soft ring-1 ring-indigo-400/30'
                            : 'border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3'
                        )}
                      >
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => setSelectedIncident(expanded ? null : key)}
                          className="w-full rounded-xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          <div className="flex items-center gap-2">
                            {present(incident.incident_id) && (
                              <span className="truncate font-mono text-xs tabular-nums text-zinc-400">
                                {incident.incident_id}
                              </span>
                            )}
                            {present(incident.impact_overall_rating) && (
                              <Badge tone={impactTone(incident.impact_overall_rating)} dot className="capitalize">
                                {incident.impact_overall_rating}
                              </Badge>
                            )}
                            <span className="ml-auto flex items-center gap-2">
                              {match !== null && (
                                <Badge tone="accent" className="tabular-nums">
                                  {match}% match
                                </Badge>
                              )}
                              <ChevronDown
                                className={cn('h-4 w-4 text-zinc-500 transition-transform', expanded && 'rotate-180')}
                              />
                            </span>
                          </div>

                          {(present(incident.action) || present(incident.asset)) && (
                            <div className="mt-3 space-y-1.5 text-[13px]">
                              {present(incident.action) && (
                                <div className="flex gap-2">
                                  <Swords className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                                  <span className="text-zinc-500">Attack</span>
                                  <span className="text-zinc-200">{incident.action}</span>
                                </div>
                              )}
                              {present(incident.asset) && (
                                <div className="flex gap-2">
                                  <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                                  <span className="text-zinc-500">Assets</span>
                                  <span className="text-zinc-200">{incident.asset}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {shownFacts.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                              {shownFacts.map(({ icon: Icon, label, value }) => (
                                <span key={label} className="inline-flex items-center gap-1.5" title={label}>
                                  <Icon className="h-3.5 w-3.5 text-zinc-500" />
                                  <span className="sr-only">{label}: </span>
                                  {String(value)}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>

                        {expanded && (
                          <div className="border-t border-line px-4 pb-4 pt-3">
                            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Summary</div>
                            <p className="mt-1 text-[13px] leading-relaxed text-zinc-300">
                              {present(incident.summary) ? incident.summary : 'No summary is available for this incident.'}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <div className="space-y-6">
              <section>
                <SectionHeading icon={TriangleAlert} title="Identified risk patterns" count={riskPatterns.length} />
                {riskPatterns.length === 0 ? (
                  <p className="text-[13px] text-zinc-500">No specific risk patterns identified.</p>
                ) : (
                  <ul className="space-y-2">
                    {riskPatterns.map((pattern, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] leading-relaxed text-zinc-300"
                      >
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span className="min-w-0 break-words">{pattern}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <SectionHeading icon={ShieldCheck} title="Security recommendations" count={recommendations.length} />
                {recommendations.length === 0 ? (
                  <p className="text-[13px] text-zinc-500">No specific recommendations available.</p>
                ) : (
                  <ol className="space-y-2">
                    {recommendations.map((recommendation, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] leading-relaxed text-zinc-300"
                      >
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                        <span className="min-w-0 break-words">{recommendation}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {present(meta?.search_strategy) && (
                <p className="text-xs text-zinc-500">
                  Search strategy: <span className="text-zinc-400">{meta?.search_strategy}</span>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

function StatCard({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function SectionHeading({ icon: Icon, title, count }: { icon: LucideIcon; title: string; count: number }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-100">
      <Icon className="h-4 w-4 text-zinc-400" />
      {title}
      <Badge tone="neutral" className="tabular-nums">{count}</Badge>
    </h3>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] text-zinc-400">
        <Icon className="h-4 w-4" />
      </div>
      <p className="mt-3 text-sm text-zinc-300">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] text-zinc-500">{hint}</p>
    </div>
  );
}

export default CaseStudyAnalysisModal;
