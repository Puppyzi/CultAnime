'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ErrorState } from '../components/Feedback';
import { ChevronIcon, LibraryIcon } from '../components/Icons';
import { fetchJson } from '../lib/client-api';
import { paginateSeries } from '../lib/series-page';
import styles from './home.module.css';

function subscribeToResize(update) {
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

function libraryColumns() {
  if (window.innerWidth <= 530) return 2;
  if (window.innerWidth <= 700) return 3;
  if (window.innerWidth <= 900) return 4;
  return 5;
}

function pageNumbers(page, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, null, total];
  if (page >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, page - 1, page, page + 1, null, total];
}

function useLibraryPage(anime, total, filter, page, limit) {
  const remote = total > anime.length;
  const options = useMemo(
    () => ({ filter, page, limit, sort: 'title', order: 'ASC' }),
    [filter, page, limit]
  );
  const localPage = useMemo(() => (remote ? null : paginateSeries(anime, options)), [remote, anime, options]);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!remote) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ group: 'series', ...options });
    fetchJson(`/api/anime?${params}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ data, options });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ error, options });
      });
    return () => controller.abort();
  }, [remote, options, retry]);

  return {
    data: localPage || result?.data,
    loading: remote && result?.options !== options,
    error: result?.error,
    retry() {
      setResult(null);
      setRetry((n) => n + 1);
    },
  };
}

export default function Library({ anime, total, renderCard }) {
  const section = useRef(null);
  // Store the first title's offset so it stays on the page when the column count changes.
  const [{ filter, offset }, setView] = useState(() => {
    const saved = typeof window !== 'undefined' && window.history.state?.allAnime;
    return saved || { filter: 'All', offset: 0 };
  });
  const columns = useSyncExternalStore(subscribeToResize, libraryColumns, () => 5);
  const limit = columns * 4;
  const { data, loading, error, retry } = useLibraryPage(
    anime,
    total,
    filter,
    Math.floor(offset / limit) + 1,
    limit
  );
  const { page, totalPages, filters = [] } = data || {};

  // Only a visit from the grid should return to this spot. A fresh Home link starts at Spotlight.
  function rememberPosition(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !event.target.closest('a'))
      return;
    const allAnime = { filter, offset, scrollY: window.scrollY };
    window.history.replaceState({ ...window.history.state, allAnime }, '');
  }

  useLayoutEffect(() => {
    const { allAnime, ...state } = window.history.state || {};
    if (!data || loading || !allAnime) return;
    window.history.replaceState(state, '');
    window.scrollTo({ top: allAnime.scrollY, behavior: 'instant' });
  }, [data, loading]);

  function changePage(number, fromBottom = false) {
    if (number === page) return;
    setView({ filter, offset: (number - 1) * limit });
    if (fromBottom) {
      section.current.focus({ preventScroll: true });
      section.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }

  return (
    <section ref={section} className={styles.library} aria-label="All Anime" tabIndex={-1}>
      <div className={styles.heading}>
        <h2>
          <LibraryIcon /> All Anime
        </h2>
        <Link href="/browse">
          Browse &amp; filter <ChevronIcon />
        </Link>
      </div>
      {error && (
        <ErrorState compact title="Could not load All Anime" message={error.message} onRetry={retry} />
      )}
      {data && (
        <div className={styles.libraryToolbar}>
          <div className={styles.filters} role="group" aria-label="Filter library">
            {filters.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={filter === name}
                onClick={() => setView({ filter: name, offset: 0 })}
              >
                {name}
              </button>
            ))}
          </div>
          {totalPages > 1 && (
            <div className={styles.pager}>
              <button
                type="button"
                onClick={() => changePage(page - 1)}
                disabled={loading || page <= 1}
                aria-label="Previous All Anime page"
              >
                <ChevronIcon direction="left" />
              </button>
              <button
                type="button"
                onClick={() => changePage(page + 1)}
                disabled={loading || page >= totalPages}
                aria-label="Next All Anime page"
              >
                <ChevronIcon />
              </button>
            </div>
          )}
        </div>
      )}
      {data?.total === 0 && !loading ? (
        <p role="status">No titles match this filter.</p>
      ) : (
        <div className="sr-only" role="status">
          {loading ? 'Loading All Anime' : data && `All Anime, page ${page} of ${totalPages}`}
        </div>
      )}
      <div
        className={`anime-grid home-anime-grid ${styles.grid}`}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        aria-busy={loading}
        onClickCapture={rememberPosition}
      >
        {loading
          ? Array.from({ length: limit }, (_, i) => <div key={i} className="skeleton" />)
          : data?.anime.map(renderCard)}
      </div>
      {totalPages > 1 && (
        <nav className={styles.pageNumbers} aria-label="All Anime pages">
          {pageNumbers(page, totalPages).map((number, index) =>
            number ? (
              <button
                type="button"
                key={number}
                aria-label={`Page ${number}`}
                aria-current={number === page ? 'page' : undefined}
                disabled={loading}
                onClick={() => changePage(number, true)}
              >
                {number}
              </button>
            ) : (
              <span key={`gap-${index}`} aria-hidden="true">
                …
              </span>
            )
          )}
        </nav>
      )}
    </section>
  );
}
