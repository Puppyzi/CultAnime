import { getDb } from '../../../../../lib/db';
import { artworkMetadata, artworkSrc } from '../../../../../lib/artwork';
import { fetchJellyfinResource } from '../../../../../lib/jellyfin';
import { getSeerrConfig, normalizeSeerrImage, seerrFetch } from '../../../../../lib/seerr';

const images = {
  primary: ['Primary', 500],
  logo: ['Logo', 900],
  thumb: ['Thumb', 640],
  backdrop: ['Backdrop', 1920],
};

function posterPath(item) {
  return item?.posterPath || item?.poster_path;
}

function matchedPoster(data, number) {
  if (!number) return null;
  const seasons = Array.isArray(data?.seasons) ? data.seasons : [];
  const seasonNumber = (season) => Number(season?.seasonNumber ?? season?.season_number);
  const path = posterPath(seasons.find((season) => seasonNumber(season) === number));
  // Some records reuse season one's image as a placeholder on a sequel.
  if (number > 1 && seasons.some((s) => seasonNumber(s) === 1 && posterPath(s) === path)) return null;
  return path;
}

function redirectImage(url, maxAge) {
  return new Response(null, {
    status: 302,
    headers: { Location: url, 'Cache-Control': `private, max-age=${maxAge}` },
  });
}

export async function GET(request, { params }) {
  const { id, kind } = await params;
  const anime = getDb()
    .prepare('SELECT jellyfin_id, library_media, cover_image FROM anime WHERE id = ?')
    .get(id);
  const parent = anime?.jellyfin_id?.split(':season:')[0];
  if (!parent || !/^[a-f0-9-]+$/i.test(parent)) return new Response(null, { status: 404 });
  const { media, number, season } = artworkMetadata(anime);
  const cover = artworkSrc(anime.cover_image);
  const preferSeason = number > 1 && (season?.primary || cover);
  const tmdb = kind === 'poster' || kind === 'tmdb-backdrop';

  // Use the matched series/movie ID, never a fuzzy search on a translated title.
  if (tmdb && /^\d+$/.test(media.tmdb) && getSeerrConfig().configured) {
    try {
      const type = media.type === 'movie' ? 'movie' : 'tv';
      const data = await seerrFetch(`/api/v1/${type}/${media.tmdb}?language=en`, { timeoutMs: 3000 });
      const path =
        kind === 'tmdb-backdrop'
          ? data?.backdropPath || data?.backdrop_path
          : matchedPoster(data, number) || (!preferSeason && posterPath(data));
      if (/^\/[a-z0-9_-]+\.(jpg|png|webp)$/i.test(path)) {
        // TMDB can replace the file without changing the series ID.
        return redirectImage(normalizeSeerrImage(path, kind === 'poster' ? 'w500' : 'original'), 3600);
      }
    } catch {
      // A missing translation or offline Seerr should never hide the library poster.
    }
  }

  // AniList may already have the sequel before TMDB splits it into seasons.
  // Leave manual cover URLs to CardPoster, never redirect to arbitrary hosts.
  if (kind === 'poster' && preferSeason && !season?.primary) {
    if (
      /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/anime\/cover\/[\w/-]+\.(jpg|png|webp)$/i.test(
        cover
      )
    ) {
      return redirectImage(cover, 300);
    }
    return new Response(null, { status: 404 });
  }
  const useSeason = kind.startsWith('season-') || (kind === 'poster' && season?.primary);
  const key = kind === 'poster' ? 'primary' : kind.replace(/^season-/, '');
  const item = useSeason ? season?.id : parent;
  const tag = (useSeason ? season : media)?.[key];
  if (!Object.hasOwn(images, key) || !tag || !item || !/^[a-f0-9-]+$/i.test(item)) {
    return new Response(null, { status: 404 });
  }
  const [type, defaultWidth] = images[key];
  const requested = key === 'backdrop' && Number(new URL(request.url).searchParams.get('width'));
  const width = [320, 1280, 1920, 2560, 3840].includes(requested) ? requested : defaultWidth;
  try {
    const res = await fetchJellyfinResource(
      `/Items/${item}/Images/${type}?maxWidth=${width}&quality=94&tag=${encodeURIComponent(tag)}`,
      {
        signal: AbortSignal.timeout(6000),
      }
    );
    const mime = res.headers.get('content-type');
    if (!/^image\/(jpeg|png|webp|avif)$/i.test(mime)) return new Response(null, { status: 404 });
    return new Response(res.body, {
      headers: {
        'Content-Type': mime,
        'Cache-Control': kind === 'poster' ? 'private, max-age=300' : 'private, max-age=86400',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
