import './style.css';
import { AuthError, beginLogin, handleCallback, hasSession, logout } from './auth/tokens';
import { DEVICE_NAME, getClientId, LYRIC_LEAD_MS, POLL, setClientId } from './config';
import { resolveLyrics } from './lyrics/resolver';
import { ApiError, RateLimitError } from './spotify/api';
import { contextContains, likedCollectionUri } from './spotify/library';
import { playerApi, type PlayBody } from './spotify/player-api';
import { Poller } from './spotify/poller';
import { LocalDevice } from './spotify/sdk';
import type { MediaItem, NowPlaying, RepeatMode, Snapshot } from './spotify/types';
import { getOffset, loadSettings, saveSettings, setOffset } from './settings';
import { PlaybackClock } from './sync/clock';
import { findLineIndex } from './sync/line-index';
import { Controls } from './ui/controls';
import { Library } from './ui/library';
import { View } from './ui/view';
import { WakeLock } from './ui/wake-lock';

const root = document.getElementById('app')!;
const view = new View(root);

boot().catch((error: unknown) => {
  console.error(error);
  view.showFatal('Algo deu errado', messageOf(error));
});

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function boot(): Promise<void> {
  // O Spotify só aceita redirect http para IP de loopback, não "localhost".
  if (location.hostname === 'localhost') {
    location.replace(location.href.replace('//localhost', '//127.0.0.1'));
    return;
  }
  if (!getClientId()) {
    view.showSetup(saveClientId);
    return;
  }
  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('error')) {
    try {
      await handleCallback(params);
    } catch (error) {
      view.showLogin(login, messageOf(error));
      return;
    }
  }
  if (!hasSession()) {
    view.showLogin(login);
    return;
  }
  startPlayer();
}

function saveClientId(id: string): void {
  setClientId(id);
  logout();
  view.showLogin(login);
}

function login(): void {
  beginLogin().catch((error: unknown) => view.showLogin(login, messageOf(error)));
}

function trackKey(np: NowPlaying): string {
  if (np.id) return `id:${np.id}`;
  if (np.kind === 'track') return `local:${np.title}|${np.artists.join(',')}`;
  return `${np.kind}:${np.title}`;
}

const NEXT_REPEAT: Record<RepeatMode, RepeatMode> = { off: 'context', context: 'track', track: 'off' };
// Após um comando, o Spotify pode informar o estado antigo por instantes; mantém o local enquanto isso.
const HOLD_MS = 1500;

function startPlayer(): void {
  view.showPlayer();
  view.showStatus('Conectando ao Spotify…', '', true);

  const clock = new PlaybackClock();
  const wake = new WakeLock();
  const settings = loadSettings();
  wake.enabled = settings.wake;

  let alive = true;
  let current: NowPlaying | null = null;
  let currentKey: string | null = null;
  let idleShown = false;
  let times: number[] | null = null;
  let lastIdx = -2;
  let userOffset = 0;
  let lyricsAbort: AbortController | null = null;
  let retryTimer = 0;
  let fastUntil = 0;
  let holdUntil = 0;
  let restoredFor: string | null = null;
  let failures = 0;

  const local = new LocalDevice(DEVICE_NAME, {
    onReady: () => {
      updateControls();
      poller.pokeNow();
    },
    onNotReady: () => updateControls(),
    onStateChange: () => poller.pokeNow(),
    onError: (kind, message) => {
      console.warn('web playback', kind, message);
      if (kind === 'account') view.toast('Tocar neste computador exige Spotify Premium.');
      else if (kind === 'init') view.toast('Este navegador não consegue tocar o áudio do Spotify.');
      else if (kind === 'playback') view.toast('Falha ao tocar neste computador.');
    },
  }, settings.localVolume / 100);

  const controls = new Controls({
    togglePlay,
    next: () => void run(() => playerApi.next()),
    previous: () => void run(() => playerApi.previous()),
    seek: seekTo,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    openQueue: () => library.toggle('queue'),
    openDevices: () => library.toggle('devices'),
  });

  const library = new Library({
    playContext: (uri, offsetUri) => void play({ context_uri: uri, ...(offsetUri ? { offset: { uri: offsetUri } } : {}) }),
    playUris: (uris, index) => void play({ uris, offset: { position: index } }),
    playLiked,
    enqueue,
    skipTo,
    transfer,
    currentUri: () => current?.uri ?? null,
    currentContextUri: () => current?.contextUri ?? null,
    localDeviceId: () => local.deviceId,
    logout: () => {
      logout();
      stop('Desconectado.');
    },
    changeClientId: () => {
      stop();
      view.showSetup(saveClientId, getClientId());
    },
  });

  view.mount(controls.el, library.el);
  updateControls();

  const poller = new Poller({ onSnapshot, onError, nextDelay });
  poller.start();
  void local.connect().catch((error: unknown) => {
    console.warn(error);
    view.toast(messageOf(error));
  });
  requestAnimationFrame(frame);

  const onVisible = () => {
    if (!document.hidden) poller.pokeNow();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('keydown', onKey);
  setupIdleCursor();
  if (!settings.hinted) {
    settings.hinted = true;
    saveSettings(settings);
    window.setTimeout(() => view.toast('L abre a biblioteca · ? mostra os atalhos'), 1500);
  }

  function stop(message?: string): void {
    alive = false;
    poller.stop();
    local.disconnect();
    lyricsAbort?.abort();
    clearTimeout(retryTimer);
    wake.set(false);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('keydown', onKey);
    view.showLogin(login, message);
  }


  function resetTrack(): void {
    current = null;
    currentKey = null;
    times = null;
    lastIdx = -2;
    lyricsAbort?.abort();
    clearTimeout(retryTimer);
    clock.clear();
  }

  // Ao receber a reprodução, o Spotify impõe o volume de outro aparelho.
  function restoreLocalVolume(np: NowPlaying): void {
    const isLocal = Boolean(local.deviceId && np.device?.id === local.deviceId);
    if (!isLocal) {
      restoredFor = null;
      return;
    }
    if (restoredFor === local.deviceId) return;
    restoredFor = local.deviceId;
    if (np.device && np.device.volume !== settings.localVolume) {
      np.device.volume = settings.localVolume;
      void playerApi.volume(settings.localVolume, local.deviceId).catch(() => {});
    }
  }

  function updateControls(): void {
    const device = current?.device ?? null;
    controls.update({
      hasTrack: current !== null,
      playing: current?.isPlaying ?? false,
      shuffle: current?.shuffle ?? false,
      repeat: current?.repeat ?? 'off',
      deviceName: device?.name ?? null,
      isLocalDevice: Boolean(device?.id && device.id === local.deviceId),
      volume: device?.volume ?? null,
    });
  }

  function onSnapshot(s: Snapshot): void {
    if (failures > 0) view.setWarning(null);
    failures = 0;
    let np = s.np;

    if (!np) {
      if (!idleShown) {
        resetTrack();
        view.clearTrack();
        view.setPaused(false);
        view.showStatus('Nada tocando', 'Escolha uma música na biblioteca ou dê play em qualquer dispositivo.', false, {
          label: 'Abrir biblioteca',
          run: () => library.open('playlists'),
        });
        idleShown = true;
        updateControls();
        library.markCurrent();
      }
      wake.set(false);
      return;
    }
    idleShown = false;

    const key = trackKey(np);
    const holding = performance.now() < holdUntil && key === currentKey && current !== null;
    if (holding && current) {
      np = { ...np, isPlaying: current.isPlaying, shuffle: current.shuffle, repeat: current.repeat };
    }
    const changed = key !== currentKey;
    current = np;

    if (!holding) {
      const event = clock.update({
        trackKey: key,
        progressMs: np.progressMs,
        isPlaying: np.isPlaying,
        durationMs: np.durationMs,
        sentAt: s.sentAt,
        receivedAt: s.receivedAt,
      });
      if (event === 'reset' || event === 'seek' || event === 'state') {
        fastUntil = performance.now() + POLL.fastWindowMs;
      }
    }
    restoreLocalVolume(np);
    view.setPaused(!np.isPlaying);
    wake.set(np.isPlaying);
    updateControls();
    if (!changed) return;

    currentKey = key;
    times = null;
    lastIdx = -2;
    userOffset = getOffset(key);
    lyricsAbort?.abort();
    clearTimeout(retryTimer);
    library.markCurrent();
    library.refreshQueue();

    if (np.kind === 'ad') {
      view.clearTrack();
      view.showStatus('Anúncio', 'A letra volta na próxima música.');
      return;
    }
    view.setTrack(np);
    view.setPaused(!np.isPlaying);
    if (np.kind === 'episode') {
      view.showStatus('Podcast', 'Episódios não têm letra.');
      return;
    }
    if (np.kind !== 'track') {
      view.showStatus('Tocando agora', 'Sem letra para este conteúdo.');
      return;
    }
    loadLyrics(np, key);
  }

  function loadLyrics(np: NowPlaying, key: string): void {
    const ctrl = new AbortController();
    lyricsAbort = ctrl;
    view.showLoading();
    resolveLyrics(np, ctrl.signal)
      .then((result) => {
        if (ctrl.signal.aborted || key !== currentKey) return;
        view.setLyrics(result, np);
        times = result.kind === 'synced' ? result.lines.map((l) => l.timeMs) : null;
        lastIdx = -2;
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted || key !== currentKey) return;
        console.warn('lyrics lookup failed', error);
        view.showStatus('Não consegui buscar a letra', 'Tentando de novo em instantes…');
        retryTimer = window.setTimeout(() => {
          if (alive && key === currentKey && current) loadLyrics(current, key);
        }, 15_000);
      });
  }

  function onError(error: unknown): void {
    if (error instanceof AuthError) {
      stop(error.message);
      return;
    }
    if (error instanceof RateLimitError) return;
    console.warn('poll failed', error);
    failures += 1;
    if (failures >= 2) view.setWarning('Sem conexão com o Spotify — tentando de novo');
  }

  function nextDelay(): number {
    if (document.hidden) return POLL.hidden;
    if (!current) return POLL.idle;
    if (!current.isPlaying) return POLL.paused;
    const now = performance.now();
    if (current.durationMs > 0) {
      const remaining = current.durationMs - clock.position(now);
      if (remaining < 5000) return Math.max(300, Math.min(POLL.fast, remaining + 300));
    }
    return now < fastUntil ? POLL.fast : POLL.normal;
  }

  function frame(): void {
    if (!alive) return;
    if (current && clock.hasTrack) {
      const pos = clock.position(performance.now());
      controls.setPosition(pos, current.durationMs);
      if (times) {
        const idx = findLineIndex(times, pos + LYRIC_LEAD_MS + userOffset);
        if (idx !== lastIdx) {
          view.setActiveLine(idx, lastIdx !== -2);
          lastIdx = idx;
        }
      }
    } else {
      controls.setPosition(0, 0);
    }
    requestAnimationFrame(frame);
  }


  async function run(action: () => Promise<void>, opts: { optimistic?: () => void; hold?: boolean } = {}): Promise<void> {
    local.activate();
    if (opts.optimistic) {
      opts.optimistic();
      updateControls();
    }
    if (opts.hold) holdUntil = performance.now() + HOLD_MS;
    try {
      await action();
    } catch (error) {
      holdUntil = 0;
      handleActionError(error);
    }
    window.setTimeout(() => poller.pokeNow(), 250);
    if (opts.hold) window.setTimeout(() => poller.pokeNow(), HOLD_MS + 100);
  }

  function handleActionError(error: unknown): void {
    if (error instanceof AuthError) {
      stop(error.message);
      return;
    }
    console.warn('action failed', error);
    if (error instanceof RateLimitError) {
      view.toast('Muitas ações seguidas. Aguarde um instante.');
    } else if (error instanceof ApiError) {
      if (/premium/i.test(`${error.reason} ${error.message}`)) view.toast('Isso exige Spotify Premium.');
      else if (error.status === 404) view.toast('Nenhum dispositivo ativo. Escolha um em Dispositivos (D).');
      else if (error.status === 403) view.toast('O Spotify não permitiu essa ação agora.');
      else view.toast('O Spotify recusou a ação.');
    } else {
      view.toast('Não foi possível falar com o Spotify.');
    }
  }

  async function playOn(body?: PlayBody): Promise<void> {
    const target = current?.device?.id ?? local.deviceId;
    if (!target) throw new ApiError(404, 'NO_ACTIVE_DEVICE', 'Nenhum dispositivo');
    try {
      await playerApi.play(target, body);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && local.deviceId && target !== local.deviceId) {
        await playerApi.play(local.deviceId, body);
      } else {
        throw error;
      }
    }
  }

  async function play(body?: PlayBody): Promise<void> {
    await run(() => playOn(body));
    if (body) library.close();
  }

  async function playLiked(uri: string, fallback: string[]): Promise<void> {
    await run(async () => {
      try {
        await playOn({ context_uri: await likedCollectionUri(), offset: { uri } });
      } catch (error) {
        if (!(error instanceof ApiError) || (error.status !== 400 && error.status !== 403)) throw error;
        await playOn({ uris: fallback, offset: { position: 0 } });
      }
    });
    library.close();
  }

  async function enqueue(item: MediaItem): Promise<void> {
    let ok = true;
    await run(async () => {
      try {
        await playerApi.enqueue(item.uri);
      } catch (error) {
        ok = false;
        throw error;
      }
    });
    if (ok) {
      view.toast(`“${item.title}” entrou na fila`);
      window.setTimeout(() => library.refreshQueue(), 600);
    }
  }

  async function skipTo(item: MediaItem, steps: number): Promise<void> {
    const contextUri = current?.contextUri;
    if (steps > 1 && contextUri && (await contextContains(contextUri, item.uri))) {
      await run(() => playOn({ context_uri: contextUri, offset: { uri: item.uri } }));
    } else {
      // Fora do contexto em reprodução (adicionada à mão): pula com o som desligado.
      const volume = current?.device?.volume ?? null;
      const mute = steps > 1 && volume !== null && volume > 0;
      await run(async () => {
        if (mute) await playerApi.volume(0).catch(() => {});
        try {
          for (let i = 0; i < steps; i++) {
            await playerApi.next();
            if (i < steps - 1) await new Promise((r) => window.setTimeout(r, 150));
          }
        } finally {
          if (mute) {
            await new Promise((r) => window.setTimeout(r, 400));
            await playerApi.volume(volume).catch(() => {});
          }
        }
      });
    }
    window.setTimeout(() => library.refreshQueue(), 800);
  }

  function togglePlay(): void {
    if (!current) {
      if (local.deviceId) void run(() => playerApi.transfer(local.deviceId!, true));
      else library.open('playlists');
      return;
    }
    const np = current;
    const now = performance.now();
    const pos = clock.position(now);
    const playing = !np.isPlaying;
    void run(() => (playing ? playerApi.play(np.device?.id ?? null) : playerApi.pause()), {
      hold: true,
      optimistic: () => {
        np.isPlaying = playing;
        clock.override(pos, playing, now);
        view.setPaused(!playing);
      },
    });
  }

  function seekTo(ms: number): void {
    if (!current) return;
    const np = current;
    const target = Math.max(0, Math.min(ms, np.durationMs || ms));
    void run(() => playerApi.seek(target), {
      hold: true,
      optimistic: () => clock.override(target, np.isPlaying, performance.now()),
    });
  }

  function setVolume(percent: number): void {
    if (percent > 0 && local.deviceId && current?.device?.id === local.deviceId) {
      settings.localVolume = percent;
      saveSettings(settings);
    }
    void run(() => playerApi.volume(percent), {
      optimistic: () => {
        if (current?.device) current.device.volume = percent;
      },
    });
  }

  function toggleShuffle(): void {
    if (!current) return;
    const np = current;
    const on = !np.shuffle;
    void run(() => playerApi.shuffle(on), { hold: true, optimistic: () => (np.shuffle = on) });
  }

  function cycleRepeat(): void {
    if (!current) return;
    const np = current;
    const mode = NEXT_REPEAT[np.repeat];
    void run(() => playerApi.repeat(mode), { hold: true, optimistic: () => (np.repeat = mode) });
  }

  function transfer(deviceId: string): void {
    void run(() => playerApi.transfer(deviceId, true)).then(() => {
      window.setTimeout(() => {
        if (library.isOpen && library.currentTab === 'devices') library.open('devices');
      }, 800);
    });
  }

  function adjustOffset(delta: number | null): void {
    if (!currentKey) return;
    userOffset = delta === null ? 0 : Math.max(-10_000, Math.min(10_000, userOffset + delta));
    setOffset(currentKey, userOffset);
    if (userOffset === 0) view.toast('Sincronia original da letra');
    else view.toast(`Letra ${userOffset > 0 ? 'adiantada' : 'atrasada'} ${Math.abs(userOffset)} ms`);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (library.handleKey(e)) {
      e.preventDefault();
      return;
    }
    const target = e.target as HTMLElement | null;
    const isRange = target instanceof HTMLInputElement && target.type === 'range';
    const isTyping = (target instanceof HTMLInputElement && !isRange) || target?.isContentEditable;
    if (isTyping) {
      if (e.key === 'Escape') {
        target?.blur();
        library.close();
      }
      return;
    }
    switch (e.key) {
      case ' ':
        if (target instanceof HTMLButtonElement) return; // o botão já trata o Espaço
        togglePlay();
        break;
      case 'n':
      case 'N':
        void run(() => playerApi.next());
        break;
      case 'p':
      case 'P':
        void run(() => playerApi.previous());
        break;
      case 'ArrowRight':
      case 'ArrowLeft':
        if (isRange || !current) return;
        seekTo(clock.position(performance.now()) + (e.key === 'ArrowRight' ? 5000 : -5000));
        break;
      case ']':
        adjustOffset(100);
        break;
      case '[':
        adjustOffset(-100);
        break;
      case '0':
        adjustOffset(null);
        break;
      case 'l':
      case 'L':
        library.toggle();
        break;
      case '/':
        library.open('search');
        break;
      case 'd':
      case 'D':
        library.toggle('devices');
        break;
      case 'q':
      case 'Q':
        library.toggle('queue');
        break;
      case 'f':
      case 'F':
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen().catch(() => {});
        break;
      case 'w':
      case 'W':
        settings.wake = !settings.wake;
        saveSettings(settings);
        wake.enabled = settings.wake;
        void wake.sync();
        view.toast(settings.wake ? 'Tela fica acesa enquanto toca' : 'Tela pode apagar normalmente');
        break;
      case '?':
        view.toggleHelp();
        break;
      case 'Escape':
        view.toggleHelp(false);
        library.close();
        break;
      default:
        return;
    }
    e.preventDefault();
  }
}

function setupIdleCursor(): void {
  let timer = 0;
  const wake = () => {
    document.body.classList.remove('idle');
    clearTimeout(timer);
    timer = window.setTimeout(() => document.body.classList.add('idle'), 3000);
  };
  window.addEventListener('mousemove', wake, { passive: true });
  wake();
}
