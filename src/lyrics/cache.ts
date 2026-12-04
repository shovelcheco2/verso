import type { LyricsResult } from './types';

const PREFIX = 'sl.ly.';
const INDEX_KEY = 'sl.ly.index';
const MAX_ENTRIES = 500;
const DAY = 86_400_000;

const TTL: Partial<Record<LyricsResult['kind'], number>> = {
  none: 7 * DAY,
  plain: 30 * DAY,
};

interface Entry {
  v: 1;
  t: number;
  r: LyricsResult;
}

function readIndex(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndex(index: string[]): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
  }
}

function touch(id: string): void {
  const index = readIndex().filter((x) => x !== id);
  index.push(id);
  writeIndex(index);
}

function evictTo(keep: number): void {
  const index = readIndex();
  while (index.length > keep) localStorage.removeItem(PREFIX + index.shift()!);
  writeIndex(index);
}

export function readCache(id: string): LyricsResult | null {
  const raw = localStorage.getItem(PREFIX + id);
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw) as Entry;
    if (entry.v !== 1 || !entry.r || typeof entry.r.kind !== 'string') throw new Error('bad entry');
    const ttl = TTL[entry.r.kind];
    if (ttl !== undefined && Date.now() - entry.t > ttl) {
      localStorage.removeItem(PREFIX + id);
      return null;
    }
    touch(id);
    return entry.r;
  } catch {
    localStorage.removeItem(PREFIX + id);
    return null;
  }
}

export function writeCache(id: string, result: LyricsResult): void {
  const value = JSON.stringify({ v: 1, t: Date.now(), r: result } satisfies Entry);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      localStorage.setItem(PREFIX + id, value);
      touch(id);
      evictTo(MAX_ENTRIES);
      return;
    } catch {
      evictTo(Math.floor(readIndex().length / 2));
    }
  }
}
