import { describe, expect, it } from 'vitest';
import { findLineIndex } from '../src/sync/line-index';

describe('findLineIndex', () => {
  const times = [1000, 2000, 2000, 5000];
  it('is -1 before the first line', () => expect(findLineIndex(times, 999)).toBe(-1));
  it('matches exactly at a timestamp', () => expect(findLineIndex(times, 1000)).toBe(0));
  it('picks the last of equal timestamps', () => expect(findLineIndex(times, 2500)).toBe(2));
  it('stays on the last line after the end', () => expect(findLineIndex(times, 99_999)).toBe(3));
  it('handles empty input', () => expect(findLineIndex([], 10)).toBe(-1));
});
