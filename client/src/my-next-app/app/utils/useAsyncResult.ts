'use client';

import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../config/api';

export type AsyncResult<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: string };

/**
 * Run an async load when the component mounts (and again on `retry`), exposing
 * loading / success / error as one state. A result that arrives after the
 * component unmounted, or after a newer request started, is ignored.
 *
 * `load` must be stable (wrap it in useCallback); a new identity starts a new request.
 */
export function useAsyncResult<T>(load: () => Promise<T>) {
  const [state, setState] = useState<AsyncResult<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => {
        if (!cancelled) setState({ status: 'success', data });
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: errorMessage(error) });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [load, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }, []);

  return { state, retry };
}
