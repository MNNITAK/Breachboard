/**
 * Modal shell used by every dialog in the app, so they all look and behave the same:
 * dimmed backdrop, Escape and backdrop click close it, a header with an icon, title and
 * description, a scrollable body and an optional footer.
 */

'use client';

import React, { useEffect, useId } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { cn } from '../../utils/cn';

export type ModalTone = 'accent' | 'danger' | 'success' | 'warning' | 'neutral';
export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

const TONES: Record<ModalTone, string> = {
  accent: 'bg-indigo-500/12 text-indigo-300 ring-indigo-400/25',
  danger: 'bg-red-500/12 text-red-300 ring-red-400/25',
  success: 'bg-emerald-500/12 text-emerald-300 ring-emerald-400/25',
  warning: 'bg-amber-500/12 text-amber-300 ring-amber-400/25',
  neutral: 'bg-white/[0.06] text-zinc-300 ring-white/10',
};

const SIZES: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
  xl: 'max-w-6xl',
  full: 'max-w-[min(96vw,1600px)] h-[92vh]',
};

export interface ModalProps {
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  tone?: ModalTone;
  size?: ModalSize;
  /** Right side of the header, before the close button (badges, tabs, actions). */
  headerExtra?: React.ReactNode;
  /** Rendered below the header, outside the scrolling body (tabs, toolbars). */
  subheader?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Set false for bodies that manage their own scrolling or padding. */
  padded?: boolean;
  /** Accessible name when the title is not plain text. */
  ariaLabel?: string;
  /** Block closing (e.g. while a request is running). */
  dismissible?: boolean;
  className?: string;
  bodyClassName?: string;
}

export function Modal({
  onClose,
  title,
  description,
  icon: Icon,
  tone = 'accent',
  size = 'lg',
  headerExtra,
  subheader,
  footer,
  children,
  padded = true,
  ariaLabel,
  dismissible = true,
  className,
  bodyClassName,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!dismissible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, dismissible]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px] animate-fade-in"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : titleId}
        className={cn(
          'flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface',
          'shadow-[0_24px_80px_-12px_rgb(0_0_0/0.8)] animate-modal-in',
          SIZES[size],
          className
        )}
      >
        <header className="flex shrink-0 items-start gap-3.5 border-b border-line px-6 py-4">
          {Icon && (
            <div className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1', TONES[tone])}>
              <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-[15px] font-semibold leading-6 text-zinc-50">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-[13px] leading-5 text-zinc-400">{description}</p>}
          </div>
          {headerExtra && <div className="flex shrink-0 items-center gap-2">{headerExtra}</div>}
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </header>

        {subheader && <div className="shrink-0 border-b border-line">{subheader}</div>}

        <div className={cn('min-h-0 flex-1 overflow-y-auto', padded && 'px-6 py-5', bodyClassName)}>{children}</div>

        {footer && (
          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-surface-2/60 px-6 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
