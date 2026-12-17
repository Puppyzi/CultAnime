import { afterEach, describe, expect, it, vi } from 'vitest';
import { shouldRefreshAnimeMetadata, shouldRefreshExistingAnimeMetadata } from '../../lib/admin-sync';
import {
  formatAiringAnime,
  formatAnilistData,
  getAnilistAnime,
  getNextAiringEpisode,
  searchAnilist,
} from '../../lib/anilist';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('AniList metadata', () => {
  it('accepts a missing cover and uses a medium cover when larger sizes are absent', () => {
    const media = { id: 1, title: { english: 'Example' }, coverImage: null };
    for (const format of [formatAnilistData, formatAiringAnime]) {
      expect(format(media).cover_image).toBeNull();
      expect(format({ ...media, coverImage: { medium: '/cover.png' } }).cover_image).toBe('/cover.png');
    }
  });

  it('retries joined title words only when the original search is empty', async () => {
    const match = { media: [{ id: 19603 }] };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: { Page: { media: [] } } }))
      .mockResolvedValueOnce(Response.json({ data: { Page: match } }))
      .mockResolvedValueOnce(Response.json({ data: { Page: match } }));
    vi.stubGlobal('fetch', fetch);

    await expect(searchAnilist('FateStay Night', 1, 10, 2014)).resolves.toEqual(match);
    await searchAnilist('FateStay Night');
    expect(fetch.mock.calls.map(([, init]) => JSON.parse(init.body).variables)).toEqual([
      { search: 'FateStay Night', page: 1, perPage: 10, seasonYear: 2014 },
      { search: 'Fate Stay Night', page: 1, perPage: 10, seasonYear: 2014 },
      { search: 'FateStay Night', page: 1, perPage: 20 },
    ]);
  });

  it('pauses lookups during Retry-After without consuming per-title refresh intervals', async () => {
    vi.useFakeTimers({ now: 0 });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '45' } }))
      .mockResolvedValueOnce(Response.json({ data: { Media: { id: 1 } } }));
    vi.stubGlobal('fetch', fetch);
    const missing = { id: 10, anilist_id: null };
    const matched = { id: 20, anilist_id: 1, rating: 80, status: 'FINISHED' };

    await expect(searchAnilist('Example')).rejects.toThrow('429');
    vi.advanceTimersByTime(44000);
    expect(shouldRefreshExistingAnimeMetadata(missing)).toBe(false);
    expect(shouldRefreshAnimeMetadata(matched)).toBe(false);
    await expect(getNextAiringEpisode(1)).rejects.toThrow(/rate limit/);
    await expect(getAnilistAnime(1)).rejects.toThrow(/rate limit/);
    expect(fetch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(shouldRefreshExistingAnimeMetadata(missing)).toBe(true);
    expect(shouldRefreshAnimeMetadata(matched)).toBe(true);
    await expect(getAnilistAnime(1)).resolves.toEqual({ id: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
