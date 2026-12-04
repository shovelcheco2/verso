import { ApiError, getJson, pathFromNext } from './api';
import { parseAlbumItem, parsePlaylistItem, parseTrackItem } from './parse';
import type { MediaItem, Page } from './types';

interface RawPage {
  items?: unknown[];
  next?: unknown;
}

const nextOf = (p: RawPage): string | null => (typeof p.next === 'string' ? p.next : null);
const notNull = <T>(x: T | null): x is T => x !== null;
const enc = encodeURIComponent;

let likedUri: Promise<string> | null = null;

export function likedCollectionUri(): Promise<string> {
  likedUri ??= getJson<{ id?: unknown }>('/me').then((me) => {
    if (typeof me.id !== 'string' || !me.id) throw new ApiError(404, 'NO_USER', 'Usuário desconhecido');
    return `spotify:user:${me.id}:collection`;
  });
  likedUri.catch(() => (likedUri = null));
  return likedUri;
}

const contextCache = new Map<string, { at: number; uris: Set<string> }>();
const CONTEXT_TTL_MS = 5 * 60_000;
const CONTEXT_MAX_PAGES = 10;

export async function contextContains(contextUri: string, uri: string): Promise<boolean> {
  const cached = contextCache.get(contextUri);
  if (cached && Date.now() - cached.at < CONTEXT_TTL_MS) return cached.uris.has(uri);
  const [, type, id] = contextUri.split(':');
  let load: ((next?: string) => Promise<Page<MediaItem>>) | null = null;
  if (type === 'album') load = (next) => albumTracks({ id } as MediaItem, next);
  else if (type === 'playlist') load = (next) => playlistTracks(id, next);
  else if (contextUri.endsWith(':collection')) load = likedTracks;
  if (!load) return false;

  const uris = new Set<string>();
  let next: string | undefined;
  try {
    for (let page = 0; page < CONTEXT_MAX_PAGES; page++) {
      const result = await load(next);
      for (const item of result.items) uris.add(item.uri);
      if (uris.has(uri) || !result.next) break;
      next = result.next;
    }
  } catch {
    return false;
  }
  if (!uris.has(uri)) return false;
  contextCache.set(contextUri, { at: Date.now(), uris });
  return true;
}

export async function contextItem(contextUri: string): Promise<MediaItem | null> {
  const [, type, id] = contextUri.split(':');
  if (type === 'playlist') {
    return parsePlaylistItem(await getJson(`/playlists/${enc(id)}?fields=id,uri,name,images,owner(display_name)`));
  }
  if (type === 'album') return parseAlbumItem(await getJson(`/albums/${enc(id)}`));
  return null;
}

export async function myPlaylists(next?: string): Promise<Page<MediaItem>> {
  const data = await getJson<RawPage>(next ? pathFromNext(next) : '/me/playlists?limit=50');
  return { items: (data.items ?? []).map(parsePlaylistItem).filter(notNull), next: nextOf(data) };
}

export async function likedTracks(next?: string): Promise<Page<MediaItem>> {
  const data = await getJson<RawPage>(next ? pathFromNext(next) : '/me/tracks?limit=50');
  const items = (data.items ?? []).map((it) => parseTrackItem((it as { track?: unknown })?.track)).filter(notNull);
  return { items, next: nextOf(data) };
}

// A API nova usa /items + `item`, a antiga /tracks + `track`; tenta as duas.
export async function playlistTracks(id: string, next?: string): Promise<Page<MediaItem>> {
  let data: RawPage;
  if (next) {
    data = await getJson<RawPage>(pathFromNext(next));
  } else {
    try {
      data = await getJson<RawPage>(`/playlists/${enc(id)}/items?limit=100`);
    } catch (error) {
      if (!(error instanceof ApiError) || ![400, 404, 410].includes(error.status)) throw error;
      data = await getJson<RawPage>(`/playlists/${enc(id)}/tracks?limit=100`);
    }
  }
  const items = (data.items ?? [])
    .map((it) => {
      const entry = it as { item?: unknown; track?: unknown } | null;
      return parseTrackItem(entry?.item ?? entry?.track);
    })
    .filter(notNull);
  return { items, next: nextOf(data) };
}

export async function albumTracks(album: MediaItem, next?: string): Promise<Page<MediaItem>> {
  const data = await getJson<RawPage>(next ? pathFromNext(next) : `/albums/${enc(album.id)}/tracks?limit=50`);
  const items = (data.items ?? []).map((t) => parseTrackItem(t, album.imageUrl)).filter(notNull);
  return { items, next: nextOf(data) };
}

export interface SearchResults {
  tracks: MediaItem[];
  albums: MediaItem[];
  playlists: MediaItem[];
}

export async function search(query: string): Promise<SearchResults> {
  const data = await getJson<{ tracks?: RawPage; albums?: RawPage; playlists?: RawPage }>(
    `/search?q=${enc(query)}&type=track,album,playlist&limit=10`,
  );
  return {
    tracks: (data.tracks?.items ?? []).map((t) => parseTrackItem(t)).filter(notNull),
    albums: (data.albums?.items ?? []).map(parseAlbumItem).filter(notNull),
    playlists: (data.playlists?.items ?? []).map(parsePlaylistItem).filter(notNull),
  };
}
