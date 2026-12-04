import { describe, expect, it } from 'vitest';
import { PlaybackClock, SMOOTH_WINDOW_MS, type ClockSample } from '../src/sync/clock';

const sample = (over: Partial<ClockSample>): ClockSample => ({
  trackKey: 't1',
  progressMs: 0,
  isPlaying: true,
  durationMs: 200_000,
  sentAt: 0,
  receivedAt: 0,
  ...over,
});

describe('PlaybackClock', () => {
  it('extrapolates while playing and compensates half the RTT', () => {
    const c = new PlaybackClock();
    expect(c.update(sample({ progressMs: 10_000, sentAt: 900, receivedAt: 1000 }))).toBe('reset');
    expect(c.position(1000)).toBe(10_050);
    expect(c.position(4000)).toBe(13_050);
  });

  it('freezes while paused', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 5000, isPlaying: false, sentAt: 0, receivedAt: 100 }));
    expect(c.position(10_000)).toBe(5000);
  });

  it('reports pause/play transitions', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 0, receivedAt: 0 }));
    expect(c.update(sample({ progressMs: 3000, isPlaying: false, sentAt: 3000, receivedAt: 3000 }))).toBe('state');
    expect(c.position(9000)).toBe(3000);
  });

  it('detects seeks forward and backward', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 10_000, receivedAt: 0 }));
    expect(c.update(sample({ progressMs: 60_000, sentAt: 3000, receivedAt: 3000 }))).toBe('seek');
    expect(c.position(3000)).toBe(60_000);
    expect(c.update(sample({ progressMs: 1000, sentAt: 6000, receivedAt: 6000 }))).toBe('seek');
    expect(c.position(6000)).toBe(1000);
  });

  it('blends small drift without jumping', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 0, receivedAt: 0 }));
    // previsto 3000, informado 2900 → suaviza
    expect(c.update(sample({ progressMs: 2900, sentAt: 3000, receivedAt: 3000 }))).toBe('smooth');
    expect(c.position(3000)).toBe(3000);
    expect(c.position(3000 + SMOOTH_WINDOW_MS)).toBe(2900 + SMOOTH_WINDOW_MS);
  });

  it('resyncs medium drift directly', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 0, receivedAt: 0 }));
    expect(c.update(sample({ progressMs: 3800, sentAt: 3000, receivedAt: 3000 }))).toBe('resync');
    expect(c.position(3000)).toBe(3800);
  });

  it('ignores slow responses for fine correction', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 0, receivedAt: 0 }));
    expect(c.update(sample({ progressMs: 2000, sentAt: 1000, receivedAt: 3000 }))).toBe('ignored');
  });

  it('does not mistake a very slow response for a seek', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 0, receivedAt: 0 }));
    // RTT de 3 s: a suposição do ponto médio erra até 1,5 s.
    expect(c.update(sample({ progressMs: 1500, sentAt: 3000, receivedAt: 6000 }))).toBe('ignored');
    expect(c.position(6000)).toBe(6000);
  });

  it('resets on track change and clamps to duration', () => {
    const c = new PlaybackClock();
    c.update(sample({ progressMs: 50_000 }));
    expect(c.update(sample({ trackKey: 't2', progressMs: 0, durationMs: 1000, receivedAt: 10 }))).toBe('reset');
    expect(c.position(100_000)).toBe(1000);
  });
});
