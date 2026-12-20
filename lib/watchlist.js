import { mergeLanguages } from './languages';
import { listSeries } from './list-episodes';
import { artworkMetadata, artworkSrc } from './artwork';

// Only the art follows the newest playable season. Keep the saved ID for
// playback, details, favorites and removal, including saves made before a new season.
function watchlistArt(item, group) {
  if (item.episode_id || item.format === 'MOVIE' || !group) return {};
  const latest = group.seasons.findLast(
    (s) => s.format !== 'MOVIE' && s.format !== 'SPECIAL' && s.season_number !== 0
  );
  if (!latest) return {};
  return {
    title: group.id === item.anime_id ? group.title : item.title,
    latest_season_id: latest.id,
    season_number: artworkMetadata(latest).number,
    library_media: latest.library_media,
    cover_image: artworkSrc(latest.cover_image) || item.cover_image,
    banner_image: artworkSrc(latest.banner_image) || item.banner_image,
  };
}

function playbackDetails(episodes) {
  // The rows are in viewing order across downloaded seasons, including gaps.
  let latest;
  let updated;
  for (const episode of episodes) {
    if (episode.created_at && (!updated || episode.created_at > updated)) updated = episode.created_at;
    if (
      episode.watched_at &&
      (!latest ||
        episode.watched_at > latest.watched_at ||
        (episode.watched_at === latest.watched_at && episode.history_id > latest.history_id))
    ) {
      latest = episode;
    }
  }
  const next = latest?.completed
    ? episodes.slice(episodes.indexOf(latest) + 1).find((ep) => !ep.completed)
    : latest;
  const target = next || episodes.find((ep) => !ep.completed) || episodes[0];
  const playback = {
    id: target.id,
    anime_id: target.anime_id,
    episode_number: target.episode_number,
    season_number: target.season_number,
    duration: target.duration,
    runtime_ticks: target.runtime_ticks,
    completed: Boolean(target.completed),
    progress: target.progress || 0,
  };
  return {
    playback,
    watched_at: latest?.watched_at,
    updated_at: updated,
    languages: mergeLanguages(
      [...new Set(episodes.map((ep) => ep.languages))].filter(Boolean).map((value) => JSON.parse(value))
    ),
  };
}

export function readWatchlistCards(db, sessionId) {
  const items = db
    .prepare(
      `
    SELECT w.id, w.anime_id, w.episode_id, w.added_at, w.favorite,
           a.title, a.format, a.banner_image, a.cover_image, a.library_media, a.updated_at,
           e.episode_number, e.season_number, e.title AS episode_title
    FROM watchlist w
    JOIN anime a ON a.id = w.anime_id
    LEFT JOIN episodes e ON e.id = w.episode_id
    WHERE w.session_id = ?
    ORDER BY w.added_at DESC, w.id DESC
  `
    )
    .all(sessionId);
  if (!items.length) return [];
  // Only whole series span seasons. Movies and saved episodes stay pinned.
  const titles = items.filter((item) => !item.episode_id);
  const groups = titles.some((item) => item.format !== 'MOVIE') ? listSeries(db, { artwork: true }) : [];
  const groupById = new Map();
  for (const group of groups) {
    for (const id of group.season_ids) groupById.set(id, group);
  }
  const seasonIds = (item) => {
    const group = groupById.get(item.anime_id);
    return item.format !== 'MOVIE' && group?.id === item.anime_id ? group.season_ids : [item.anime_id];
  };
  const ids = [...new Set(titles.flatMap(seasonIds))];
  const rows = db
    .prepare(
      `
    SELECT e.id, e.anime_id, e.episode_number, e.season_number, e.runtime_ticks, e.created_at, e.languages,
           COALESCE(NULLIF(h.duration, 0), e.duration) AS duration,
           h.id AS history_id, h.progress, h.completed, h.updated_at AS watched_at
    FROM episodes e
    LEFT JOIN watch_history h ON h.episode_id = e.id AND h.session_id = ?
    WHERE e.anime_id IN (SELECT value FROM json_each(?))
       OR e.id IN (SELECT episode_id FROM watchlist WHERE session_id = ? AND episode_id IS NOT NULL)
    ORDER BY e.anime_id, e.episode_number
  `
    )
    .all(sessionId, JSON.stringify(ids), sessionId);

  const bySeason = new Map(ids.map((id) => [id, []]));
  const byId = new Map();
  for (const row of rows) {
    bySeason.get(row.anime_id)?.push(row);
    byId.set(row.id, row);
  }

  return items.map((item) => {
    const episodes = item.episode_id
      ? [byId.get(item.episode_id)].filter(Boolean)
      : seasonIds(item).flatMap((id) => bySeason.get(id));
    const details = episodes.length ? playbackDetails(episodes) : {};
    return {
      ...item,
      ...watchlistArt(item, groupById.get(item.anime_id)),
      ...details,
      favorite: Boolean(item.favorite),
      updated_at: details.updated_at || item.updated_at,
    };
  });
}
