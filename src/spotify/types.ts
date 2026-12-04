export type PlayingKind = 'track' | 'episode' | 'ad' | 'unknown';
export type RepeatMode = 'off' | 'context' | 'track';

export interface Device {
  id: string | null;
  name: string;
  type: string;
  volume: number | null;
  isActive: boolean;
  isRestricted: boolean;
}

export interface NowPlaying {
  kind: PlayingKind;
  id: string | null;
  uri: string | null;
  title: string;
  artists: string[];
  album: string;
  durationMs: number;
  imageUrl: string | null;
  externalUrl: string | null;
  isPlaying: boolean;
  progressMs: number;
  device: Device | null;
  shuffle: boolean;
  repeat: RepeatMode;
  contextUri: string | null;
}

export interface Snapshot {
  np: NowPlaying | null;
  sentAt: number;
  receivedAt: number;
}

export interface MediaItem {
  kind: 'track' | 'episode' | 'album' | 'playlist';
  id: string;
  uri: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  durationMs: number | null;
  albumUri?: string;
}

export interface Page<T> {
  items: T[];
  next: string | null;
}
