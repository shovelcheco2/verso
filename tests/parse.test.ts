import { describe, expect, it } from 'vitest';
import { parsePlayback } from '../src/spotify/parse';

describe('parsePlayback', () => {
  it('parses a track', () => {
    const np = parsePlayback({
      currently_playing_type: 'track',
      is_playing: true,
      progress_ms: 1234,
      item: {
        type: 'track',
        id: 'abc',
        name: 'Song',
        duration_ms: 200000,
        is_local: false,
        artists: [{ name: 'A' }, { name: 'B' }],
        album: {
          name: 'Album',
          images: [
            { url: 'https://i.scdn.co/640', width: 640 },
            { url: 'https://i.scdn.co/300', width: 300 },
          ],
        },
        external_urls: { spotify: 'https://open.spotify.com/track/abc' },
      },
    });
    expect(np).toMatchObject({
      kind: 'track',
      id: 'abc',
      title: 'Song',
      artists: ['A', 'B'],
      album: 'Album',
      imageUrl: 'https://i.scdn.co/300',
      externalUrl: 'https://open.spotify.com/track/abc',
      isPlaying: true,
      progressMs: 1234,
    });
  });

  it('reads device, shuffle, repeat and context', () => {
    const np = parsePlayback({
      currently_playing_type: 'track',
      shuffle_state: true,
      repeat_state: 'track',
      context: { uri: 'spotify:playlist:p1' },
      device: { id: 'd1', name: 'PC', type: 'Computer', volume_percent: 40, is_active: true },
      item: { id: 'x', uri: 'spotify:track:x', name: 'S' },
    });
    expect(np).toMatchObject({
      uri: 'spotify:track:x',
      shuffle: true,
      repeat: 'track',
      contextUri: 'spotify:playlist:p1',
      device: { id: 'd1', name: 'PC', volume: 40, isActive: true },
    });
  });

  it('returns an ad marker when item is null', () => {
    expect(parsePlayback({ currently_playing_type: 'ad', is_playing: true, item: null })?.kind).toBe('ad');
  });

  it('returns null for empty input', () => {
    expect(parsePlayback(null)).toBeNull();
    expect(parsePlayback({ currently_playing_type: 'unknown', item: null })).toBeNull();
  });

  it('drops local file ids and unsafe links', () => {
    const np = parsePlayback({
      currently_playing_type: 'track',
      item: { id: 'x', is_local: true, name: 'L', external_urls: { spotify: 'javascript:alert(1)' } },
    });
    expect(np?.id).toBeNull();
    expect(np?.externalUrl).toBeNull();
  });
});
