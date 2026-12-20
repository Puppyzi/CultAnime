'use client';

import Link from 'next/link';
import { CalendarIcon, PlayOutlineIcon } from './Icons';
import styles from './EpisodeCard.module.css';

export function runtime(ep) {
  const seconds = Number(ep.duration) || Number(ep.runtime_ticks) / 10000000;
  if (!(seconds > 0)) return null;
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return minutes + 'm';
  return Math.floor(minutes / 60) + 'h' + (minutes % 60 ? ' ' + (minutes % 60) + 'm' : '');
}

function dateLabel(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.valueOf())) return null;
  return date.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function episodeCode(anime, episode) {
  if (anime.season_label && !/^Season \d+$/i.test(anime.season_label)) {
    return 'E' + episode.episode_number;
  }
  const number =
    anime.season_number ?? anime.season_label?.match(/^Season (\d+)$/)?.[1] ?? episode.season_number;
  return (number == null ? '' : 'S' + number + ' ') + 'E' + episode.episode_number;
}

export function EpisodeCard({
  anime,
  episode,
  hidden = false,
  detail = false,
  variant = 'episode',
  children,
}) {
  const list = variant !== 'episode';
  const history = variant === 'history';
  const movie = list && anime.format === 'MOVIE';
  const code = episodeCode(anime, episode);
  const title = movie
    ? anime.title
    : code + ((!hidden || detail) && episode.title ? ' – ' + episode.title : '');
  const series = movie ? 'Movie' : anime.title;
  const date = dateLabel(episode.air_date);
  const duration = runtime(episode);
  const badge = episode.completed ? 'Watched' : duration;
  const revealDuration = history && Boolean(episode.completed && duration);
  const action = episode.completed ? 'Watch Again' : 'Play';
  const actionCode = movie ? '' : episode.completed ? 'E' + episode.episode_number : code;
  const label = list && !movie ? anime.title + ', ' + title : title;
  const href = `/watch/${anime.id}/${episode.episode_number}`;

  return (
    <article className={styles.card} data-detail={detail} data-list={list ? variant : undefined}>
      <Link
        className={`episode-item ${styles.link}`}
        href={href}
        prefetch={false}
        aria-label={episode.completed ? `Watch again: ${label}` : label}
      >
        <div className={styles.still}>
          {hidden ? (
            <PlayOutlineIcon />
          ) : (
            <img
              src={`/api/thumbnail/${episode.id}?width=512&height=288`}
              loading="lazy"
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          )}
          {badge && <span className={revealDuration ? styles.watched : undefined}>{badge}</span>}
          {revealDuration && <span className={styles.duration}>{duration}</span>}
        </div>
        <small>{series}</small>
        <h3>{hidden ? code : title}</h3>
        {!history && (
          <div className={styles.summary} aria-hidden={!detail}>
            <small>{series}</small>
            <strong>{title}</strong>
            {date && (
              <time dateTime={episode.air_date}>
                <CalendarIcon /> {date}
              </time>
            )}
            {(!hidden || detail) && episode.overview && <p>{episode.overview}</p>}
            <span>
              <PlayOutlineIcon /> {action} {actionCode}
            </span>
          </div>
        )}
      </Link>
      <div className={styles.foot}>{children}</div>
    </article>
  );
}

// History and saved episodes use the same flattened series/episode fields.
export function ListEpisodeCard({ item, children, detail, variant = 'list' }) {
  const anime = {
    id: item.anime_id,
    title: item.title,
    format: item.format,
    season_label: item.season_label,
  };
  const episode = { ...item, id: item.episode_id, title: item.episode_title };
  return (
    <EpisodeCard anime={anime} episode={episode} variant={variant} detail={detail}>
      {children}
    </EpisodeCard>
  );
}
