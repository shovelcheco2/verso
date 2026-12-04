import { getAccessToken } from '../auth/tokens';

interface SdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, cb: (arg: any) => void): boolean;
  activateElement(): Promise<void>;
}

interface SdkNamespace {
  Player: new (options: {
    name: string;
    getOAuthToken: (cb: (token: string) => void) => void;
    volume?: number;
  }) => SdkPlayer;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: SdkNamespace;
  }
}

const SDK_URL = 'https://sdk.scdn.co/spotify-player.js';

let loading: Promise<SdkNamespace> | null = null;

function loadSdk(): Promise<SdkNamespace> {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    if (window.Spotify) return resolve(window.Spotify);
    window.onSpotifyWebPlaybackSDKReady = () => resolve(window.Spotify!);
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error('Não foi possível carregar o player do Spotify.'));
    };
    document.head.append(script);
  });
  return loading;
}

export interface LocalDeviceHooks {
  onReady(deviceId: string): void;
  onNotReady(): void;
  onStateChange(): void;
  onError(kind: 'account' | 'auth' | 'init' | 'playback', message: string): void;
}

export class LocalDevice {
  deviceId: string | null = null;
  private player: SdkPlayer | null = null;

  constructor(
    private readonly name: string,
    private readonly hooks: LocalDeviceHooks,
    private readonly volume: number,
  ) {}

  async connect(): Promise<void> {
    const sdk = await loadSdk();
    const player = new sdk.Player({
      name: this.name,
      volume: this.volume,
      getOAuthToken: (cb) => {
        getAccessToken().then(cb, () => {
        });
      },
    });
    player.addListener('ready', ({ device_id }: { device_id: string }) => {
      this.deviceId = device_id;
      this.hooks.onReady(device_id);
    });
    player.addListener('not_ready', () => {
      this.deviceId = null;
      this.hooks.onNotReady();
    });
    player.addListener('player_state_changed', () => this.hooks.onStateChange());
    player.addListener('initialization_error', ({ message }) => this.hooks.onError('init', String(message)));
    player.addListener('authentication_error', ({ message }) => this.hooks.onError('auth', String(message)));
    player.addListener('account_error', ({ message }) => this.hooks.onError('account', String(message)));
    player.addListener('playback_error', ({ message }) => this.hooks.onError('playback', String(message)));
    this.player = player;
    await player.connect();
  }

  // Precisa rodar dentro de um gesto do usuário para o navegador liberar o áudio.
  activate(): void {
    void this.player?.activateElement().catch(() => {});
  }

  disconnect(): void {
    this.player?.disconnect();
    this.player = null;
    this.deviceId = null;
  }
}
