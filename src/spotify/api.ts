import { AuthError, getAccessToken, invalidateAccessToken, logout } from '../auth/tokens';

export const API_BASE = 'https://api.spotify.com/v1';
const DEFAULT_RETRY_MS = 10_000;

export class RateLimitError extends Error {
  override name = 'RateLimitError';
  constructor(readonly retryAfterMs: number) {
    super('Spotify rate limit');
  }
}

export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'PUT' | 'POST' | 'DELETE';

export async function spotifyFetch(method: Method, path: string, body?: unknown): Promise<Response> {
  let res = await request(method, path, body, await getAccessToken());

  if (res.status === 401) {
    invalidateAccessToken();
    res = await request(method, path, body, await getAccessToken());
    if (res.status === 401) {
      logout();
      throw new AuthError('Sessão do Spotify expirou. Conecte de novo.');
    }
  }

  if (res.status === 429) {
    const seconds = Number(res.headers.get('Retry-After'));
    throw new RateLimitError(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_RETRY_MS);
  }
  return res;
}

export function spotifyGet(path: string): Promise<Response> {
  return spotifyFetch('GET', path);
}

export async function getJson<T>(path: string): Promise<T> {
  const res = await spotifyGet(path);
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

export async function send(method: Method, path: string, body?: unknown): Promise<void> {
  const res = await spotifyFetch(method, path, body);
  if (!res.ok) throw await toApiError(res);
}

export function pathFromNext(next: string): string {
  if (!next.startsWith(`${API_BASE}/`)) throw new Error('URL de paginação inesperada');
  return next.slice(API_BASE.length);
}

async function toApiError(res: Response): Promise<ApiError> {
  let reason = '';
  let message = '';
  try {
    const body = (await res.json()) as { error?: { reason?: unknown; message?: unknown } };
    if (typeof body.error?.reason === 'string') reason = body.error.reason;
    if (typeof body.error?.message === 'string') message = body.error.message;
  } catch {
  }
  return new ApiError(res.status, reason, message || `Spotify respondeu ${res.status}`);
}

function request(method: Method, path: string, body: unknown, token: string): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
}
