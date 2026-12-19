/**
 * Single source of truth for the analysis backend location.
 *
 * Set NEXT_PUBLIC_API_URL to override (see .env.example). The value is the
 * base that every backend path hangs off, e.g. `${API_BASE_URL}/analyze`.
 */

export const DEFAULT_API_BASE_URL = 'http://localhost:8000/api';

/** Normalise a configured base URL: trim whitespace and trailing slashes. */
export function resolveApiBaseUrl(raw: string | undefined | null): string {
  const value = (raw ?? '').trim();
  if (!value) return DEFAULT_API_BASE_URL;
  return value.replace(/\/+$/, '');
}

export const API_BASE_URL = resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);

/** Build a full backend URL from a path such as `/analyze` or `analyze`. */
export function apiUrl(path: string, base: string = API_BASE_URL): string {
  return `${base}/${path.replace(/^\/+/, '')}`;
}

/** Error raised when the backend is unreachable or answers with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Pull a human-readable message out of a FastAPI-style error body. */
export function extractErrorDetail(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const detail = record.detail ?? record.error ?? record.message;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) =>
        item && typeof item === 'object' && typeof (item as Record<string, unknown>).msg === 'string'
          ? ((item as Record<string, unknown>).msg as string)
          : null
      )
      .filter((part): part is string => part !== null);
    return parts.length > 0 ? parts.join('; ') : null;
  }
  return null;
}

async function request(path: string, body: unknown): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      `Cannot reach the analysis backend at ${API_BASE_URL}. Start the backend or set NEXT_PUBLIC_API_URL.`
    );
  }

  if (!response.ok) {
    let detail: string | null = null;
    try {
      detail = extractErrorDetail(await response.json());
    } catch {
      // Non-JSON error body: fall back to the status line.
    }
    throw new ApiError(
      detail ?? `Backend returned ${response.status} ${response.statusText}`.trim(),
      response.status
    );
  }
  return response;
}

/** POST JSON to the backend and parse a JSON response. Throws ApiError on failure. */
export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await request(path, body);
  return (await response.json()) as T;
}

/** POST JSON to the backend and return a binary response (e.g. a PDF). */
export async function postForBlob(path: string, body: unknown): Promise<Blob> {
  const response = await request(path, body);
  return response.blob();
}

/** Turn any thrown value into a message suitable for showing to the user. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Unexpected error';
}
