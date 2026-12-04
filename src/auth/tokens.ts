import { getClientId, REDIRECT_URI, SCOPES } from '../config';
import { challengeFromVerifier, randomString } from './pkce';

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

const REFRESH_KEY = 'sl.refresh_token';
const VERIFIER_KEY = 'sl.pkce_verifier';
const STATE_KEY = 'sl.oauth_state';

const EXPIRY_MARGIN_MS = 60_000;

export class AuthError extends Error {
  override name = 'AuthError';
}

let accessToken: string | null = null;
let expiresAt = 0;
let refreshing: Promise<string> | null = null;
// Incrementado no logout para descartar respostas de token que cheguem depois.
let generation = 0;

const SCOPE_KEY = 'sl.scope';

export function hasSession(): boolean {
  if (localStorage.getItem(REFRESH_KEY) === null) return false;
  const granted = new Set((localStorage.getItem(SCOPE_KEY) ?? '').split(' '));
  return SCOPES.split(' ').every((s) => granted.has(s));
}

export async function beginLogin(): Promise<void> {
  const verifier = randomString(64);
  const state = randomString(32);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: getClientId(),
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    state,
    code_challenge_method: 'S256',
    code_challenge: await challengeFromVerifier(verifier),
  });
  location.assign(`${AUTHORIZE_URL}?${params}`);
}

export async function handleCallback(params: URLSearchParams): Promise<void> {
  const expectedState = sessionStorage.getItem(STATE_KEY);
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  history.replaceState(null, '', import.meta.env.BASE_URL);

  const error = params.get('error');
  if (error) {
    throw new AuthError(error === 'access_denied' ? 'Acesso negado no Spotify.' : `Spotify recusou o login (${error}).`);
  }

  const code = params.get('code');
  const state = params.get('state');
  if (!code || !state || !expectedState || !verifier || state !== expectedState) {
    throw new AuthError('Resposta de login inválida. Tente conectar de novo.');
  }

  await requestToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    client_id: getClientId(),
    code_verifier: verifier,
  });
}

export async function getAccessToken(): Promise<string> {
  if (accessToken && Date.now() < expiresAt - EXPIRY_MARGIN_MS) return accessToken;
  return refresh();
}

export function invalidateAccessToken(): void {
  accessToken = null;
  expiresAt = 0;
}

export function logout(): void {
  generation += 1;
  refreshing = null;
  invalidateAccessToken();
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(SCOPE_KEY);
}

function refresh(): Promise<string> {
  // Um refresh por vez: o Spotify pode trocar o refresh token e dois em paralelo se invalidam.
  if (refreshing) return refreshing;
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return Promise.reject(new AuthError('Sem sessão.'));

  refreshing = requestToken({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: getClientId(),
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

async function requestToken(body: Record<string, string>): Promise<string> {
  const startedIn = generation;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });

  if (res.status === 400 || res.status === 401) {
    logout();
    throw new AuthError('Sessão do Spotify expirou. Conecte de novo.');
  }
  if (!res.ok) throw new Error(`Falha ao obter token do Spotify (${res.status}).`);

  const data = (await res.json()) as TokenResponse;
  if (startedIn !== generation) throw new AuthError('Desconectado.');
  if (typeof data.access_token !== 'string' || typeof data.expires_in !== 'number') {
    throw new Error('Resposta de token inesperada do Spotify.');
  }
  accessToken = data.access_token;
  expiresAt = Date.now() + data.expires_in * 1000;
  if (data.refresh_token) localStorage.setItem(REFRESH_KEY, data.refresh_token);
  if (typeof data.scope === 'string') localStorage.setItem(SCOPE_KEY, data.scope);
  return accessToken;
}
