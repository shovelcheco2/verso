import { describe, expect, it } from 'vitest';
import { parseLrc } from '../src/lyrics/lrc-parser';

describe('parseLrc', () => {
  it('parses centiseconds, milliseconds and no fraction', () => {
    expect(parseLrc('[00:01.50]a\n[00:02.250]b\n[01:03]c')).toEqual([
      { timeMs: 1500, text: 'a' },
      { timeMs: 2250, text: 'b' },
      { timeMs: 63000, text: 'c' },
    ]);
  });

  it('expands multiple timestamps and sorts', () => {
    expect(parseLrc('[00:30.00][00:10.00]chorus\n[00:20.00]verse')).toEqual([
      { timeMs: 10000, text: 'chorus' },
      { timeMs: 20000, text: 'verse' },
      { timeMs: 30000, text: 'chorus' },
    ]);
  });

  it('ignores metadata tags and applies [offset]', () => {
    const lrc = '[ar:Artist]\n[ti:Title]\n[offset:+500]\n[00:02.00]hi';
    expect(parseLrc(lrc)).toEqual([{ timeMs: 1500, text: 'hi' }]);
  });

  it('keeps empty lines as instrumental gaps', () => {
    expect(parseLrc('[00:01.00]a\n[00:05.00]\n[00:09.00]b')[1]).toEqual({ timeMs: 5000, text: '' });
  });

  it('handles BOM, CRLF and extra whitespace', () => {
    expect(parseLrc('﻿[00:01.00]  hello   world  \r\n')).toEqual([{ timeMs: 1000, text: 'hello world' }]);
  });

  it('strips enhanced word timestamps', () => {
    expect(parseLrc('[00:01.00]<00:01.00>one <00:01.50>two')).toEqual([{ timeMs: 1000, text: 'one two' }]);
  });

  it('keeps HTML-looking text as literal text', () => {
    expect(parseLrc('[00:01.00]<script>alert(1)</script>')[0].text).toBe('<script>alert(1)</script>');
  });

  it('skips junk lines', () => {
    expect(parseLrc('no tags here\n[00:01.00]ok')).toEqual([{ timeMs: 1000, text: 'ok' }]);
  });
});
