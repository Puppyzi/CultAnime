'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimeCard } from '../../components/AnimeCard';
import { ErrorState } from '../../components/Feedback';
import { useSeriesWatchlist } from '../../components/useSeriesWatchlist';
import { SearchIcon } from '../../components/Icons';
import { fetchJson } from '../../lib/client-api';

const ALL_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];
const SORTS = {
  created_at: 'Recently added',
  rating: 'Highest rated',
  title: 'Title (A–Z)',
  year: 'Release year',
};
const PAGE_SIZE = 24;

function updateFilters(changes) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries({ page: null, ...changes })) {
    if (value) url.searchParams.set(key, String(value));
    else url.searchParams.delete(key);
  }
  window.history.replaceState(null, '', url);
}

function BrowseContent() {
  const searchParams = useSearchParams();
  const { watchlistIds, updateWatchlist } = useSeriesWatchlist();
  const [anime, setAnime] = useState([]);
  const debouncedSearch = searchParams.get('q') || '';
  const [search, setSearch] = useState(debouncedSearch);
  const genre = searchParams.get('genre') || '';
  const genres = genre && !ALL_GENRES.includes(genre) ? [...ALL_GENRES, genre] : ALL_GENRES;
  const sort = Object.hasOwn(SORTS, searchParams.get('sort')) ? searchParams.get('sort') : 'created_at';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // A navbar search or browser navigation can change q while Browse is still mounted.
  useEffect(() => {
    setSearch(debouncedSearch);
  }, [debouncedSearch]);

  useEffect(() => {
    if (search.trim() === debouncedSearch) return;
    const timer = window.setTimeout(() => updateFilters({ q: search.trim() }), 300);
    return () => window.clearTimeout(timer);
  }, [search, debouncedSearch]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        group: 'series',
        sort,
        order: sort === 'title' ? 'ASC' : 'DESC',
        limit: String(PAGE_SIZE),
        page: String(page),
      });
      if (genre) params.set('genre', genre);
      if (debouncedSearch) params.set('q', debouncedSearch);

      try {
        const data = await fetchJson(`/api/anime?${params}`, { signal: controller.signal });
        setAnime(data.anime || []);
        setTotal(Number(data.total) || 0);
        setTotalPages(Math.max(1, Number(data.totalPages) || 1));
      } catch (loadError) {
        if (loadError.name !== 'AbortError') setError(loadError.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [debouncedSearch, genre, page, reloadKey, sort]);

  function changePage(nextPage) {
    updateFilters({ page: nextPage > 1 ? nextPage : null });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  return (
    <div className="browse-page">
      <div className="browse-header">
        <h1>Browse Anime</h1>
        <label className="browse-search-wrap">
          <SearchIcon />
          <span className="sr-only">Search the full anime library</span>
          <input
            className="browse-search"
            type="search"
            placeholder="Search by title..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      <div className="genre-filters" role="group" aria-label="Filter by genre">
        <button type="button" aria-pressed={!genre} onClick={() => updateFilters({ genre: '' })}>
          All
        </button>
        {genres.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={genre === item}
            onClick={() => updateFilters({ genre: genre === item ? '' : item })}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="browse-toolbar">
        <select
          aria-label="Filter by genre"
          value={genre}
          onChange={(event) => updateFilters({ genre: event.target.value })}
        >
          <option value="">All genres</option>
          {genres.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <label>
          <span>Sort by</span>
          <select
            aria-label="Sort anime"
            value={sort}
            onChange={(event) =>
              updateFilters({ sort: event.target.value === 'created_at' ? null : event.target.value })
            }
          >
            {Object.entries(SORTS).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="browse-count">
          <span role="status">{!loading && !error && `${total} title${total === 1 ? '' : 's'}`}</span>
          {(genre || search || sort !== 'created_at') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                updateFilters({ q: '', genre: '', sort: '' });
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Could not load the library"
          message={error}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      ) : loading ? (
        <div className="anime-grid" aria-label="Loading anime">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="anime-card">
              <div className="anime-card-surface">
                <div className="anime-card-image-wrap skeleton" />
                <div className="anime-card-info">
                  <div className="skeleton anime-card-skeleton-title" />
                  <div className="skeleton anime-card-skeleton-meta" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : anime.length === 0 ? (
        <div className="empty-state">
          <div className="icon">
            <SearchIcon />
          </div>
          <h3>No anime found</h3>
          <p>Try a different title or filter</p>
        </div>
      ) : (
        <>
          <div className="anime-grid">
            {anime.map((item, index) => (
              <AnimeCard
                key={item.id}
                anime={item}
                eager={index < 4}
                inWatchlist={watchlistIds?.has(String(item.id))}
                onWatchlistChange={updateWatchlist}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Browse pages">
              <button
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                className="btn btn-secondary btn-sm"
                disabled={page >= totalPages}
                onClick={() => changePage(page + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<div className="browse-page">Loading...</div>}>
      <BrowseContent />
    </Suspense>
  );
}
