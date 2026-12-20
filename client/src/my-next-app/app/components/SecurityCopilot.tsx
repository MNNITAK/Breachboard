/**
 * Security copilot: a chat about the current diagram's analysis.
 *
 * The backend grounds every answer in the rule engine's findings for this
 * architecture. Answers are rendered as plain text, never as HTML.
 */

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bot, Info, Loader2, MessageSquare, SendHorizontal, Sparkles } from 'lucide-react';
import { Architecture } from '../types';
import { errorMessage, postJson } from '../config/api';
import { useAiConsent } from '../config/aiPreference';
import { formatAnswer } from '../utils/answerText';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { cn } from '../utils/cn';

interface AskResponse {
  answer: string;
  cited_findings: string[];
  unverified_references: string[];
  truncated: boolean;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  cited?: string[];
  unverified?: string[];
  truncated?: boolean;
}

interface SecurityCopilotProps {
  architecture: Architecture;
  deployment: string | null;
}

const MAX_QUESTION_LENGTH = 1500;

const SUGGESTED_QUESTIONS = [
  'What is the single most important thing to fix first, and why?',
  'Write a short executive summary of this assessment for a non-technical manager.',
  'How could an attacker get from the internet to my most sensitive data?',
  'Which fixes are cheap and quick, and which need real investment?',
];

function AssistantAvatar() {
  return (
    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-300 ring-1 ring-indigo-400/25">
      <Bot className="h-4 w-4" />
    </div>
  );
}

export const SecurityCopilot: React.FC<SecurityCopilotProps> = ({ architecture, deployment }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const consent = useAiConsent();

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, isAsking]);

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAsking) return;
    if (!(await consent.ensure())) return;

    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: 'user', content: trimmed }]);
    setQuestion('');
    setError(null);
    setIsAsking(true);

    try {
      const result = await postJson<AskResponse>('ai/ask', { architecture, question: trimmed, history });
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: result.answer,
          cited: result.cited_findings,
          unverified: result.unverified_references,
          truncated: result.truncated,
        },
      ]);
    } catch (err) {
      // Put the question back so it is not lost, and drop the unanswered turn.
      setMessages((current) => current.slice(0, -1));
      setQuestion(trimmed);
      setError(errorMessage(err));
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="mx-auto flex h-full min-h-[420px] w-full max-w-4xl flex-col gap-4">
      <div className="flex items-start gap-2.5 rounded-lg border border-indigo-400/20 bg-indigo-500/[0.06] px-3.5 py-3 text-[13px] leading-relaxed text-indigo-100/90">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
        <p>
          <span className="font-semibold text-indigo-100">AI copilot{deployment ? ` (${deployment})` : ''}.</span>{' '}
          Answers are written by a language model from the rule-based findings for this diagram. The findings
          and scores in the other tabs are the source of truth; check anything important against them. Your
          diagram and question are sent to Groq for processing.
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex flex-col items-center pt-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04]">
              <Sparkles className="h-5 w-5 text-indigo-300" />
            </div>
            <p className="mt-3 text-sm text-zinc-300">Ask about this architecture&apos;s security</p>
            <p className="mt-1 text-[13px] text-zinc-500">Ask your own question, or start with one of these:</p>
            <div className="mt-5 grid w-full gap-2 text-left sm:grid-cols-2">
              {SUGGESTED_QUESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => ask(suggestion)}
                  disabled={isAsking}
                  className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-[13px] leading-snug text-zinc-300 transition-colors hover:border-line-strong hover:bg-surface-3 hover:text-zinc-100 disabled:opacity-50"
                >
                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) =>
          message.role === 'user' ? (
            <div key={index} className="flex justify-end">
              <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-accent-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-zinc-100 ring-1 ring-inset ring-indigo-400/25">
                {message.content}
              </div>
            </div>
          ) : (
            <div key={index} className="flex justify-start gap-3">
              <AssistantAvatar />
              <div className="min-w-0 max-w-[85%] rounded-xl rounded-tl-sm border border-line bg-surface-2 px-4 py-3 text-[13px] text-zinc-300">
                <div className="whitespace-pre-wrap break-words leading-relaxed">
                  {formatAnswer(message.content).map((segment, i) =>
                    segment.style === 'bold' ? (
                      <strong key={i} className="font-semibold text-zinc-50">{segment.text}</strong>
                    ) : segment.style === 'code' ? (
                      <code key={i} className="rounded bg-white/[0.06] px-1 py-px font-mono text-[12px] text-indigo-200">
                        {segment.text}
                      </code>
                    ) : (
                      <span key={i}>{segment.text}</span>
                    ),
                  )}
                </div>

                {message.cited && message.cited.length > 0 && (
                  <div className="mt-3 border-t border-line pt-2.5">
                    <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Cited findings</div>
                    <div className="flex flex-wrap gap-1.5">
                      {message.cited.map((id) => (
                        <Badge key={id} tone="neutral" className="font-mono">
                          {id}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {message.unverified && message.unverified.length > 0 && (
                  <p
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3 py-2.5 text-[12px] leading-relaxed text-amber-200"
                  >
                    <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                    <span>
                      This answer mentions {message.unverified.join(', ')}, which the rule engine did not report for
                      this diagram. Treat that part with caution.
                    </span>
                  </p>
                )}
                {message.truncated && (
                  <p className="mt-2 text-[12px] text-zinc-500">The answer was cut off at the length limit.</p>
                )}
              </div>
            </div>
          ),
        )}

        {isAsking && (
          <div className="flex justify-start gap-3">
            <AssistantAvatar />
            <div className="flex items-center gap-2 rounded-xl rounded-tl-sm border border-line bg-surface-2 px-4 py-3 text-[13px] text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
              Thinking…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-3 text-[13px] text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <input
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, MAX_QUESTION_LENGTH))}
          placeholder="Ask about this architecture's security…"
          aria-label="Question for the AI copilot"
          disabled={isAsking}
          className={cn(
            'h-9 w-full flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 text-sm text-zinc-100',
            'placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25',
            'disabled:opacity-60'
          )}
        />
        <Button type="submit" disabled={isAsking || !question.trim()}>
          <SendHorizontal className="h-4 w-4" />
          Ask
        </Button>
      </form>
      {consent.dialog}
    </div>
  );
};
