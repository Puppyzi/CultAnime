'use client';
import { Suspense, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ErrorState, useToast } from '../../../components/Feedback';
import { fetchJson } from '../../../lib/client-api';
import { backdropSrc, posterSrc } from '../../../lib/artwork';
import { CalendarIcon, PlayIcon, StarIcon } from '../../../components/Icons';

import SeasonSelector from '../../../components/SeasonSelector';

const TICKS_PER_SECOND = 10000000;
const EPISODE_SORT_STORAGE_KEY = 'cultanime:episode-sort';
const EPISODE_SORT_OPTIONS = ['Oldest', 'Newest'];

function formatAirDate(value) {
  if (!value) return null;

  const normalizedValue = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00`
    : value;
  const date = new Date(normalizedValue);
  if (Number.isNaN(date.valueOf())) return null;

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function formatRuntime(ep) {
  const seconds = ep.duration || (ep.runtime_ticks ? Math.round(Number(ep.runtime_ticks) / TICKS_PER_SECOND) : null);
  if (!seconds || !Number.isFinite(seconds)) return null;

  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes}m`;
}

function EpisodeMetadata({ episode }) {
  const date = formatAirDate(episode.air_date);
  const runtime = formatRuntime(episode);
  if (!date && !runtime) return null;

  return (
    <span className="episode-meta">
      {date && (
        <span className="episode-air-date">
          <CalendarIcon />
          <time dateTime={episode.air_date}>{date}</time>
        </span>
      )}
      {date && runtime && ' | '}
      {runtime}
    </span>
  );
}

function episodeTotalFor(anime) {
  const metadataTotal = Number(anime?.episodes_total) || 0;
  const maxEpisodeNumber = Math.max(
    0,
    ...(anime?.episodes || []).map(episode => Number(episode.episode_number) || 0)
  );
  const availableCount = anime?.episodes?.length || 0;
  const total = Math.max(metadataTotal, maxEpisodeNumber, availableCount);

  return total > 0 ? total : null;
}

function episodeThumbnailUrl(ep, width = 320, height = 180) {
  return `/api/thumbnail/${ep.id}?width=${width}&height=${height}`;
}

function EpisodeSortDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = event => !dropdownRef.current?.contains(event.target) && setOpen(false);
    const closeOnEscape = event => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function selectSort(nextValue) {
    onChange(nextValue);
    setOpen(false);
  }

  function handleTriggerKeyDown(event) {
    if (event.key === 'Escape') setOpen(false);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleOptionKeyDown(event, option) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectSort(option);
    }
  }

  return (
    <div className='dropdown-container' ref={dropdownRef}>
      <div
        role='button'
        className='dropdown-trigger'
        aria-label='Sort'
        aria-haspopup='listbox'
        aria-expanded={open}
        tabIndex={0}
        onClick={() => setOpen(current => !current)}
        onKeyDown={handleTriggerKeyDown}
      >
        <svg className={'sort-icon' + (value === 'Newest' ? ' base-svg--is-flip' : '')} xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' width='24' height='24' aria-hidden='true'>
          <path d='M5 4v16m0 0-3-3m3 3 3-3M11 6h10M11 12h7M11 18h4' />
        </svg>
        <span className='current-selection'>{value}</span>
      </div>
      {open && (
        <div className='dropdown-content' role='listbox'>
          <div className='mobile-header'>
            <h4>Sort</h4>
            <button type='button' className='close-btn' onClick={() => setOpen(false)} aria-label='Close sort menu'>&times;</button>
          </div>
          <div className='scrollable-content'>
            <div className='options-list'>
              {EPISODE_SORT_OPTIONS.map(option => (
                <div key={option} role='option' aria-selected={value === option} tabIndex={0} className={'option' + (value === option ? ' active' : '')} onClick={() => selectSort(option)} onKeyDown={event => handleOptionKeyDown(event, option)}>
                  <span>{option}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return 'Size unavailable';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = size;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = unitIndex === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}

function SeriesDownloadConfirm({ animeId }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [metadata, setMetadata] = useState(null);
  const [error, setError] = useState('');
  const confirmRef = useRef(null);
  const requestRunRef = useRef(0);
  const downloadHref = `/api/download-series/${animeId}`;
  const hasConfirmedSize = Number.isFinite(Number(metadata?.totalSizeBytes)) && Number(metadata.totalSizeBytes) > 0;

  useEffect(() => {
    requestRunRef.current += 1;
    setOpen(false);
    setLoading(false);
    setMetadata(null);
    setError('');
  }, [animeId]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event) {
      if (!confirmRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function loadSeriesMetadata() {
    const runId = requestRunRef.current + 1;
    requestRunRef.current = runId;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${downloadHref}?metadata=1`, { cache: 'no-store' });
      const data = await res.json();

      if (requestRunRef.current !== runId) return;

      if (!res.ok) {
        throw new Error(data.error || 'Could not check download size');
      }

      if (String(data.animeId) !== String(animeId)) {
        throw new Error('The download size did not match this anime');
      }

      if (!Number.isFinite(Number(data.totalSizeBytes)) || Number(data.totalSizeBytes) <= 0) {
        throw new Error('Could not confirm this series file size');
      }

      setMetadata(data);
    } catch (loadError) {
      if (requestRunRef.current !== runId) return;

      console.error('Series download metadata failed:', loadError);
      setMetadata(null);
      setError(loadError.message || 'Could not check download size');
    } finally {
      if (requestRunRef.current === runId) {
        setLoading(false);
      }
    }
  }

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen && (!metadata || String(metadata.animeId) !== String(animeId) || error)) {
      loadSeriesMetadata();
    }
  }

  return (
    <div className={`series-download-confirm${open ? ' open' : ''}`} ref={confirmRef}>
      <button
        type="button"
        className="btn btn-secondary series-download-button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        Download All
      </button>
      {open && (
        <div className="series-download-popover" role="dialog" aria-label="Confirm series download">
          <div className="download-confirm-label">Total size</div>
          {loading ? (
            <div className="download-confirm-size muted">Checking...</div>
          ) : error ? (
            <div className="download-confirm-error">{error}</div>
          ) : (
            <>
              <div className="download-confirm-size">{formatBytes(metadata?.totalSizeBytes)}</div>
              <div className="series-download-meta">
                {metadata?.episodeCount || 0} episodes ZIP
              </div>
              {metadata?.filename && (
                <div className="download-confirm-filename" title={metadata.filename}>
                  {metadata.filename}
                </div>
              )}
            </>
          )}
          <div className="download-confirm-actions">
            {error ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadSeriesMetadata}
              >
                Retry
              </button>
            ) : (
              <a
                href={downloadHref}
                className={`btn btn-primary btn-sm${hasConfirmedSize ? '' : ' disabled'}`}
                aria-disabled={!hasConfirmedSize}
                onClick={(event) => {
                  if (!hasConfirmedSize) {
                    event.preventDefault();
                    return;
                  }
                  setOpen(false);
                }}
              >
                Download ZIP
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AnimeDetailContent() {
  const { id } = useParams();
  const notify = useToast();
  const searchParams = useSearchParams();
  const [data, setData] = useState(null);
  const [watchlistIds, setWatchlistIds] = useState(() => new Set());
  const selectedId = searchParams.get('season');
  const anime = data?.seasons?.find(season => String(season.id) === selectedId)
    || data?.seasons?.find(season => String(season.id) === String(id)) || data;
  const inWatchlist = watchlistIds.has(anime?.id);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [watchlistBusy, setWatchlistBusy] = useState(false);
  const [episodeSort, setEpisodeSort] = useState('Oldest');
  const watchlistActionRef = useRef(false);
  const watchlistRequestIdRef = useRef(0);
  useEffect(() => {
    const savedSort = window.localStorage.getItem(EPISODE_SORT_STORAGE_KEY);
    if (EPISODE_SORT_OPTIONS.includes(savedSort)) {
      setEpisodeSort(savedSort);
    }
  }, []);


  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const data = await fetchJson(`/api/anime/${id}?include=seasons`, { signal: controller.signal });
        setData(data);

        const wlData = await fetchJson('/api/watchlist', { signal: controller.signal });
        setWatchlistIds(new Set((wlData.watchlist || []).filter(w => !w.episode_id).map(w => w.anime_id)));
      } catch (error) {
        if (error.name !== 'AbortError') setLoadError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [id, reloadKey]);

  useEffect(() => {
    watchlistRequestIdRef.current += 1;
    watchlistActionRef.current = false;
    setWatchlistBusy(false);
  }, [anime?.id]);

  function selectSeason(seasonId) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('season', String(seasonId));
    window.history.pushState(null, '', '?' + params.toString());
  }

  function updateEpisodeSort(nextSort) {
    if (!EPISODE_SORT_OPTIONS.includes(nextSort)) return;

    setEpisodeSort(nextSort);
    window.localStorage.setItem(EPISODE_SORT_STORAGE_KEY, nextSort);
  }

  async function toggleWatchlist() {
    if (watchlistActionRef.current) return;

    const action = inWatchlist ? 'remove' : 'add';
    const animeId = anime.id;
    const requestId = watchlistRequestIdRef.current + 1;
    watchlistRequestIdRef.current = requestId;
    watchlistActionRef.current = true;
    setWatchlistBusy(true);

    try {
      await fetchJson('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anime_id: animeId, action }),
      });
      if (watchlistRequestIdRef.current !== requestId) return;

      setWatchlistIds(current => {
        const next = new Set(current);
        if (action === 'add') next.add(animeId); else next.delete(animeId);
        return next;
      });
      notify(action === 'add' ? 'Added to Watchlist.' : 'Removed from Watchlist.', 'success');
    } catch (error) {
      if (watchlistRequestIdRef.current === requestId) {
        notify(error.message, 'error');
      }
    } finally {
      if (watchlistRequestIdRef.current === requestId) {
        watchlistActionRef.current = false;
        setWatchlistBusy(false);
      }
    }
  }

  if (loading) {
    return (
      <div>
        <div className="anime-detail-banner"><div style={{ height: '400px', background: 'var(--bg-secondary)' }} /></div>
        <div className="anime-detail-content">
          <div className="skeleton" style={{ width: '250px', height: '375px' }} />
          <div><div className="skeleton" style={{ width: '300px', height: '40px', marginBottom: '1rem' }} /></div>
        </div>
      </div>
    );
  }

  if (loadError) return <ErrorState title="Could not load this anime" message={loadError} onRetry={() => setReloadKey(key => key + 1)} />;

  if (!anime) return <div className="empty-state"><h3>Anime not found</h3></div>;

  const episodeTotal = episodeTotalFor(anime);
  const backdrop = backdropSrc(anime);
  const displayedEpisodes = episodeSort === 'Newest'
    ? [...(anime.episodes || [])].reverse()
    : anime.episodes || [];

  return (
    <div>
      <div className="anime-detail-banner">
        {backdrop && (
          <div className="anime-detail-banner-bg" style={{ backgroundImage: `url("${backdrop}")` }} />
        )}
        <div className="anime-detail-banner-gradient" />
      </div>

      <div className="anime-detail-content">
        <div>
          <img className="anime-detail-cover" src={posterSrc(anime.cover_image)} alt={anime.title} />
          <div className="anime-detail-actions">
            {anime.episodes?.length > 0 && (
              <Link href={`/watch/${anime.id}/${anime.episodes[0].episode_number}`} className="btn btn-primary" style={{ justifyContent: 'center' }}>
                <PlayIcon /> Start Watching
              </Link>
            )}
            <button
              type="button"
              onClick={toggleWatchlist}
              className="btn btn-secondary watchlist-button"
              style={{ justifyContent: 'center' }}
              disabled={watchlistBusy}
              aria-busy={watchlistBusy}
            >
              {watchlistBusy ? 'Updating...' : inWatchlist ? '✓ In Watchlist' : '+ Add to Watchlist'}
            </button>
            {anime.episodes?.length > 0 && (
              <SeriesDownloadConfirm key={anime.id} animeId={anime.id} />
            )}
          </div>
        </div>

        <div className="anime-detail-info">
          <h1>{anime.title}</h1>
          {anime.title_romaji && anime.title_romaji !== anime.title && (
            <p className="romaji">{anime.title_romaji}</p>
          )}
          
          <div className="anime-detail-stats">
            {anime.rating && <span className="stat-badge rating"><StarIcon /> {anime.rating}%</span>}
            {anime.status && <span className="stat-badge">{anime.status}</span>}
            {anime.year && <span className="stat-badge">{anime.year}</span>}
            {anime.format && <span className="stat-badge">{anime.format}</span>}
            {episodeTotal && <span className="stat-badge">{episodeTotal} Episodes</span>}
          </div>

          <div className="genre-tags">
            {anime.genres?.map(g => <span key={g} className="genre-tag">{g}</span>)}
          </div>

          <p className="anime-detail-description">{anime.description}</p>

          {data.seasons?.length > 0 && (
            <SeasonSelector seasons={data.seasons} selectedId={anime.id} onChange={selectSeason} />
          )}

          {anime.episodes?.length > 0 && (
            <div className="episode-list">
              <div className='episode-list-header'>
                <h2>Episodes ({anime.episodes.length})</h2>
                <EpisodeSortDropdown value={episodeSort} onChange={updateEpisodeSort} />
              </div>
              <div className="episode-grid">
                {displayedEpisodes.map(ep => {
                  return (
                    <Link key={ep.id} href={`/watch/${anime.id}/${ep.episode_number}`} className="episode-item episode-detail-item">
                      <img
                        className="episode-thumbnail"
                        src={episodeThumbnailUrl(ep)}
                        alt=""
                        loading="lazy"
                      />
                      <span className="episode-number">{ep.episode_number}</span>
                      <span className="episode-copy episode-detail-copy">
                        <span className="episode-title">{ep.title || `Episode ${ep.episode_number}`}</span>
                        <EpisodeMetadata episode={ep} />
                        {ep.overview && <span className="episode-overview">{ep.overview}</span>}
                      </span>
                      <span className='episode-play-icon'><PlayIcon /></span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {(!anime.episodes || anime.episodes.length === 0) && (
            <div className="empty-state">
              <h3>No episodes linked yet</h3>
              <p>Go to the <Link href="/admin" style={{ color: 'var(--accent)' }}>Admin Panel</Link> to add episodes.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AnimeDetailPage() {
  return <Suspense fallback={<div className="empty-state">Loading anime…</div>}><AnimeDetailContent /></Suspense>;
}
