export class WakeLock {
  enabled = true;
  private want = false;
  private sentinel: WakeLockSentinel | null = null;
  private pending = false;

  constructor() {
    document.addEventListener('visibilitychange', () => void this.sync());
  }

  set(want: boolean): void {
    if (want === this.want) return;
    this.want = want;
    void this.sync();
  }

  async sync(): Promise<void> {
    if (this.pending || !('wakeLock' in navigator)) return;
    const should = this.enabled && this.want && document.visibilityState === 'visible';
    this.pending = true;
    try {
      if (should && !this.sentinel) {
        const s = await navigator.wakeLock.request('screen');
        s.addEventListener('release', () => {
          if (this.sentinel === s) this.sentinel = null;
        });
        this.sentinel = s;
      } else if (!should && this.sentinel) {
        const s = this.sentinel;
        this.sentinel = null;
        await s.release();
      }
    } catch {} finally {
      this.pending = false;
    }
    const stillShould = this.enabled && this.want && document.visibilityState === 'visible';
    if (stillShould !== Boolean(this.sentinel)) void this.sync();
  }
}
