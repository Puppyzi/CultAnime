'use client';
import { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ErrorState } from '../../../components/Feedback';
import { fetchJson } from '../../../lib/client-api';
import { backdropSrc, posterSrc, seriesArt } from '../../../lib/artwork';
import { mergeLanguages } from '../../../lib/languages';
import { mediaFormatLabel } from '../../../lib/media-format';
import DownloadConfirm from '../../../components/DownloadConfirm';
import { PlayOutlineIcon, StarIcon } from '../../../components/Icons';
import { WatchlistButton } from '../../../components/AnimeCard';
import { useSeriesWatchlist } from '../../../components/useSeriesWatchlist';
import Languages, { languageList } from '../../../components/Languages';
import AddEpisode from '../../../components/AddEpisode';
import { episodeCode } from '../../../components/EpisodeCard';
import EpisodeBrowser from './EpisodeBrowser';
import styles from './series.module.css';

function Genres({ genres }) {
  return genres?.map((genre, index) => (
    <span key={genre}>
      {index > 0 && ', '}
      <Link href={`/browse?genre=${encodeURIComponent(genre)}`}>{genre}</Link>
    </span>
  ));
}

function SeriesHero({ anime, languages, watchlistIds, updateWatchlist, markEpisode }) {
  const [expanded, setExpanded] = useState(false);
  const [failedLogo, setFailedLogo] = useState(false);
  const [backdropIndex, setBackdropIndex] = useState(0);
  const art = seriesArt(anime);
  const logo = art.logo && !failedLogo;
  const backdrop = art.backdrops[backdropIndex];
  // A CSS background would paint underneath a still-loading Jellyfin image.
  const fallback = !backdrop && backdropSrc(anime);
  const first = anime.episodes?.[0];
  const movie = anime.format === 'MOVIE';
  const saved = watchlistIds?.has(String(anime.id));
  const score = anime.rating / 20;

  return (
    <>
      <header className={styles.hero}>
        {(backdrop || fallback) && (
          <div
            className={`anime-detail-banner-bg ${styles.background}`}
            style={fallback ? { backgroundImage: `url("${fallback}")` } : undefined}
          >
            {backdrop && (
              <img
                key={backdrop}
                src={backdrop}
                alt=""
                fetchPriority="high"
                onError={() => setBackdropIndex(backdropIndex + 1)}
              />
            )}
          </div>
        )}
        {first && <DownloadConfirm series id={anime.id} />}
        <h1 className={styles.title} data-long={anime.title.length > 28}>
          {logo ? <img src={art.logo} alt={anime.title} onError={() => setFailedLogo(true)} /> : anime.title}
        </h1>
        <div className={styles.metadata}>
          {logo && anime.season_number > 1 && <b>Season {anime.season_number}</b>}
          {art.contentRating && <span className={styles.cert}>{art.contentRating}</span>}
          <Languages languages={languages} summary />
          <div>
            <Genres genres={anime.genres} />
          </div>
        </div>
        {score > 0 && (
          <div className={styles.rating}>
            <span aria-hidden="true">
              {Array.from({ length: 5 }, (_, i) => (
                <StarIcon key={i} style={{ opacity: i < Math.round(score) ? 1 : 0.35 }} />
              ))}
            </span>
            Average Rating: {score.toFixed(1)} / 5
          </div>
        )}
        <div className={styles.actions}>
          {first && (
            <Link href={`/watch/${anime.id}/${first.episode_number}`}>
              <PlayOutlineIcon /> Start Watching {!movie && episodeCode(anime, first)}
            </Link>
          )}
          <WatchlistButton
            anime={anime}
            inWatchlist={saved}
            onWatchlistChange={updateWatchlist}
            label={saved ? '✓ In Watchlist' : '+ Add to Watchlist'}
          />
          {first && !movie && updateWatchlist && <AddEpisode anime={anime} onSaved={markEpisode} />}
        </div>
      </header>

      <div className={styles.details} data-expanded={expanded}>
        <div>
          <p className="anime-detail-description">
            {expanded
              ? anime.description
              : anime.description?.split('(Source:')[0].replace(/\s+/g, ' ').trim()}
          </p>
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Fewer details' : 'More details'}
          </button>
        </div>
        <div className={styles.facts}>
          {!logo && (
            <img
              className="anime-detail-cover"
              src={posterSrc(anime.cover_image)}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
          <div>
            {languages.audio.length > 0 && (
              <p>
                <b>Audio:</b> {languageList(languages.audio)}
              </p>
            )}
            {languages.subtitles.length > 0 && (
              <p>
                <b>Subtitles:</b> {languageList(languages.subtitles)}
              </p>
            )}
            {anime.genres?.length > 0 && (
              <p>
                <b>Genres:</b> <Genres genres={anime.genres} />
              </p>
            )}
            {expanded && anime.studios?.length > 0 && (
              <p>
                <b>Studio:</b> {anime.studios.join(', ')}
              </p>
            )}
            {expanded && anime.title_romaji && anime.title_romaji !== anime.title && (
              <p>
                <b>Romaji:</b> {anime.title_romaji}
              </p>
            )}
            <p>
              {[
                anime.year,
                mediaFormatLabel(anime.format),
                anime.status
                  ?.replaceAll('_', ' ')
                  .toLowerCase()
                  .replace(/^./, (c) => c.toUpperCase()),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

function AnimeDetailContent() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const [data, setData] = useState(null);
  const watchlist = useSeriesWatchlist();
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    setData(null);
    fetchJson(`/api/anime/${id}?include=seasons`, { signal: controller.signal })
      .then(setData)
      .catch((error) => {
        if (error.name !== 'AbortError') setLoadError(error.message);
      });
    return () => controller.abort();
  }, [id, reloadKey]);

  function selectSeason(seasonId) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('season', String(seasonId));
    window.history.pushState(null, '', '?' + params.toString());
  }

  if (loadError)
    return (
      <ErrorState
        title="Could not load this anime"
        message={loadError}
        onRetry={() => setReloadKey((key) => key + 1)}
      />
    );
  if (!data)
    return (
      <div className={`${styles.hero} skeleton`} role="status">
        <span className="sr-only">Loading anime…</span>
      </div>
    );

  const seasons = data.seasons || [];
  const anime =
    seasons.find((season) => String(season.id) === searchParams.get('season')) ||
    seasons.find((season) => String(season.id) === String(id)) ||
    data;
  const languages = mergeLanguages((anime.episodes || []).map((ep) => ep.languages));

  return (
    <div className={styles.page}>
      <SeriesHero key={anime.id} anime={anime} languages={languages} {...watchlist} />
      <EpisodeBrowser
        anime={anime}
        languages={languages}
        seasons={seasons}
        selectSeason={selectSeason}
        savedEpisodes={watchlist.savedEpisodes}
        onSaved={watchlist.markEpisode}
      />
      {!anime.episodes?.length && (
        <div className="empty-state">
          <p>
            Go to the{' '}
            <Link href="/admin" style={{ color: 'var(--accent)' }}>
              Admin Panel
            </Link>{' '}
            to add episodes.
          </p>
        </div>
      )}
    </div>
  );
}

export default function AnimeDetailPage() {
  return (
    <Suspense fallback={<div className="empty-state">Loading anime…</div>}>
      <AnimeDetailContent />
    </Suspense>
  );
}
