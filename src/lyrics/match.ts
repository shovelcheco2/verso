import type { LrclibRecord } from './lrclib';
import { cleanTitle, compareKey, overlap, similarity } from './normalize';

export const MAX_DURATION_DIFF_SEC = 3;
const MIN_TITLE_SIMILARITY = 0.6;
const MIN_ARTIST_OVERLAP = 0.5;

export interface MatchQuery {
  title: string;
  artists: string[];
  durationSec: number;
}

export function pickBest(candidates: readonly LrclibRecord[], q: MatchQuery): LrclibRecord | null {
  const title = compareKey(cleanTitle(q.title));
  const artist = compareKey(q.artists.join(' '));
  let best: LrclibRecord | null = null;
  let bestScore = -Infinity;

  for (const c of candidates) {
    const durationDiff = q.durationSec > 0 ? Math.abs(c.duration - q.durationSec) : 0;
    if (durationDiff > MAX_DURATION_DIFF_SEC) continue;

    const titleScore = similarity(title, compareKey(cleanTitle(c.trackName)));
    const artistScore = overlap(artist, compareKey(c.artistName));
    if (titleScore < MIN_TITLE_SIMILARITY || artistScore < MIN_ARTIST_OVERLAP) continue;

    const hasLyrics = Boolean(c.syncedLyrics || c.plainLyrics || c.instrumental);
    if (!hasLyrics) continue;

    const score =
      titleScore * 2 + artistScore + (c.syncedLyrics ? 3 : 0) - durationDiff * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
