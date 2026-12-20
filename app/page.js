'use client';
import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { mediaFormatLabel } from '../lib/media-format';
import { shouldShowReleasingBadge } from '../lib/media-status';
import ScrollRow from '../components/ScrollRow';
import Spotlight from '../components/Spotlight';
import { useSeriesWatchlist } from '../components/useSeriesWatchlist';
import { AnimeCard, CardPoster } from '../components/AnimeCard';
import ContinueWatchingCard from './ContinueWatchingCard';
import { ChevronIcon, FilmIcon, FlameIcon, LibraryIcon, StarIcon } from '../components/Icons';
import { ErrorState, useToast } from '../components/Feedback';
import { fetchJson } from '../lib/client-api';
import styles from './home.module.css';

function Shelf({ title, episodes = false, children }) {
  const row = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const node = row.current;
    function measure() {
      const start = node.scrollLeft < 2;
      const end = node.scrollLeft + node.clientWidth >= node.scrollWidth - 2;
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    }

    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener('scroll', measure);
    return () => {
      observer.disconnect();
      node.removeEventListener('scroll', measure);
    };
  }, [children.length]);

  function scroll(direction) {
    const node = row.current;
    const step = node.children[1].offsetLeft - node.children[0].offsetLeft;
    const page = Math.max(1, Math.round(node.clientWidth / step));
    node.scrollBy({ left: direction * step * page, behavior: 'auto' });
  }

  return (
    <section className={styles.shelf} aria-label={title}>
      <div className={styles.heading}>
        <h2>{title}</h2>
        {!episodes && (
          <Link href="/browse">
            View all <ChevronIcon />
          </Link>
        )}
        {(!edges.start || !edges.end) && children.length > 1 && (
          <div className={styles.pager}>
            <button
              type="button"
              onClick={() => scroll(-1)}
              disabled={edges.start}
              aria-label={`Previous ${title}`}
            >
              <ChevronIcon direction="left" />
            </button>
            <button type="button" onClick={() => scroll(1)} disabled={edges.end} aria-label={`Next ${title}`}>
              <ChevronIcon />
            </button>
          </div>
        )}
        {episodes && (
          <Link className={styles.viewHistory} href="/history">
            View History <ChevronIcon />
          </Link>
        )}
      </div>
      <ScrollRow ref={row} className={episodes ? `${styles.row} ${styles.episodes}` : styles.row}>
        {children}
      </ScrollRow>
    </section>
  );
}

function TopAnime({ ranked }) {
  return (
    <aside aria-label="Top Anime">
      <div className={styles.heading}>
        <h2>
          <FlameIcon /> Top Anime
        </h2>
        <Link href="/browse?sort=rating">
          View all <ChevronIcon />
        </Link>
      </div>
      <ScrollRow className={styles.ranking}>
        {ranked.slice(0, 10).map((item, index) => (
          <Link key={item.id} href={`/anime/${item.id}`} className={styles.rankedTitle}>
            <span className={styles.rank}>{String(index + 1).padStart(2, '0')}</span>
            <CardPoster anime={item} width={50} height={75} />
            <div>
              <h3>{item.title}</h3>
              <p>
                {item.rating > 0 && (
                  <span>
                    <StarIcon /> {item.rating}%
                  </span>
                )}
                {[mediaFormatLabel(item.format), item.year].filter(Boolean).join(' · ')}
              </p>
            </div>
          </Link>
        ))}
      </ScrollRow>
    </aside>
  );
}

const FILTERS = {
  All: () => true,
  Series: (item) => item.format !== 'MOVIE',
  Movies: (item) => item.format === 'MOVIE',
  Airing: shouldShowReleasingBadge,
};

function Library({ anime, renderCard }) {
  const [filter, setFilter] = useState('All');
  const titles = useMemo(() => [...anime].sort((a, b) => a.title.localeCompare(b.title)), [anime]);

  return (
    <section className={styles.library} aria-label="All Anime">
      <div className={styles.heading}>
        <h2>
          <LibraryIcon /> All Anime
        </h2>
        <Link href="/browse">
          Browse &amp; filter <ChevronIcon />
        </Link>
      </div>
      <div className={styles.filters} role="group" aria-label="Filter library">
        {Object.entries(FILTERS).map(
          ([name, match]) =>
            titles.some(match) && (
              <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>
                {name}
              </button>
            )
        )}
      </div>
      <div className={`anime-grid home-anime-grid ${styles.grid}`}>
        {titles.filter(FILTERS[filter]).map(renderCard)}
      </div>
    </section>
  );
}

export default function HomePage() {
  const notify = useToast();
  const [anime, setAnime] = useState([]);
  const [history, setHistory] = useState([]);
  const { watchlistIds, updateWatchlist } = useSeriesWatchlist();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [animeData, historyData] = await Promise.all([
          fetchJson('/api/anime?group=series&sort=created_at&order=DESC&limit=100', {
            signal: controller.signal,
          }),
          fetchJson('/api/history', { signal: controller.signal }).catch((error) => {
            if (error.name === 'AbortError') throw error;
            notify('Continue Watching could not be loaded.', 'error');
            return { history: [] };
          }),
        ]);
        setAnime(animeData.anime || []);
        setHistory(historyData.history || []);
      } catch (loadError) {
        if (loadError.name !== 'AbortError') setError(loadError.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [notify, reloadKey]);

  const ranked = useMemo(() => [...anime].sort((a, b) => (b.rating || 0) - (a.rating || 0)), [anime]);

  function dismissEpisode(episodeId) {
    setHistory((current) => current.filter((item) => item.episode_id !== episodeId));
  }

  if (loading) {
    return (
      <div className={styles.loading} role="status">
        <span className="sr-only">Loading your library</span>
        <div className={styles.loadingHero}>
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
        <div className={styles.row}>
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load your library"
        message={error}
        onRetry={() => setReloadKey((key) => key + 1)}
      />
    );
  }

  if (anime.length === 0) {
    return (
      <section className={styles.empty}>
        <FilmIcon />
        <h1>No anime yet</h1>
        <p>Request a show or add titles from your media server.</p>
        <div>
          <Link href="/request" className="btn btn-primary">
            Request anime
          </Link>
          <Link href="/admin" className="btn btn-secondary">
            Admin Panel
          </Link>
        </div>
      </section>
    );
  }

  function renderCard(item) {
    return (
      <AnimeCard
        key={item.id}
        anime={item}
        inWatchlist={watchlistIds?.has(String(item.id))}
        onWatchlistChange={updateWatchlist}
      />
    );
  }

  return (
    <>
      <Spotlight
        ranked={ranked}
        history={history}
        watchlistIds={watchlistIds}
        onWatchlistChange={updateWatchlist}
      />
      <div className={styles.home}>
        {history.length > 0 && (
          <Shelf title="Continue Watching" episodes>
            {history.map((item) => (
              <ContinueWatchingCard key={item.id} item={item} onDismiss={dismissEpisode} />
            ))}
          </Shelf>
        )}
        <Shelf title="Recently Added">{anime.slice(0, 12).map(renderCard)}</Shelf>
        <div className={styles.collection}>
          <Library anime={anime} renderCard={renderCard} />
          <TopAnime ranked={ranked} />
        </div>
      </div>
    </>
  );
}
