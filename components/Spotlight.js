'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { artworkSrc, backdropSrc, seriesArt } from '../lib/artwork';
import { mediaFormatLabel } from '../lib/media-format';
import { shouldShowReleasingBadge } from '../lib/media-status';
import { ChevronIcon, DetailsIcon, FilmIcon, PauseIcon, PlayIcon, SpotlightIcon, StarIcon } from './Icons';
import { CardPoster, WatchlistButton } from './AnimeCard';
import styles from './Spotlight.module.css';

const ROTATION_MS = 10_000;

function matchesSeason(anime, episode) {
  return (anime.season_ids || [anime.id]).some((id) => String(id) === String(episode.anime_id));
}

// Lead with a highly rated wide banner, then mix in ongoing shows and recent plays.
// Small collections can still feature titles with only a poster or no artwork.
function spotlightPicks(ranked, history) {
  const wide = ranked.filter((item) => {
    const { backdrop, tmdbBackdrop } = seriesArt(item);
    return backdrop || tmdbBackdrop || artworkSrc(item.banner_image);
  });
  const airing = ranked.filter(shouldShowReleasingBadge);
  const watching = history.map((episode) => ranked.find((item) => matchesSeason(item, episode)));
  return [...new Set([wide[0], ...airing, ...watching, ...wide, ...ranked].filter(Boolean))].slice(0, 5);
}

function synopsis(description = '') {
  // Some catalog entries start with a separate season/arc index before the story.
  const lines = (description || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > 1 && /^(the )?(first|second|third|fourth|\d+\w*) season of /i.test(lines[0])) {
    lines.shift();
  }
  const story = lines.join(' ').split('(Source:')[0].trim();
  // End at a natural break when there is one in the space available.
  return story.match(/^.{90,165}[.!?…]+(?=\s|$)/u)?.[0] || story;
}

// Banners can be nearly five times as wide as they are tall. Sample contrast
// in three small regions to avoid cropping out an off-center subject.
function frameBanner(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 28;
  const context = canvas.getContext('2d');
  if (!context || image.naturalWidth < image.naturalHeight * 2) return;
  context.drawImage(image, 0, 0, 120, 28);
  let pixels;
  try {
    pixels = context.getImageData(0, 0, 120, 28).data;
  } catch {
    // An external image without CORS permission still works with the default crop.
    return;
  }
  function detail(center) {
    let score = 0;
    for (let y = 1; y < 24; y++) {
      for (let x = center - 12; x < center + 12; x++) {
        const i = (y * canvas.width + x) * 4 + 1;
        score += Math.abs(pixels[i] - pixels[i - 4]) + Math.abs(pixels[i] - pixels[i - canvas.width * 4]);
      }
    }
    return score;
  }
  const [left, middle, right] = [30, 60, 90].map(detail);
  // Prefer the right when both edges are busy so the copy doesn't cover the subject.
  if (left > Math.max(middle, right) * 1.5) image.dataset.focus = 'left';
  else if (right > middle * 1.5) image.dataset.focus = 'right';
}

function Backdrop({ anime }) {
  const [index, setIndex] = useState(0);
  const { backdrops, tmdbBackdrop, posters } = seriesArt(anime);
  const wide = [...backdrops, tmdbBackdrop, artworkSrc(anime.banner_image)].filter(Boolean);
  const cover = artworkSrc(anime.cover_image);
  const sources = [
    ...new Set([...wide, cover, ...posters].filter((src) => src && src !== '/placeholder.svg')),
  ];
  const source = sources[index];
  if (!source) return null;

  // Jellyfin resizes from the original. Avoid a second lossy encode in Next.
  const sizes = [1280, 1920, 2560, 3840];
  const responsive = backdrops.includes(source);

  return (
    <div className={`${styles.art} ${wide.includes(source) ? '' : styles.portrait}`}>
      <img
        key={source}
        className="hero-bg-image"
        src={source}
        srcSet={
          responsive ? sizes.map((width) => `${source}&width=${width} ${width}w`).join(', ') : undefined
        }
        alt=""
        loading="eager"
        fetchPriority="high"
        sizes={responsive ? '(max-width: 860px) 100vw, 70vw' : undefined}
        draggable={false}
        onLoad={(event) => frameBanner(event.currentTarget)}
        onError={() => setIndex(index + 1)}
      />
    </div>
  );
}

function SpotlightTitle({ title, sources }) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const source = sources[index];
  if (!source) return title;

  return (
    <>
      <img
        key={source}
        className={loaded ? styles.logo : 'sr-only'}
        src={source}
        alt={title}
        draggable={false}
        fetchPriority="high"
        onLoad={() => setLoaded(true)}
        onError={() => setIndex(index + 1)}
      />
      {!loaded && (
        <span className={styles.pendingTitle} aria-hidden="true">
          {title}
        </span>
      )}
    </>
  );
}

function Preview({ anime }) {
  const [failed, setFailed] = useState(false);
  const { backdrop, posters } = seriesArt(anime);
  if (backdrop && !failed) {
    return <img src={backdrop + '&width=320'} alt="" loading="lazy" onError={() => setFailed(true)} />;
  }
  if (posters.length > 1) return <CardPoster anime={anime} />;
  return backdropSrc(anime) ? (
    <CardPoster anime={{ ...anime, cover_image: backdropSrc(anime) }} />
  ) : (
    <FilmIcon />
  );
}

export default function Spotlight({ ranked, history, watchlistIds, onWatchlistChange }) {
  const picks = spotlightPicks(ranked, history);
  const [selected, setSelected] = useState(null);
  const [paused, setPaused] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [visible, setVisible] = useState(false);
  const hero = useRef(null);
  const swipe = useRef(null);
  const index = Math.max(
    0,
    picks.findIndex((item) => item.id === selected)
  );
  const anime = picks[index];
  const episode = history.find((item) => matchesSeason(anime, item));
  const watchHref = `/watch/${episode?.anime_id ?? anime.id}/${episode?.episode_number ?? anime.first_episode_number ?? 1}`;
  const format = mediaFormatLabel(anime.format);
  const count = anime.episode_count || anime.episodes_total;
  const summary = synopsis(anime.description);
  // Spotlight represents the whole series, even when its backdrop comes from a later season.
  const { logo, seasonLogo } = seriesArt(anime);
  const logos = [logo, seasonLogo].filter(Boolean);

  const rotating = picks.length > 1 && !paused && visible;
  const nextId = picks[(index + 1) % picks.length].id;

  useEffect(() => {
    let inView = false;
    const update = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(hero.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  // A manual slide change starts a fresh interval without restarting on unrelated renders.
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setSelected(nextId), ROTATION_MS);
    return () => window.clearTimeout(timer);
  }, [rotating, anime.id, nextId]);

  function step(direction) {
    setSelected(picks[(index + direction + picks.length) % picks.length].id);
  }

  function startSwipe(event) {
    if (picks.length < 2 || !event.isPrimary || event.button !== 0 || event.target.closest('a, button'))
      return;
    swipe.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function endSwipe(event) {
    if (!swipe.current || !event.isPrimary) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
  }

  return (
    <section
      ref={hero}
      className={`hero ${styles.hero}`}
      aria-label="Featured anime"
      aria-roledescription="carousel"
      onPointerDown={startSwipe}
      onPointerUp={endSwipe}
      onPointerCancel={() => {
        swipe.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          step(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <Backdrop key={anime.id} anime={anime} />
      <div className={styles.content}>
        <div className={logos.length ? styles.logoTitle : undefined}>
          <div className={styles.kicker}>
            <SpotlightIcon /> Spotlight
          </div>
          <h1
            className={anime.title.length > 22 ? styles.long : undefined}
            aria-live={rotating ? 'off' : 'polite'}
            aria-atomic="true"
          >
            <SpotlightTitle key={logos.join('|')} title={anime.title} sources={logos} />
          </h1>
        </div>
        <div className={styles.metadata}>
          {anime.rating > 0 && (
            <span className={styles.rating}>
              <StarIcon /> {anime.rating}%
            </span>
          )}
          {anime.year > 0 && <span>{anime.year}</span>}
          {format && <span>{format}</span>}
          {format !== 'Movie' && count > 0 && (
            <span>
              {count} {count === 1 ? 'Episode' : 'Episodes'}
            </span>
          )}
          {shouldShowReleasingBadge(anime) && <span className={styles.airing}>Airing</span>}
        </div>
        {anime.genres?.length > 0 && (
          <div className={styles.genres}>
            {anime.genres.slice(0, 3).map((genre) => (
              <Link key={genre} href={`/browse?genre=${encodeURIComponent(genre)}`}>
                {genre}
              </Link>
            ))}
          </div>
        )}
        {summary && <p className={styles.description}>{summary}</p>}
        <div className={styles.actions}>
          <Link href={watchHref} className={styles.watch}>
            <PlayIcon />{' '}
            {episode
              ? format === 'Movie'
                ? 'Resume'
                : `Continue EP ${episode.episode_number}`
              : 'Watch Now'}
          </Link>
          <Link href={`/anime/${anime.id}`}>
            <DetailsIcon /> Details
          </Link>
          <WatchlistButton
            anime={anime}
            inWatchlist={watchlistIds?.has(String(anime.id))}
            onWatchlistChange={onWatchlistChange}
          />
        </div>
      </div>

      {picks.length > 1 && (
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.arrow}
            onClick={() => setPaused((current) => !current)}
            aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button
            type="button"
            className={styles.arrow}
            onClick={() => step(-1)}
            aria-label="Previous feature"
          >
            <ChevronIcon direction="left" />
          </button>
          {picks.map((item) => (
            <button
              type="button"
              key={item.id}
              className={styles.preview}
              aria-current={anime.id === item.id ? 'true' : undefined}
              aria-label={`Show ${item.title}`}
              title={item.title}
              onClick={() => setSelected(item.id)}
            >
              <Preview anime={item} />
            </button>
          ))}
          <button type="button" className={styles.arrow} onClick={() => step(1)} aria-label="Next feature">
            <ChevronIcon />
          </button>
        </div>
      )}
    </section>
  );
}
