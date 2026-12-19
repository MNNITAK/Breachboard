/**
 * In-app notices and dialogs. These replace window.alert / confirm / prompt,
 * which block the page and cannot be styled or tested.
 */

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Info, X, type LucideIcon } from 'lucide-react';
import { Button } from './button';

export type NoticeKind = 'success' | 'error' | 'info';

export interface Notice {
  id: number;
  kind: NoticeKind;
  message: string;
}

const NOTICE_ICONS: Record<NoticeKind, { icon: LucideIcon; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-emerald-400' },
  error: { icon: CircleAlert, className: 'text-red-400' },
  info: { icon: Info, className: 'text-indigo-300' },
};

/** Errors stay until dismissed; everything else fades after a few seconds. */
const AUTO_DISMISS_MS = 5000;

export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setNotices((current) => current.filter((notice) => notice.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, kind: NoticeKind = 'info') => {
      const id = nextId.current++;
      setNotices((current) => [...current, { id, kind, message }]);
      if (kind !== 'error') {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), AUTO_DISMISS_MS)
        );
      }
    },
    [dismiss]
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  return { notices, notify, dismiss };
}

interface NoticeStackProps {
  notices: Notice[];
  onDismiss: (id: number) => void;
}

export const NoticeStack: React.FC<NoticeStackProps> = ({ notices, onDismiss }) => {
  if (notices.length === 0) return null;
  return (
    // Bottom centre: dialogs keep their actions bottom-right and their titles top-left,
    // and a notice must sit on neither. The container ignores the pointer so only
    // the notices themselves can intercept a click.
    <div
      className="pointer-events-none fixed bottom-6 left-1/2 z-[100] flex w-[400px] max-w-[calc(100vw-3rem)] -translate-x-1/2 flex-col gap-2"
      aria-live="polite"
    >
      {notices.map((notice) => {
        const { icon: Icon, className } = NOTICE_ICONS[notice.kind];
        return (
          <div
            key={notice.id}
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line-strong bg-surface-3/95 px-3.5 py-3 text-[13px] text-zinc-100 shadow-[0_16px_40px_-8px_rgb(0_0_0/0.7)] backdrop-blur animate-toast-in"
          >
            <Icon className={`mt-px h-4 w-4 shrink-0 ${className}`} aria-hidden="true" />
            <span className="flex-1 whitespace-pre-line break-words leading-5">{notice.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(notice.id)}
              aria-label="Dismiss notification"
              className="-mr-1 flex h-5 w-5 items-center justify-center rounded text-zinc-500 transition-colors hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="mx-4 w-full max-w-sm overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[0_24px_80px_-12px_rgb(0_0_0/0.8)] animate-modal-in">
        <div className="flex gap-3.5 p-5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${
              destructive ? 'bg-red-500/12 text-red-300 ring-red-400/25' : 'bg-indigo-500/12 text-indigo-300 ring-indigo-400/25'
            }`}
          >
            {destructive ? <CircleAlert className="h-[18px] w-[18px]" /> : <Info className="h-[18px] w-[18px]" />}
          </div>
          <div>
            <h3 id="confirm-dialog-title" className="text-[15px] font-semibold text-zinc-50">
              {title}
            </h3>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-surface-2/60 px-5 py-3">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} size="sm" autoFocus onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};
