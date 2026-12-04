const CLIENT_ID_KEY = 'sl.client_id';

export const REDIRECT_URI = new URL(import.meta.env.BASE_URL, location.origin).href;

export function getClientId(): string {
  return localStorage.getItem(CLIENT_ID_KEY) ?? (import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? '').trim();
}

export function setClientId(id: string): void {
  localStorage.setItem(CLIENT_ID_KEY, id);
}

export const isClientId = (value: string): boolean => /^[0-9a-f]{32}$/i.test(value);

// Escopos mínimos; o Web Playback SDK exige streaming, user-read-email e user-read-private.
export const SCOPES = [
  'user-read-currently-playing',
  'user-read-playback-state',
  'user-modify-playback-state',
  'streaming',
  'user-read-email',
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
].join(' ');

export const DEVICE_NAME = 'Verso';

export const LYRIC_LEAD_MS = 200;

export const POLL = {
  normal: 3000,
  fast: 1000,
  paused: 4000,
  idle: 8000,
  hidden: 15000,
  fastWindowMs: 6000,
  maxBackoff: 30000,
} as const;
