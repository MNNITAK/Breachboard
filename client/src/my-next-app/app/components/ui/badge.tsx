/**
 * Small status labels. Colour carries meaning only: severity, outcome, or difficulty.
 */

import React from 'react';
import { cn } from '../../utils/cn';

export type BadgeTone = 'neutral' | 'accent' | 'critical' | 'high' | 'medium' | 'low' | 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-white/[0.06] text-zinc-300 ring-white/10',
  accent: 'bg-indigo-500/12 text-indigo-300 ring-indigo-400/25',
  critical: 'bg-red-500/12 text-red-300 ring-red-400/30',
  high: 'bg-orange-500/12 text-orange-300 ring-orange-400/30',
  medium: 'bg-amber-500/12 text-amber-300 ring-amber-400/30',
  low: 'bg-sky-500/12 text-sky-300 ring-sky-400/30',
  info: 'bg-zinc-500/12 text-zinc-300 ring-zinc-400/25',
  success: 'bg-emerald-500/12 text-emerald-300 ring-emerald-400/30',
  warning: 'bg-amber-500/12 text-amber-300 ring-amber-400/30',
  danger: 'bg-red-500/12 text-red-300 ring-red-400/30',
};

/** Hex colours for the same severities, for charts, bars and SVG. */
export const SEVERITY_COLORS: Record<string, string> = {
  critical: '#f87171',
  high: '#fb923c',
  medium: '#fbbf24',
  low: '#38bdf8',
  info: '#a1a1aa',
};

export function severityTone(severity: string | undefined | null): BadgeTone {
  const key = String(severity ?? '').toLowerCase();
  return key === 'critical' || key === 'high' || key === 'medium' || key === 'low' ? key : 'info';
}

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

export function Badge({ tone = 'neutral', dot, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-4 ring-1 ring-inset',
        TONES[tone],
        className
      )}
      {...props}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function SeverityBadge({ severity, className }: { severity: string | undefined | null; className?: string }) {
  const label = String(severity ?? 'info').toLowerCase();
  return (
    <Badge tone={severityTone(label)} dot className={cn('capitalize', className)}>
      {label}
    </Badge>
  );
}
