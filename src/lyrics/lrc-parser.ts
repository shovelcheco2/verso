import type { LyricLine } from './types';

const LEADING_TIME = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
const OFFSET_TAG = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const WORD_TIME = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;

function toMs(min: string, sec: string, frac: string | undefined): number {
  let ms = 0;
  if (frac) {
    if (frac.length === 1) ms = Number(frac) * 100;
    else if (frac.length === 2) ms = Number(frac) * 10;
    else ms = Number(frac);
  }
  return Number(min) * 60_000 + Number(sec) * 1000 + ms;
}

export function parseLrc(input: string): LyricLine[] {
  let offset = 0;
  const lines: LyricLine[] = [];

  for (const raw of input.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const off = OFFSET_TAG.exec(line);
    if (off) {
      offset = Number(off[1]);
      continue;
    }

    const times: number[] = [];
    let rest = line;
    let m: RegExpExecArray | null;
    while ((m = LEADING_TIME.exec(rest))) {
      times.push(toMs(m[1], m[2], m[3]));
      rest = rest.slice(m[0].length);
    }
    if (times.length === 0) continue;

    const text = rest.replace(WORD_TIME, '').replace(/\s+/g, ' ').trim();
    for (const timeMs of times) lines.push({ timeMs, text });
  }

  // [offset] positivo adianta a letra.
  if (offset !== 0) {
    for (const l of lines) l.timeMs = Math.max(0, l.timeMs - offset);
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}
