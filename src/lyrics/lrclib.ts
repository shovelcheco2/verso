const BASE = 'https://lrclib.net/api';
const TIMEOUT_MS = 12_000;

export interface LrclibRecord {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string | null;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

function withTimeout(signal: AbortSignal): AbortSignal {
  return AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
}

function isRecord(v: unknown): v is LrclibRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return typeof r.trackName === 'string' && typeof r.artistName === 'string' && typeof r.duration === 'number';
}

async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal: withTimeout(signal), credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LRCLIB respondeu ${res.status}`);
  return res.json();
}

export async function lrclibGet(
  q: { track: string; artist: string; album: string; durationSec: number },
  signal: AbortSignal,
): Promise<LrclibRecord | null> {
  const params = new URLSearchParams({ track_name: q.track, artist_name: q.artist });
  if (q.album) params.set('album_name', q.album);
  if (q.durationSec > 0) params.set('duration', String(Math.round(q.durationSec)));
  const data = await getJson(`${BASE}/get?${params}`, signal);
  return isRecord(data) ? data : null;
}

export async function lrclibSearch(
  q: { track: string; artist: string } | { q: string },
  signal: AbortSignal,
): Promise<LrclibRecord[]> {
  const params =
    'q' in q ? new URLSearchParams({ q: q.q }) : new URLSearchParams({ track_name: q.track, artist_name: q.artist });
  const data = await getJson(`${BASE}/search?${params}`, signal);
  return Array.isArray(data) ? data.filter(isRecord) : [];
}
