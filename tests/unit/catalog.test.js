import { describe, expect, it, vi } from 'vitest';
import { catalogLanguages, streamLanguages } from '../../lib/languages';
import { groupAnimeSeries } from '../../lib/anime-series';
import { seriesArt, libraryMedia } from '../../lib/artwork';
import { getDb } from '../../lib/db';
import { seerrFetch } from '../../lib/seerr';
import { fetchJellyfinResource } from '../../lib/jellyfin';
import { GET } from '../../app/api/artwork/[id]/[kind]/route';

vi.mock('../../lib/db', () => ({ getDb: vi.fn() }));
vi.mock('../../lib/seerr', async (importOriginal) => ({
  ...(await importOriginal()),
  seerrFetch: vi.fn(),
  getSeerrConfig: () => ({ configured: true }),
}));
vi.mock('../../lib/jellyfin', () => ({ fetchJellyfinResource: vi.fn() }));

describe('catalog languages', () => {
  it('normalizes ISO track codes, omitting commentary, signs, and unknown tracks', () => {
    const tracks = streamLanguages([
      { Type: 'Audio', Language: 'jpn' },
      { Type: 'Audio', Language: 'ja' },
      { Type: 'Audio', Language: 'eng', Title: 'Director commentary' },
      { Type: 'Audio', Language: 'und' },
      { Type: 'Subtitle', Language: 'eng', Title: 'Full Subtitles' },
      { Type: 'Subtitle', Language: 'enm', Title: 'Full Subtitles (Honorifics)' },
      { Type: 'Subtitle', Language: 'fra', IsForced: true },
      { Type: 'Subtitle', Language: 'ger', Title: 'Signs and Songs' },
      { Type: 'Subtitle', Language: 'pt_BR' },
      { Type: 'Subtitle', Language: 'english' },
      { Type: 'Video', Language: 'deu' },
    ]);
    expect(tracks).toEqual({ audio: ['ja'], subtitles: ['en', 'pt-BR'] });
  });

  it('combines only languages on playable seasons, preserving individual availability', () => {
    const one = catalogLanguages(
      JSON.stringify([null, JSON.stringify({ audio: ['ja'], subtitles: ['en'] })])
    );
    const two = { audio: ['en', 'ja'], subtitles: ['fr'] };
    const [series] = groupAnimeSeries(
      [one, two, { audio: ['ko'] }].map((languages, i) => ({
        id: i + 1,
        title: 'Test',
        jellyfin_id: 'franchise:season:' + (i + 1),
        episode_count: i === 2 ? 0 : 1,
        languages,
      }))
    );
    expect(series.languages).toEqual({ audio: ['en', 'ja'], subtitles: ['en', 'fr'] });
    expect(series.seasons[0].languages).toEqual(one);
    expect(series.seasons[1].languages).toEqual(two);
  });
});

describe('artwork', () => {
  const parent = {
    Type: 'Series',
    ProviderIds: { Tmdb: '123' },
    ImageTags: { Primary: 'abc', Logo: 'logo' },
    BackdropImageTags: ['wide'],
  };
  const season = {
    Id: 'def456',
    IndexNumber: 2,
    ImageTags: { Primary: 'second', Logo: 'new-logo', Thumb: 'landscape' },
    BackdropImageTags: ['second-wide'],
  };
  const media = libraryMedia(parent, season);
  const item = {
    id: 1,
    latest_season_id: 2,
    jellyfin_id: 'abc123:season:2',
    library_media: JSON.stringify(media),
    cover_image: '/original.jpg',
  };
  const read = (kind, row = item, search = '') => {
    getDb.mockReturnValue({ prepare: () => ({ get: () => row }) });
    return GET(new Request('http://localhost/api/artwork/2/' + kind + search), {
      params: Promise.resolve({ kind, id: '2' }),
    });
  };
  function image() {
    fetchJellyfinResource.mockResolvedValueOnce(
      new Response('test', { headers: { 'Content-Type': 'image/jpeg' } })
    );
  }

  it('uses the latest art with a working local fallback chain', () => {
    expect(seriesArt(item)).toMatchObject({
      posters: [
        '/api/artwork/2/poster?v=123-s2-second',
        '/api/artwork/2/season-primary?v=second',
        '/original.jpg',
        '/api/artwork/2/primary?v=abc',
        '/placeholder.svg',
      ],
      seasonLogo: '/api/artwork/2/season-logo?v=new-logo',
      thumb: '/api/artwork/2/season-thumb?v=landscape',
      logo: '/api/artwork/2/logo?v=logo',
      backdrops: ['/api/artwork/2/season-backdrop?v=second-wide', '/api/artwork/2/backdrop?v=wide'],
    });
    const refreshed = libraryMedia(parent, { ...season, ImageTags: { Primary: 'updated' } });
    expect(seriesArt({ ...item, library_media: JSON.stringify(refreshed) }).posters[0]).toBe(
      '/api/artwork/2/poster?v=123-s2-updated'
    );
    expect(seriesArt({}).posters).toEqual(['/placeholder.svg']);
    expect(seriesArt({ library_media: '{', cover_image: '/cover.jpg' }).posters[0]).toBe('/cover.jpg');
  });
  it('requests the exact playable season, ignoring list position, specials and later releases', async () => {
    seerrFetch.mockResolvedValueOnce({
      posterPath: '/first.jpg',
      seasons: [
        { seasonNumber: 2, posterPath: '/abcd.jpg' },
        { seasonNumber: 0, posterPath: '/special.jpg' },
        { seasonNumber: 1, posterPath: '/first.jpg' },
        { seasonNumber: 3, posterPath: '/future.jpg' },
      ],
    });
    // Existing databases have the Jellyfin season suffix even before the next sync.
    const response = await read('poster', { ...item, library_media: JSON.stringify(libraryMedia(parent)) });
    expect(seerrFetch).toHaveBeenCalledWith('/api/v1/tv/123?language=en', expect.any(Object));
    expect(response.headers.get('location')).toBe('https://image.tmdb.org/t/p/w500/abcd.jpg');
    expect(response.headers.get('cache-control')).toBe('private, max-age=3600');
    seerrFetch.mockResolvedValueOnce({ seasons: [{ season_number: 2, poster_path: '/updated.jpg' }] });
    expect((await read('poster')).headers.get('location')).toContain('/w500/updated.jpg');
  });

  it('uses the AniList sequel cover if both other providers only have the first poster', async () => {
    const row = {
      ...item,
      library_media: JSON.stringify(libraryMedia(parent)),
      cover_image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx210031-abc.jpg',
    };
    seerrFetch.mockResolvedValueOnce({
      posterPath: '/first.jpg',
      seasons: [{ seasonNumber: 1, posterPath: '/first.jpg' }],
    });
    const response = await read('poster', row);
    expect(response.headers.get('location')).toBe(row.cover_image);
    expect(response.headers.get('cache-control')).toBe('private, max-age=300');
    seerrFetch.mockResolvedValueOnce({ posterPath: '/first.jpg' });
    expect((await read('poster', { ...row, cover_image: 'https://other.example/image.jpg' })).status).toBe(
      404
    );
  });

  it('uses the season item and tag for missing or recycled TMDB artwork', async () => {
    seerrFetch.mockResolvedValueOnce({
      posterPath: '/first.jpg',
      seasons: [1, 2].map((seasonNumber) => ({ seasonNumber, posterPath: '/first.jpg' })),
    });
    image();
    const response = await read('poster');
    expect(fetchJellyfinResource).toHaveBeenLastCalledWith(
      '/Items/def456/Images/Primary?maxWidth=500&quality=94&tag=second',
      expect.any(Object)
    );
    expect(response.headers.get('cache-control')).toBe('private, max-age=300');
    image();
    await read('season-logo');
    expect(fetchJellyfinResource).toHaveBeenLastCalledWith(
      expect.stringContaining('/Items/def456/Images/Logo?'),
      expect.any(Object)
    );
  });

  it('serves bounded Jellyfin sizes and original TMDB backdrops for Spotlight', async () => {
    image();
    await read('backdrop', item, '?width=3840');
    expect(fetchJellyfinResource).toHaveBeenLastCalledWith(
      '/Items/abc123/Images/Backdrop?maxWidth=3840&quality=94&tag=wide',
      expect.any(Object)
    );
    image();
    await read('season-backdrop', item, '?width=99999');
    expect(fetchJellyfinResource).toHaveBeenLastCalledWith(
      '/Items/def456/Images/Backdrop?maxWidth=1920&quality=94&tag=second-wide',
      expect.any(Object)
    );
    seerrFetch.mockResolvedValueOnce({ backdropPath: '/background.jpg', posterPath: '/portrait.jpg' });
    expect((await read('tmdb-backdrop')).headers.get('location')).toBe(
      'https://image.tmdb.org/t/p/original/background.jpg'
    );
    seerrFetch.mockResolvedValueOnce({ backdrop_path: '//other.example/abc.jpg' });
    expect((await read('tmdb-backdrop')).status).toBe(404);
  });

  it('keeps movie and unnumbered series artwork, rejecting unknown image types', async () => {
    const row = { ...item, jellyfin_id: 'abc123', library_media: JSON.stringify(libraryMedia(parent)) };
    seerrFetch.mockResolvedValueOnce({ posterPath: '/movie.jpg' });
    const movie = { ...row, library_media: JSON.stringify(libraryMedia({ ...parent, Type: 'Movie' })) };
    expect((await read('poster', movie)).headers.get('location')).toContain('/w500/movie.jpg');
    expect(seerrFetch).toHaveBeenLastCalledWith('/api/v1/movie/123?language=en', expect.any(Object));
    expect((await read('other')).status).toBe(404);
    seerrFetch.mockRejectedValueOnce(new Error('Offline'));
    image();
    const response = await read('poster', row);
    expect(fetchJellyfinResource).toHaveBeenLastCalledWith(
      expect.stringContaining('/Items/abc123/Images/Primary?'),
      expect.any(Object)
    );
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
  });
});
