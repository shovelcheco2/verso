import type { NowPlaying } from '../spotify/types';
import { readCache, writeCache } from './cache';
import { parseLrc } from './lrc-parser';
import { lrclibGet, lrclibSearch, type LrclibRecord } from './lrclib';
import { pickBest } from './match';
import { cleanTitle } from './normalize';
import type { LyricsResult } from './types';

function toResult(r: LrclibRecord): LyricsResult {
  if (r.syncedLyrics) {
    const lines = parseLrc(r.syncedLyrics);
    if (lines.some((l) => l.text)) return { kind: 'synced', lines };
  }
  if (r.instrumental) return { kind: 'instrumental' };
  if (r.plainLyrics?.trim()) return { kind: 'plain', text: r.plainLyrics.trim() };
  return { kind: 'none' };
}

export async function resolveLyrics(np: NowPlaying, signal: AbortSignal): Promise<LyricsResult> {
  const cacheId = np.id;
  if (cacheId) {
    const hit = readCache(cacheId);
    if (hit) return hit;
  }
  const result = await lookup(np, signal);
  if (cacheId) writeCache(cacheId, result);
  return result;
}

async function lookup(np: NowPlaying, signal: AbortSignal): Promise<LyricsResult> {
  const artist = np.artists[0] ?? '';
  const durationSec = np.durationMs / 1000;
  const title = cleanTitle(np.title);
  let plainFallback: LyricsResult | null = null;
  let failed = false;

  const consider = (r: LrclibRecord | null): LyricsResult | null => {
    if (!r) return null;
    const res = toResult(r);
    if (res.kind === 'synced' || res.kind === 'instrumental') return res;
    if (res.kind === 'plain' && !plainFallback) plainFallback = res;
    return null;
  };

  const attempts: Array<() => Promise<LrclibRecord | null>> = [
    () => lrclibGet({ track: np.title, artist, album: np.album, durationSec }, signal),
    () =>
      lrclibSearch({ track: title, artist }, signal).then((list) =>
        pickBest(list, { title: np.title, artists: np.artists, durationSec }),
      ),
    () =>
      lrclibSearch({ q: `${title} ${artist}` }, signal).then((list) =>
        pickBest(list, { title: np.title, artists: np.artists, durationSec }),
      ),
  ];

  for (const attempt of attempts) {
    try {
      const hit = consider(await attempt());
      if (hit) return hit;
    } catch (error) {
      if (signal.aborted) throw error;
      failed = true;
    }
  }

  if (plainFallback) return plainFallback;
  if (failed) throw new Error('LRCLIB indisponível');
  return { kind: 'none' };
}
