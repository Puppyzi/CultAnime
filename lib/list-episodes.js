import { groupAnimeSeries } from './anime-series';
import { episodeOverviewTrust } from './episode-overview-trust';

// Only watchlist cards need artwork. History just needs the season labels.
// The first file gives us the season number and whether the season is playable.
export function listSeries(db, { artwork = false } = {}) {
  const rows = db
    .prepare(
      `
    SELECT a.id, a.anilist_id, a.jellyfin_id, a.title, a.title_english, a.title_romaji,
           ${artwork ? 'a.cover_image, a.banner_image, a.library_media,' : ''}
           a.series_relations, a.format, a.season, a.year, e.season_number,
           (e.id IS NOT NULL) AS episode_count
    FROM anime a LEFT JOIN episodes e ON e.id = (
      SELECT id FROM episodes WHERE anime_id = a.id ORDER BY episode_number LIMIT 1
    )
  `
    )
    .all();
  return groupAnimeSeries(rows);
}

// Apply the same duplicate and provider checks as the episode browser, even
// when only one episode from a particular season is in the viewer's history.
export function withListEpisodeDetails(db, items) {
  if (!items.some((item) => item.episode_id)) return items;
  const labels = new Map();
  for (const series of listSeries(db)) {
    for (const season of series.seasons) labels.set(season.id, season.season_label);
  }
  const ids = [...new Set(items.filter((row) => row.overview).map((row) => row.anime_id))];
  const siblings = new Map(ids.map((id) => [id, []]));
  if (ids.length) {
    const rows = db
      .prepare(
        `
      SELECT anime_id, episode_number, overview FROM episodes
      WHERE anime_id IN (${ids.map(() => '?').join(',')}) AND overview IS NOT NULL
    `
      )
      .all(...ids);
    for (const row of rows) siblings.get(row.anime_id).push(row);
  }
  return items.map(({ provider_ids, manual_metadata, created_at, ...row }) => {
    if (!row.episode_id) return row;
    const episode = { ...row, title: row.episode_title, provider_ids, manual_metadata, created_at };
    const { trusted } = episodeOverviewTrust(
      episode,
      { status: row.status },
      { siblingEpisodes: siblings.get(row.anime_id) }
    );
    return { ...row, season_label: labels.get(row.anime_id), overview: trusted ? row.overview : null };
  });
}
