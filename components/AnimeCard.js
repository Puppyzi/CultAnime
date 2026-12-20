'use client';

import { memo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { seriesArt } from '../lib/artwork';
import Languages from './Languages';
import AddEpisode from './AddEpisode';
import styles from './AnimeCard.module.css';
import { mediaFormatLabel } from '../lib/media-format';
import { mediaStatusBadgeLabel } from '../lib/media-status';
import { BookmarkIcon, PlayOutlineIcon, StarIcon } from './Icons';
import { useToast } from './Feedback';

export function CardPoster({ anime, alt = '', eager = false, ...size }) {
  const { posters } = seriesArt(anime);
  return <PosterImage key={posters.join('|')} sources={posters} alt={alt} eager={eager} {...size} />;
}

function PosterImage({ sources, alt, eager, width, height, className = 'anime-card-image' }) {
  const [index, setIndex] = useState(0);
  const src = sources[index];
  return (
    <Image
      className={className}
      src={src}
      unoptimized={
        src.startsWith('/api/artwork/') ||
        (src.startsWith('http') && !src.startsWith('https://s4.anilist.co/'))
      }
      onError={() => setIndex((i) => Math.min(i + 1, sources.length - 1))}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      width={width}
      height={height}
      fill={!width}
      sizes={width ? undefined : '(max-width: 600px) 46vw, (max-width: 1024px) 28vw, 240px'}
    />
  );
}

export function WatchlistButton({ anime, inWatchlist, onWatchlistChange, className = '', label }) {
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      await onWatchlistChange(anime.id, !inWatchlist);
    } catch (error) {
      notify(error.message || 'Could not update the Watchlist.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!onWatchlistChange) return null;
  return (
    <button
      className={`watchlist-icon-button ${className}${inWatchlist ? ' active' : ''}`}
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-label={
        label || (inWatchlist ? `Remove ${anime.title} from Watchlist` : `Add ${anime.title} to Watchlist`)
      }
      aria-pressed={inWatchlist}
      title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
    >
      <BookmarkIcon />
    </button>
  );
}

export const AnimeCard = memo(function AnimeCard({
  anime,
  inWatchlist = false,
  onWatchlistChange,
  onEpisodeSaved,
  eager,
}) {
  const href = `/anime/${anime.id}`;
  const movie = mediaFormatLabel(anime.format) === 'Movie';
  const seasons = anime.season_count || anime.season_ids?.length || 1;
  const count = anime.episode_count ?? anime.episodes_total;
  const status = mediaStatusBadgeLabel(anime);

  return (
    <div className={`anime-card ${styles.card}`}>
      <Link href={href} className="anime-card-link anime-card-image-link" aria-label={anime.title}>
        <div className="anime-card-image-wrap">
          <CardPoster anime={anime} eager={eager} />
        </div>
        <div className="anime-card-info">
          <div className="anime-card-title">{anime.title}</div>
        </div>
      </Link>
      <div className={styles.tracks}>
        <Languages languages={anime.languages} summary />
      </div>
      <div className={styles.overlay} aria-hidden="true">
        <strong>{anime.title}</strong>
        {anime.rating > 0 && (
          <div className={styles.score}>
            {(anime.rating / 20).toFixed(1)} <StarIcon />
          </div>
        )}
        <div>
          {movie ? 'Movie' : seasons + (seasons === 1 ? ' Season' : ' Seasons')}
          {status && ' · Airing'}
        </div>
        {!movie && count > 0 && (
          <div>
            {count} {count === 1 ? 'Episode' : 'Episodes'}
          </div>
        )}
        <p>{anime.description || anime.genres?.join(' · ')}</p>
      </div>
      <div className={styles.actions}>
        {count !== 0 && (
          <Link
            href={`/watch/${anime.id}/${anime.first_episode_number ?? 1}`}
            aria-label="Watch"
            title={`Watch ${anime.title}`}
          >
            <PlayOutlineIcon />
          </Link>
        )}
        <WatchlistButton anime={anime} inWatchlist={inWatchlist} onWatchlistChange={onWatchlistChange} />
        {!movie && count > 0 && onWatchlistChange && <AddEpisode anime={anime} onSaved={onEpisodeSaved} />}
      </div>
    </div>
  );
});
