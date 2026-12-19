/**
 * Shared request parsing and error mapping for the persistence API routes.
 */

import { NextResponse } from 'next/server';

/** A request problem the caller can fix: answered with 4xx and the message. */
export class RequestError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'RequestError';
    this.status = status;
  }
}

/**
 * Until authentication is wired in, every caller shares this user. Routes still
 * take `user_id` so the storage layout will not change when auth lands.
 */
export const DEFAULT_USER_ID = 'sample_user_123';

const USER_ID_PATTERN = /^[A-Za-z0-9_.@-]{1,128}$/;
const MAX_PAGE_SIZE = 100;

/** Accept only a plain identifier, so a query operator object can never reach Mongo. */
export function parseUserId(value: unknown): string {
  if (value === undefined || value === null || value === '') return DEFAULT_USER_ID;
  if (typeof value !== 'string' || !USER_ID_PATTERN.test(value)) {
    throw new RequestError('user_id must be a short alphanumeric identifier');
  }
  return value;
}

/** A required string identifier (again rejecting objects and arrays). */
export function parseId(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 256) {
    throw new RequestError(`${name} is required`);
  }
  return value;
}

/** An optional value that, when present, must be one of the allowed strings. */
export function parseEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  name: string
): T | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new RequestError(`${name} must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

export function parsePagination(searchParams: URLSearchParams): { limit: number; offset: number } {
  const readInt = (key: string, fallback: number) => {
    const raw = searchParams.get(key);
    if (raw === null || raw === '') return fallback;
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new RequestError(`${key} must be a non-negative integer`);
    }
    return parsed;
  };
  const limit = readInt('limit', 20);
  if (limit < 1) throw new RequestError('limit must be at least 1');
  return { limit: Math.min(limit, MAX_PAGE_SIZE), offset: readInt('offset', 0) };
}

/** Parse a JSON object body, turning malformed input into a 400. */
export async function parseJsonObject(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new RequestError('Request body must be valid JSON');
  }
  if (!isPlainObject(body)) {
    throw new RequestError('Request body must be a JSON object');
  }
  return body;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Require a field to be a JSON object. */
export function requireObject(value: unknown, name: string): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new RequestError(`${name} is required and must be an object`);
  }
  return value;
}

/**
 * Attack parameters arrive from the UI as a `{ name: value }` map; the model
 * stores them as a list. Accept either.
 */
export function toParameterList(
  parameters: unknown
): Array<{ parameter_name: string; parameter_value: unknown; parameter_type?: string }> {
  if (Array.isArray(parameters)) {
    return parameters
      .filter(isPlainObject)
      .filter((entry) => typeof entry.parameter_name === 'string' && entry.parameter_name)
      .map((entry) => ({
        parameter_name: entry.parameter_name as string,
        parameter_value: entry.parameter_value ?? null,
        ...(typeof entry.parameter_type === 'string' ? { parameter_type: entry.parameter_type } : {}),
      }));
  }
  if (!isPlainObject(parameters)) return [];
  return (
    Object.entries(parameters)
      // The model requires a value; unset optional parameters are simply not stored
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([name, value]) => ({ parameter_name: name, parameter_value: value }))
  );
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

/** Map any thrown error to a JSON response with the right status code. */
export function errorResponse(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof RequestError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  }

  switch (errorName(error)) {
    case 'DatabaseNotConfiguredError':
      return NextResponse.json(
        { success: false, error: (error as Error).message, code: 'database_not_configured' },
        { status: 503 }
      );
    case 'DatabaseUnavailableError':
    case 'MongooseServerSelectionError':
    case 'MongoNetworkError':
      return NextResponse.json(
        { success: false, error: 'The database is unavailable. Try again shortly.', code: 'database_unavailable' },
        { status: 503 }
      );
    case 'ValidationError':
    case 'CastError':
      // Mongoose validation messages name the offending field and are safe to return
      return NextResponse.json(
        { success: false, error: `Invalid data: ${(error as Error).message}` },
        { status: 400 }
      );
  }

  console.error(fallbackMessage, error);
  return NextResponse.json({ success: false, error: fallbackMessage }, { status: 500 });
}
