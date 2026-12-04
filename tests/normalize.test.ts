import { describe, expect, it } from 'vitest';
import { cleanTitle, compareKey, overlap, similarity } from '../src/lyrics/normalize';
import { pickBest } from '../src/lyrics/match';
import type { LrclibRecord } from '../src/lyrics/lrclib';

describe('cleanTitle', () => {
  it.each([
    ['Here Comes The Sun - Remastered 2009', 'Here Comes The Sun'],
    ['Bohemian Rhapsody - Remastered 2011', 'Bohemian Rhapsody'],
    ['Stay (with Justin Bieber)', 'Stay'],
    ['Peaches (feat. Daniel Caesar & Giveon)', 'Peaches'],
    ['Sweet Child O\' Mine - Live', 'Sweet Child O\' Mine'],
    ['Evidências - Ao Vivo', 'Evidências'],
    ['Song [Remastered 2015]', 'Song'],
    ['Let It Go - From "Frozen"', 'Let It Go'],
    ['Smells Like Teen Spirit', 'Smells Like Teen Spirit'],
    ['Anti-Hero', 'Anti-Hero'],
  ])('%s → %s', (input, expected) => expect(cleanTitle(input)).toBe(expected));
});

describe('comparison helpers', () => {
  it('normalizes accents, case and punctuation', () => {
    expect(compareKey('Evidências!')).toBe('evidencias');
    expect(compareKey('Simon & Garfunkel')).toBe('simon and garfunkel');
  });
  it('scores similarity', () => {
    expect(similarity('a b c', 'a b c')).toBe(1);
    expect(similarity('a b', 'c d')).toBe(0);
    expect(overlap('drake', 'drake feat rihanna')).toBe(1);
  });
});

describe('pickBest', () => {
  const rec = (over: Partial<LrclibRecord>): LrclibRecord => ({
    id: 1,
    trackName: 'Song',
    artistName: 'Artist',
    albumName: null,
    duration: 200,
    instrumental: false,
    plainLyrics: 'x',
    syncedLyrics: null,
    ...over,
  });
  const q = { title: 'Song - Remastered', artists: ['Artist'], durationSec: 200 };

  it('prefers synced lyrics', () => {
    const best = pickBest([rec({ id: 1 }), rec({ id: 2, syncedLyrics: '[00:01.00]x' })], q);
    expect(best?.id).toBe(2);
  });
  it('rejects wrong duration, title or artist', () => {
    expect(pickBest([rec({ duration: 260 })], q)).toBeNull();
    expect(pickBest([rec({ trackName: 'Other Thing' })], q)).toBeNull();
    expect(pickBest([rec({ artistName: 'Someone Else' })], q)).toBeNull();
  });
  it('skips records without lyrics', () => {
    expect(pickBest([rec({ plainLyrics: null })], q)).toBeNull();
  });
});
