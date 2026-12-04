import type { Device, MediaItem, NowPlaying, PlayingKind, RepeatMode } from './types';

interface Image {
  url?: unknown;
  width?: unknown;
}

type Json = Record<string, any>;

export const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function safeImage(url: string): string | null {
  return url.startsWith('https://') ? url : null;
}

export function pickImage(images: unknown, target = 300): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const list = images as Image[];
  const sized = list.filter((i) => num(i.width) > 0).sort((a, b) => num(a.width) - num(b.width));
  const fit = sized.find((i) => num(i.width) >= target) ?? sized[sized.length - 1] ?? list[0];
  return safeImage(str(fit.url));
}

function spotifyLink(urls: unknown): string | null {
  const url = str((urls as { spotify?: unknown } | null)?.spotify);
  return url.startsWith('https://open.spotify.com/') ? url : null;
}

const spotifyUri = (v: unknown): string | null => {
  const s = str(v);
  return s.startsWith('spotify:') ? s : null;
};

export function parseDevice(d: unknown): Device | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Json;
  return {
    id: str(o.id) || null,
    name: str(o.name) || 'Dispositivo',
    type: str(o.type),
    volume: typeof o.volume_percent === 'number' ? o.volume_percent : null,
    isActive: o.is_active === true,
    isRestricted: o.is_restricted === true,
  };
}

function parseRepeat(v: unknown): RepeatMode {
  return v === 'context' || v === 'track' ? v : 'off';
}

export function parsePlayback(json: unknown): NowPlaying | null {
  if (!json || typeof json !== 'object') return null;
  const body = json as Json;
  const rawKind = str(body.currently_playing_type);
  const kind: PlayingKind =
    rawKind === 'track' || rawKind === 'episode' || rawKind === 'ad' ? rawKind : 'unknown';
  const item = body.item as Json | null | undefined;

  const base: NowPlaying = {
    kind,
    id: null,
    uri: null,
    title: '',
    artists: [],
    album: '',
    durationMs: 0,
    imageUrl: null,
    externalUrl: null,
    isPlaying: body.is_playing === true,
    progressMs: num(body.progress_ms),
    device: parseDevice(body.device),
    shuffle: body.shuffle_state === true,
    repeat: parseRepeat(body.repeat_state),
    contextUri: spotifyUri(body.context?.uri),
  };

  if (!item || typeof item !== 'object') {
    return kind === 'ad' ? base : null;
  }

  if (kind === 'episode' || item.type === 'episode') {
    const show = str(item.show?.name);
    return {
      ...base,
      kind: 'episode',
      id: str(item.id) || null,
      uri: spotifyUri(item.uri),
      title: str(item.name),
      artists: show ? [show] : [],
      album: show,
      durationMs: num(item.duration_ms),
      imageUrl: pickImage(item.images ?? item.show?.images),
      externalUrl: spotifyLink(item.external_urls),
    };
  }

  const artists = Array.isArray(item.artists)
    ? (item.artists as unknown[]).map((a) => str((a as Json)?.name)).filter(Boolean)
    : [];

  return {
    ...base,
    kind: 'track',
    id: item.is_local ? null : str(item.id) || null,
    uri: spotifyUri(item.uri),
    title: str(item.name),
    artists,
    album: str(item.album?.name),
    durationMs: num(item.duration_ms),
    imageUrl: pickImage(item.album?.images),
    externalUrl: spotifyLink(item.external_urls),
  };
}

export function parseTrackItem(t: unknown, albumImage: string | null = null): MediaItem | null {
  if (!t || typeof t !== 'object') return null;
  const o = t as Json;
  const uri = spotifyUri(o.uri);
  if (!uri || o.is_local) return null;
  const isEpisode = o.type === 'episode';
  const artists = Array.isArray(o.artists)
    ? (o.artists as unknown[]).map((a) => str((a as Json)?.name)).filter(Boolean).join(', ')
    : '';
  return {
    kind: isEpisode ? 'episode' : 'track',
    id: str(o.id),
    uri,
    title: str(o.name) || 'Sem título',
    subtitle: isEpisode ? str(o.show?.name) : artists,
    imageUrl: pickImage(o.album?.images ?? o.images, 64) ?? albumImage,
    durationMs: typeof o.duration_ms === 'number' ? o.duration_ms : null,
    albumUri: spotifyUri(o.album?.uri) ?? undefined,
  };
}

export function parseAlbumItem(a: unknown): MediaItem | null {
  if (!a || typeof a !== 'object') return null;
  const o = a as Json;
  const uri = spotifyUri(o.uri);
  if (!uri) return null;
  const artists = Array.isArray(o.artists)
    ? (o.artists as unknown[]).map((x) => str((x as Json)?.name)).filter(Boolean).join(', ')
    : '';
  return {
    kind: 'album',
    id: str(o.id),
    uri,
    title: str(o.name) || 'Álbum',
    subtitle: artists ? `Álbum · ${artists}` : 'Álbum',
    imageUrl: pickImage(o.images, 64),
    durationMs: null,
  };
}

export function parsePlaylistItem(p: unknown): MediaItem | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Json;
  const uri = spotifyUri(o.uri);
  if (!uri) return null;
  const owner = str(o.owner?.display_name);
  return {
    kind: 'playlist',
    id: str(o.id),
    uri,
    title: str(o.name) || 'Playlist',
    subtitle: owner ? `Playlist · ${owner}` : 'Playlist',
    imageUrl: pickImage(o.images, 64),
    durationMs: null,
  };
}
