import { getAccessToken } from '../auth/tokens';
import { POLL } from '../config';
import { RateLimitError, spotifyGet } from './api';
import { parsePlayback } from './parse';
import type { Snapshot } from './types';

export interface PollerHooks {
  onSnapshot(snapshot: Snapshot): void;
  onError(error: unknown): void;
  nextDelay(): number;
}

const ENDPOINT = '/me/player?additional_types=episode';

export class Poller {
  private timer = 0;
  private stopped = true;
  private inFlight = false;
  private pokeQueued = false;
  private failures = 0;
  private notBefore = 0;

  constructor(private readonly hooks: PollerHooks) {}

  start(): void {
    this.stopped = false;
    void this.tick();
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  pokeNow(): void {
    if (this.stopped || performance.now() < this.notBefore) return;
    if (this.inFlight) {
      this.pokeQueued = true;
      return;
    }
    clearTimeout(this.timer);
    void this.tick();
  }

  private async tick(): Promise<void> {
    if (this.inFlight || this.stopped) return;
    this.inFlight = true;
    this.pokeQueued = false;
    let delay: number;
    try {
      // Obtém o token antes para que um refresh não entre na medição do RTT.
      await getAccessToken();
      const sentAt = performance.now();
      const res = await spotifyGet(ENDPOINT);
      let body: unknown = null;
      if (res.status === 200) {
        const text = await res.text();
        body = text ? JSON.parse(text) : null;
      } else if (res.status !== 204) {
        throw new Error(`Spotify respondeu ${res.status}`);
      }
      const receivedAt = performance.now();
      this.failures = 0;
      if (this.stopped) return;
      this.hooks.onSnapshot({ np: parsePlayback(body), sentAt, receivedAt });
      delay = this.pokeQueued ? 0 : this.hooks.nextDelay();
    } catch (error) {
      if (error instanceof RateLimitError) {
        delay = error.retryAfterMs;
        this.notBefore = performance.now() + delay;
      } else {
        this.failures += 1;
        delay = Math.min(POLL.maxBackoff, 2000 * 2 ** (this.failures - 1));
      }
      this.hooks.onError(error);
    } finally {
      this.inFlight = false;
    }
    if (!this.stopped) {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => void this.tick(), delay);
    }
  }
}
