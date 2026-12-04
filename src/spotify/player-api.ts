import { getJson, send } from './api';
import { parseDevice, parseTrackItem } from './parse';
import type { Device, MediaItem, RepeatMode } from './types';

export interface PlayBody {
  context_uri?: string;
  uris?: string[];
  offset?: { uri: string } | { position: number };
  position_ms?: number;
}

const withDevice = (path: string, deviceId: string | null | undefined): string =>
  deviceId ? `${path}${path.includes('?') ? '&' : '?'}device_id=${encodeURIComponent(deviceId)}` : path;

export const playerApi = {
  play: (deviceId: string | null, body?: PlayBody) => send('PUT', withDevice('/me/player/play', deviceId), body),
  pause: (deviceId?: string | null) => send('PUT', withDevice('/me/player/pause', deviceId)),
  next: (deviceId?: string | null) => send('POST', withDevice('/me/player/next', deviceId)),
  previous: (deviceId?: string | null) => send('POST', withDevice('/me/player/previous', deviceId)),
  seek: (ms: number, deviceId?: string | null) =>
    send('PUT', withDevice(`/me/player/seek?position_ms=${Math.max(0, Math.round(ms))}`, deviceId)),
  volume: (percent: number, deviceId?: string | null) =>
    send('PUT', withDevice(`/me/player/volume?volume_percent=${Math.round(Math.min(100, Math.max(0, percent)))}`, deviceId)),
  shuffle: (on: boolean, deviceId?: string | null) =>
    send('PUT', withDevice(`/me/player/shuffle?state=${on}`, deviceId)),
  repeat: (mode: RepeatMode, deviceId?: string | null) =>
    send('PUT', withDevice(`/me/player/repeat?state=${mode}`, deviceId)),
  enqueue: (uri: string, deviceId?: string | null) =>
    send('POST', withDevice(`/me/player/queue?uri=${encodeURIComponent(uri)}`, deviceId)),
  transfer: (deviceId: string, play: boolean) => send('PUT', '/me/player', { device_ids: [deviceId], play }),

  async devices(): Promise<Device[]> {
    const data = await getJson<{ devices?: unknown[] }>('/me/player/devices');
    return (data.devices ?? []).map(parseDevice).filter((d): d is Device => d !== null);
  },

  async queue(): Promise<{ current: MediaItem | null; next: MediaItem[] }> {
    const data = await getJson<{ currently_playing?: unknown; queue?: unknown[] }>('/me/player/queue');
    return {
      current: parseTrackItem(data.currently_playing),
      next: (data.queue ?? []).map((t) => parseTrackItem(t)).filter((t): t is MediaItem => t !== null),
    };
  },
};
