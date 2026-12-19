import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  DEFAULT_API_BASE_URL,
  apiUrl,
  errorMessage,
  extractErrorDetail,
  postForBlob,
  postJson,
  resolveApiBaseUrl,
} from '../app/config/api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveApiBaseUrl', () => {
  it('defaults to the local backend on port 8000', () => {
    expect(DEFAULT_API_BASE_URL).toBe('http://localhost:8000/api');
    expect(resolveApiBaseUrl(undefined)).toBe(DEFAULT_API_BASE_URL);
    expect(resolveApiBaseUrl('   ')).toBe(DEFAULT_API_BASE_URL);
  });

  it('uses the configured value, without trailing slashes or whitespace', () => {
    expect(resolveApiBaseUrl(' https://api.example.com/api// ')).toBe('https://api.example.com/api');
  });
});

describe('apiUrl', () => {
  it('joins base and path with exactly one slash', () => {
    expect(apiUrl('analyze', 'http://h/api')).toBe('http://h/api/analyze');
    expect(apiUrl('/healing-report/pdf', 'http://h/api')).toBe('http://h/api/healing-report/pdf');
  });
});

describe('extractErrorDetail', () => {
  it('reads a FastAPI string detail', () => {
    expect(extractErrorDetail({ detail: 'Architecture has no nodes' })).toBe('Architecture has no nodes');
  });

  it('joins FastAPI validation errors', () => {
    expect(
      extractErrorDetail({ detail: [{ msg: 'field required' }, { msg: 'value is not a valid integer' }] })
    ).toBe('field required; value is not a valid integer');
  });

  it('falls back to error/message fields and returns null when there is nothing', () => {
    expect(extractErrorDetail({ error: 'boom' })).toBe('boom');
    expect(extractErrorDetail({})).toBeNull();
    expect(extractErrorDetail('nope')).toBeNull();
  });
});

describe('postJson', () => {
  it('posts JSON to the backend path and returns the parsed body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(postJson<{ ok: number }>('analyze', { architecture: {} })).resolves.toEqual({ ok: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${DEFAULT_API_BASE_URL}/analyze`);
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ architecture: {} });
  });

  it('raises an ApiError carrying the backend detail and status on a non-2xx response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'bad input' }), { status: 422 }))
    );

    const error = await postJson('analyze', {}).catch((e: ApiError) => e) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe('bad input');
    expect(error.status).toBe(422);
  });

  it('reports the status when the error body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>oops</html>', { status: 502, statusText: 'Bad Gateway' }))
    );

    const error = await postJson('analyze', {}).catch((e: ApiError) => e) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toContain('502');
  });

  it('raises a clear ApiError when the backend is unreachable (never a made-up result)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const error = await postJson('validate-attack', {}).catch((e: ApiError) => e) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBeNull();
    expect(error.message).toContain('Cannot reach the analysis backend');
    expect(error.message).toContain(DEFAULT_API_BASE_URL);
  });
});

describe('postForBlob', () => {
  it('returns the binary body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Blob(['%PDF-1.4']), { status: 200, headers: { 'Content-Type': 'application/pdf' } })
      )
    );
    const blob = await postForBlob('healing-report/pdf', {});
    expect(await blob.text()).toBe('%PDF-1.4');
  });

  it('raises on a 404, e.g. a backend without the report endpoint', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404 }))
    );
    await expect(postForBlob('healing-report/pdf', {})).rejects.toMatchObject({ status: 404 });
  });
});

describe('errorMessage', () => {
  it('uses the error message, or a generic one for non-errors', () => {
    expect(errorMessage(new Error('x'))).toBe('x');
    expect(errorMessage('string')).toBe('Unexpected error');
  });
});
