"use client";

import React, { useId, useState } from 'react';
import { AlertCircle, Bot, LayoutTemplate, Loader2, Sparkles } from 'lucide-react';
import { errorMessage, postJson } from '../../config/api';
import { useAiStatus } from '../../config/ai';
import { useAiConsent } from '../../config/aiPreference';
import { BackendConnection, BackendNode } from '../../utils/architectureConversion';
import { Modal } from '../ui/modal';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { cn } from '../../utils/cn';

export interface GeneratedArchitecture {
  metadata?: { company_name?: string };
  nodes: BackendNode[];
  connections: BackendConnection[];
}

/** The backend wraps the architecture in `{ architecture }`; older builds return it bare. */
type GenerateResponse =
  | GeneratedArchitecture
  | { architecture: GeneratedArchitecture; adjustments?: string[] };

const MAX_PROMPT_LENGTH = 1000;

const EXAMPLE_PROMPTS = [
  {
    label: 'E-commerce',
    prompt: 'E-commerce platform with web servers, product database, payment gateway, and user authentication',
  },
  {
    label: 'Healthcare',
    prompt: 'Healthcare system with patient records database, secure API, HIPAA-compliant storage, and mobile access',
  },
  {
    label: 'Multi-tenant SaaS',
    prompt: 'SaaS application with multi-tenant architecture, microservices, Redis cache, and monitoring',
  },
  {
    label: 'Trading platform',
    prompt: 'Financial trading platform with real-time data feeds, high-frequency trading servers, and backup systems',
  },
];

interface AISuggestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onArchitectureGenerated: (architecture: GeneratedArchitecture) => void;
}

export const AISuggestionModal: React.FC<AISuggestionModalProps> = ({
  isOpen,
  onClose,
  onArchitectureGenerated
}) => {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const promptId = useId();
  const ai = useAiStatus();
  const useAi = ai.enabled && ai.features.includes('generate-architecture');
  const consent = useAiConsent();

  if (!isOpen) return null;

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Please enter a description for your architecture');
      return;
    }

    if (useAi && !(await consent.ensure())) return;

    setIsGenerating(true);
    setError('');

    try {
      // With an AI deployment configured the model drafts the diagram (validated by the backend);
      // otherwise the backend picks a starter template by keyword.
      const result = await postJson<GenerateResponse>(
        useAi ? 'ai/generate-architecture' : 'generate-architecture',
        { prompt: prompt.trim() }
      );
      const architecture = 'architecture' in result ? result.architecture : result;

      if (!Array.isArray(architecture?.nodes) || architecture.nodes.length === 0) {
        throw new Error('The backend did not return any components for that description.');
      }

      onArchitectureGenerated({ ...architecture, connections: architecture.connections ?? [] });
      setPrompt('');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const modelName = ai.deployment || 'the model';
  const canSubmit = prompt.trim().length > 0 && !isGenerating;

  return (
    <Modal
      onClose={onClose}
      icon={Sparkles}
      tone="accent"
      size="md"
      dismissible={!isGenerating}
      title={useAi ? 'Generate an Architecture with AI' : 'Quick Start from a Description'}
      description={
        useAi
          ? `Describe your system and ${modelName} drafts the diagram`
          : 'Describe your system and get a matching starter architecture'
      }
      headerExtra={
        useAi ? (
          <Badge tone="accent">
            <Bot className="h-3 w-3" />
            AI model
          </Badge>
        ) : (
          <Badge tone="neutral">
            <LayoutTemplate className="h-3 w-3" />
            Template match
          </Badge>
        )
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isGenerating}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleGenerate} disabled={!canSubmit}>
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Architecture
              </>
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* How the description is used */}
        <div className="flex items-start gap-3 rounded-lg border border-indigo-400/20 bg-indigo-500/[0.07] px-3.5 py-3 text-[13px] leading-relaxed text-indigo-100/90">
          {useAi ? (
            <Bot className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
          ) : (
            <LayoutTemplate className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
          )}
          <p>
            {useAi ? (
              <>
                <span className="font-medium text-indigo-200">{ai.deployment || 'A language model'}</span> drafts the
                diagram from your description, using only components from the library. Review it before relying on it.
              </>
            ) : (
              <>
                A starter template is chosen from keywords in your description (e-commerce, healthcare, banking, or a
                general web app). Configure an AI deployment to have a model draft the diagram instead.
              </>
            )}
          </p>
        </div>

        {/* Prompt */}
        <div>
          <label htmlFor={promptId} className="mb-1.5 block text-[13px] font-medium text-zinc-200">
            Describe your architecture
          </label>
          <textarea
            id={promptId}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_LENGTH))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canSubmit) {
                e.preventDefault();
                void handleGenerate();
              }
            }}
            maxLength={MAX_PROMPT_LENGTH}
            rows={6}
            placeholder="e.g. An e-commerce platform with web servers, a product catalog database, Redis for sessions, a payment gateway and secure user login"
            className="w-full resize-none rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 disabled:opacity-60"
            disabled={isGenerating}
          />
          <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500">
            <span>Mention the kind of company, key components and any compliance or security needs.</span>
            <span className={cn('shrink-0 pl-3 font-mono tabular-nums', prompt.length >= MAX_PROMPT_LENGTH && 'text-amber-300')}>
              {prompt.length}/{MAX_PROMPT_LENGTH}
            </span>
          </div>
        </div>

        {/* Examples */}
        <div>
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Try an example</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_PROMPTS.map((example) => {
              const active = prompt === example.prompt;
              return (
                <button
                  key={example.label}
                  type="button"
                  title={example.prompt}
                  onClick={() => {
                    setPrompt(example.prompt);
                    setError('');
                  }}
                  disabled={isGenerating}
                  className={cn(
                    'h-7 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-40',
                    active
                      ? 'border-indigo-400/50 bg-accent-soft text-indigo-200'
                      : 'border-line-strong bg-surface-2 text-zinc-300 hover:bg-surface-3 hover:text-zinc-100'
                  )}
                >
                  {example.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <div>
              <p className="font-medium text-red-100">Could not generate an architecture</p>
              <p className="mt-0.5 text-red-200/90">{error}</p>
            </div>
          </div>
        )}

        {isGenerating && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-[13px]"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-300" />
            <div>
              <p className="font-medium text-zinc-200">Generating architecture</p>
              <p className="text-zinc-400">
                {useAi
                  ? 'The model is drafting your architecture. This usually takes 10 to 30 seconds.'
                  : 'Matching your description to a starter template and loading the system.'}
              </p>
            </div>
          </div>
        )}
      </div>
      {consent.dialog}
    </Modal>
  );
};
