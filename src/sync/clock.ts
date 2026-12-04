export interface ClockSample {
  trackKey: string;
  progressMs: number;
  isPlaying: boolean;
  durationMs: number;
  sentAt: number;
  receivedAt: number;
}

export type ClockEvent = 'reset' | 'seek' | 'resync' | 'smooth' | 'state' | 'ignored';

export const SMOOTH_WINDOW_MS = 1000;
export const SMALL_DRIFT_MS = 300;
export const SEEK_THRESHOLD_MS = 1500;
export const MAX_RTT_MS = 1000;

export class PlaybackClock {
  private key: string | null = null;
  private anchorPos = 0;
  private anchorAt = 0;
  private playing = false;
  private duration = 0;
  private smoothOffset = 0;
  private smoothAt = 0;

  get hasTrack(): boolean {
    return this.key !== null;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  clear(): void {
    this.key = null;
    this.anchorPos = 0;
    this.anchorAt = 0;
    this.playing = false;
    this.duration = 0;
    this.smoothOffset = 0;
  }

  position(now: number): number {
    let pos = this.playing ? this.anchorPos + (now - this.anchorAt) : this.anchorPos;
    if (this.smoothOffset !== 0) {
      const k = 1 - (now - this.smoothAt) / SMOOTH_WINDOW_MS;
      if (k > 0) pos += this.smoothOffset * k;
      else this.smoothOffset = 0;
    }
    if (this.duration > 0) pos = Math.min(pos, this.duration);
    return Math.max(0, pos);
  }

  update(s: ClockSample): ClockEvent {
    const rtt = Math.max(0, s.receivedAt - s.sentAt);
    // O Spotify mede a posição em algum ponto da ida e volta; assume-se o meio.
    const reported = s.progressMs + (s.isPlaying ? rtt / 2 : 0);
    this.duration = s.durationMs;

    if (s.trackKey !== this.key) {
      this.key = s.trackKey;
      this.anchor(reported, s.receivedAt, s.isPlaying);
      return 'reset';
    }

    const predicted = this.position(s.receivedAt);
    const drift = reported - predicted;

    if (s.isPlaying !== this.playing) {
      this.anchor(reported, s.receivedAt, s.isPlaying);
      return 'state';
    }
    // Resposta lenta pode errar até rtt/2 e parecer seek; é descartada, o próximo poll vem em segundos.
    if (rtt > MAX_RTT_MS) return 'ignored';
    if (Math.abs(drift) > SEEK_THRESHOLD_MS) {
      this.anchor(reported, s.receivedAt, s.isPlaying);
      return 'seek';
    }
    if (!s.isPlaying) {
      this.anchor(reported, s.receivedAt, false);
      return 'ignored';
    }
    if (Math.abs(drift) >= SMALL_DRIFT_MS) {
      this.anchor(reported, s.receivedAt, true);
      return 'resync';
    }

    this.anchorPos = reported;
    this.anchorAt = s.receivedAt;
    this.smoothOffset = predicted - reported;
    this.smoothAt = s.receivedAt;
    return 'smooth';
  }

  override(pos: number, playing: boolean, now: number): void {
    if (this.key === null) return;
    this.anchor(Math.max(0, pos), now, playing);
  }

  private anchor(pos: number, at: number, playing: boolean): void {
    this.anchorPos = pos;
    this.anchorAt = at;
    this.playing = playing;
    this.smoothOffset = 0;
  }
}
