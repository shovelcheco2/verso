import type { RepeatMode } from '../spotify/types';
import { icon, iconButton, setIcon } from './icons';

export interface ControlHandlers {
  togglePlay(): void;
  next(): void;
  previous(): void;
  seek(ms: number): void;
  setVolume(percent: number): void;
  toggleShuffle(): void;
  cycleRepeat(): void;
  openQueue(): void;
  openDevices(): void;
}

export interface ControlsState {
  hasTrack: boolean;
  playing: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  deviceName: string | null;
  isLocalDevice: boolean;
  volume: number | null;
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function range(className: string, label: string): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'range';
  input.className = className;
  input.min = '0';
  input.max = '1000';
  input.step = '1';
  input.value = '0';
  input.setAttribute('aria-label', label);
  return input;
}

function setFill(input: HTMLInputElement): void {
  const max = Number(input.max) || 1;
  input.style.setProperty('--fill', `${(Number(input.value) / max) * 100}%`);
}

export class Controls {
  readonly el = document.createElement('footer');
  private readonly seekInput = range('seek', 'Posição da música');
  private readonly cur = document.createElement('span');
  private readonly total = document.createElement('span');
  private readonly playBtn: HTMLButtonElement;
  private readonly shuffleBtn: HTMLButtonElement;
  private readonly repeatBtn: HTMLButtonElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly deviceBtn = document.createElement('button');
  private readonly deviceName = document.createElement('span');
  private readonly muteBtn: HTMLButtonElement;
  private readonly volumeInput = range('volume', 'Volume');

  private seeking = false;
  private durationMs = 0;
  private volumeTouchedAt = 0;
  private volumeTimer = 0;
  private lastVolume = 60;
  private playing = false;

  constructor(private readonly h: ControlHandlers) {
    this.el.className = 'controls';

    const seekRow = document.createElement('div');
    seekRow.className = 'seek-row';
    this.cur.className = 'time';
    this.total.className = 'time';
    this.cur.textContent = '0:00';
    this.total.textContent = '0:00';
    seekRow.append(this.cur, this.seekInput, this.total);

    this.seekInput.addEventListener('input', () => {
      this.seeking = true;
      setFill(this.seekInput);
      this.cur.textContent = formatTime(Number(this.seekInput.value));
    });
    this.seekInput.addEventListener('change', () => {
      this.seeking = false;
      h.seek(Number(this.seekInput.value));
    });

    this.shuffleBtn = iconButton('shuffle', 'Aleatório', () => h.toggleShuffle(), 'icon-btn toggle');
    this.prevBtn = iconButton('previous', 'Anterior', () => h.previous());
    this.playBtn = iconButton('play', 'Tocar', () => h.togglePlay(), 'icon-btn play');
    this.nextBtn = iconButton('next', 'Próxima', () => h.next());
    this.repeatBtn = iconButton('repeat', 'Repetir', () => h.cycleRepeat(), 'icon-btn toggle');

    const center = document.createElement('div');
    center.className = 'buttons';
    center.append(this.shuffleBtn, this.prevBtn, this.playBtn, this.nextBtn, this.repeatBtn);

    this.deviceBtn.type = 'button';
    this.deviceBtn.className = 'device-btn';
    this.deviceBtn.title = 'Dispositivos';
    this.deviceBtn.append(icon('devices'), this.deviceName);
    this.deviceBtn.addEventListener('click', () => h.openDevices());
    const left = document.createElement('div');
    left.className = 'side left';
    left.append(this.deviceBtn);

    this.muteBtn = iconButton('volume', 'Silenciar', () => {
      const v = Number(this.volumeInput.value);
      const target = v > 0 ? 0 : this.lastVolume || 60;
      if (v > 0) this.lastVolume = v;
      this.volumeInput.value = String(target);
      this.onVolumeInput(true);
    });
    this.volumeInput.max = '100';
    this.volumeInput.value = '60';
    setFill(this.volumeInput);
    this.volumeInput.addEventListener('input', () => this.onVolumeInput(false));

    const volumeWrap = document.createElement('div');
    volumeWrap.className = 'volume-wrap';
    const volumePop = document.createElement('div');
    volumePop.className = 'volume-pop';
    volumePop.append(this.volumeInput);
    volumeWrap.append(this.muteBtn, volumePop);
    volumeWrap.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const v = Math.min(100, Math.max(0, Number(this.volumeInput.value) + (e.deltaY < 0 ? 5 : -5)));
        if (v === Number(this.volumeInput.value)) return;
        this.volumeInput.value = String(v);
        this.onVolumeInput(false);
      },
      { passive: false },
    );

    const library = iconButton('queue', 'Fila (Q)', () => h.openQueue(), 'icon-btn library-btn');
    const right = document.createElement('div');
    right.className = 'side right';
    right.append(volumeWrap, library);

    const row = document.createElement('div');
    row.className = 'button-row';
    row.append(left, center, right);

    this.el.append(seekRow, row);
  }

  private onVolumeInput(immediate: boolean): void {
    this.volumeTouchedAt = performance.now();
    setFill(this.volumeInput);
    const v = Number(this.volumeInput.value);
    setIcon(this.muteBtn, v === 0 ? 'mute' : 'volume', v === 0 ? 'Tirar do mudo' : 'Silenciar');
    clearTimeout(this.volumeTimer);
    // Debounce: arrastar o slider dispararia dezenas de chamadas à API.
    this.volumeTimer = window.setTimeout(() => this.h.setVolume(v), immediate ? 0 : 200);
  }

  update(s: ControlsState): void {
    this.el.classList.toggle('no-track', !s.hasTrack);
    if (s.playing !== this.playing) {
      this.playing = s.playing;
      setIcon(this.playBtn, s.playing ? 'pause' : 'play', s.playing ? 'Pausar' : 'Tocar');
    }
    this.shuffleBtn.classList.toggle('on', s.shuffle);
    this.shuffleBtn.setAttribute('aria-pressed', String(s.shuffle));
    this.repeatBtn.classList.toggle('on', s.repeat !== 'off');
    this.repeatBtn.setAttribute('aria-pressed', String(s.repeat !== 'off'));
    setIcon(
      this.repeatBtn,
      s.repeat === 'track' ? 'repeatOne' : 'repeat',
      s.repeat === 'off' ? 'Repetir' : s.repeat === 'context' ? 'Repetindo tudo' : 'Repetindo a música',
    );
    this.deviceName.textContent = s.deviceName ? (s.isLocalDevice ? 'Este computador' : s.deviceName) : 'Dispositivos';
    this.deviceBtn.classList.toggle('remote', Boolean(s.deviceName) && !s.isLocalDevice);
    if (s.volume !== null && performance.now() - this.volumeTouchedAt > 2000) {
      this.volumeInput.value = String(s.volume);
      setFill(this.volumeInput);
      setIcon(this.muteBtn, s.volume === 0 ? 'mute' : 'volume');
    }
  }

  setPosition(ms: number, durationMs: number): void {
    if (durationMs !== this.durationMs) {
      this.durationMs = durationMs;
      this.seekInput.max = String(Math.max(1, Math.round(durationMs)));
      this.total.textContent = formatTime(durationMs);
    }
    if (this.seeking) return;
    this.seekInput.value = String(Math.round(ms));
    setFill(this.seekInput);
    const text = formatTime(ms);
    if (this.cur.textContent !== text) this.cur.textContent = text;
  }
}
