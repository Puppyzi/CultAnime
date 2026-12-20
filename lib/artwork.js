export function artworkSrc(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function posterSrc(value) {
  return artworkSrc(value) || '/placeholder.svg';
}

export function backdropSrc(anime) {
  return artworkSrc(anime.banner_image) || artworkSrc(anime.cover_image);
}

function imageTags(item) {
  return {
    primary: item.ImageTags?.Primary,
    logo: item.ImageTags?.Logo,
    thumb: item.ImageTags?.Thumb,
    backdrop: item.BackdropImageTags?.[0],
  };
}

// Jellyfin seasons have their own item IDs. The TMDB ID belongs to the parent.
export function libraryMedia(item, season) {
  return {
    tmdb: item.ProviderIds?.Tmdb,
    type: item.Type === 'Movie' ? 'movie' : 'tv',
    ...imageTags(item),
    season: season && {
      id: season.Id,
      number: season.IndexNumber,
      seriesName: season.SeriesName,
      ...imageTags(season),
    },
    rating: item.OfficialRating,
  };
}

function readLibraryMedia(anime) {
  try {
    return JSON.parse(anime.library_media || '{}') || {};
  } catch {
    return {};
  }
}

export function artworkMetadata(anime) {
  const media = readLibraryMedia(anime);
  // Older imports already have the season encoded in their Jellyfin key.
  const suffix = anime.jellyfin_id?.match(/:season:(\d+)$/);
  const value = Number(suffix?.[1] ?? anime.season_number ?? media.season?.number);
  const movie = media.type === 'movie' || anime.format === 'MOVIE';
  const number = !movie && Number.isSafeInteger(value) && value > 0 ? value : null;
  const season = number && number === media.season?.number ? media.season : null;
  return { media, number, season };
}

export function seriesArt(anime) {
  const { media, number, season } = artworkMetadata(anime);
  const id = anime.latest_season_id || anime.anime_id || anime.id;
  const url = (name, tag) => tag && `/api/artwork/${id}/${name}?v=${encodeURIComponent(tag)}`;
  const cover = artworkSrc(anime.cover_image);
  const primary = url('primary', media.primary);
  const posterVersion =
    media.tmdb &&
    [media.tmdb, number && 's' + number, season?.primary || media.primary].filter(Boolean).join('-');
  const backdrops = [url('season-backdrop', season?.backdrop), url('backdrop', media.backdrop)].filter(
    Boolean
  );
  return {
    seasonNumber: number,
    thumb: url('season-thumb', season?.thumb) || (number > 1 ? null : url('thumb', media.thumb)),
    posters: [
      url('poster', posterVersion),
      url('season-primary', season?.primary),
      // A sequel's own AniList cover beats generic first-season series art.
      ...(number > 1 ? [cover, primary] : [primary, cover]),
      '/placeholder.svg',
    ].filter(Boolean),
    seasonLogo: url('season-logo', season?.logo),
    logo: url('logo', media.logo),
    backdrop: backdrops[0],
    backdrops,
    tmdbBackdrop: url('tmdb-backdrop', media.tmdb),
    contentRating: media.rating,
  };
}
