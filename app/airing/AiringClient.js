'use client';
import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Dropdown from '../../components/Dropdown';
import {
  CalendarIcon,
  ExternalLinkIcon,
  FilterIcon,
  PlusIcon,
  SearchIcon,
  SortIcon,
  StarIcon,
} from '../../components/Icons';
import { posterSrc } from '../../lib/artwork';
import { AIRING_SORT_OPTIONS, normalizeAiringSort, sortAnime, titleForAnime } from '../../lib/airingSort';
import styles from './airing.module.css';

const SEASON_NAMES = { WINTER: 'Winter', SPRING: 'Spring', SUMMER: 'Summer', FALL: 'Fall' };
const GROUP_NAMES = { tv: 'TV Series', 'tv-short': 'TV Shorts', movie: 'Movies', leftover: 'Continuing' };
const airDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function AirTime({ episode, airingAt }) {
  // The host and the viewer may be in different time zones.
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(true), []);
  const date = new Date(airingAt * 1000);
  if (!local || !airingAt || Number.isNaN(date.getTime())) return `E${episode} up next`;
  return <time dateTime={date.toISOString()}>{`E${episode} · ${airDate.format(date)}`}</time>;
}

function Release({ anime }) {
  const next = anime.next_airing_episode;
  if (next?.episode) return <AirTime episode={next.episode} airingAt={next.airingAt} />;
  if (anime.status === 'NOT_YET_RELEASED') return 'Upcoming';
  if (anime.status === 'FINISHED') return 'Released';
  return anime.format === 'MOVIE' ? 'Movie' : 'Airing now';
}

function AiringCard({ anime }) {
  const previewId = useId();
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const title = titleForAnime(anime);
  const requestTitle = anime.request_title || anime.title_romaji || title;
  const info = [
    anime.format?.replaceAll('_', ' '),
    anime.episodes_total && `${anime.episodes_total} ${anime.episodes_total === 1 ? 'episode' : 'episodes'}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article className={styles.card}>
      <button
        type="button"
        className={styles.poster}
        aria-label={`Details for ${title}`}
        aria-expanded={expanded}
        aria-controls={previewId}
        aria-describedby={expanded ? previewId : undefined}
        onClick={() => setExpanded(!expanded)}
        onBlur={() => setExpanded(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setExpanded(false);
        }}
      >
        <img
          src={posterSrc(anime.cover_image)}
          alt=""
          loading="lazy"
          decoding="async"
          onError={(event) => {
            if (!event.currentTarget.src.endsWith('/placeholder.svg'))
              event.currentTarget.src = '/placeholder.svg';
          }}
        />
        <span id={previewId} className={styles.preview}>
          <strong>{title}</strong>
          {anime.title_romaji && anime.title_romaji !== title && <span>{anime.title_romaji}</span>}
          <span className={styles.meta}>
            {anime.rating > 0 && (
              <b>
                <StarIcon /> {anime.rating}%
              </b>
            )}
            {info}
          </span>
          {anime.studios?.[0] && <span>{anime.studios[0]}</span>}
          {anime.genres?.length > 0 && (
            <span className={styles.genres}>{anime.genres.slice(0, 4).join(' · ')}</span>
          )}
          {anime.description && <span className={styles.summary}>{anime.description}</span>}
        </span>
      </button>
      <h3>{title}</h3>
      <p className={styles.release}>
        <CalendarIcon />
        <Release anime={anime} />
      </p>
      <div className={styles.actions}>
        {pending ? (
          <>
            <Link href={`/request?q=${encodeURIComponent(requestTitle)}`} prefetch={false}>
              Confirm
            </Link>
            <button type="button" onClick={() => setPending(false)}>
              Undo
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setPending(true)}>
            <PlusIcon /> Request
          </button>
        )}
        <a href={`https://anilist.co/anime/${anime.anilist_id}`} target="_blank" rel="noreferrer">
          AniList <ExternalLinkIcon />
        </a>
      </div>
    </article>
  );
}

function Options({ options, value, onSelect, label, icon, align = 'right' }) {
  const active = options.find((option) => option.key === value);
  return (
    <Dropdown
      styles={styles}
      label={`${label} ${active.label}`}
      align={align}
      trigger={
        <>
          {icon}
          <span>{active.label}</span>
        </>
      }
    >
      {(close) =>
        options.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.key === value}
            onClick={() => {
              if (option.key !== value) onSelect(option.key);
              close();
            }}
          >
            {option.label}
          </button>
        ))
      }
    </Dropdown>
  );
}

// Keep local filters and loaded pages while changing sort order.
function changeSort(key) {
  const href = key === 'popularity' ? '/airing' : `/airing?sort=${key}`;
  window.history.pushState(null, '', href);
}

function matches(anime, query) {
  return [
    anime.title,
    anime.title_romaji,
    anime.title_english,
    anime.title_native,
    ...(anime.genres || []),
    ...(anime.studios || []),
  ].some((value) => value?.toLowerCase().includes(query));
}

export default function AiringClient({ initialGroups, initialSeason, initialYear, initialError }) {
  const [groups, setGroups] = useState(initialGroups || []);
  const [season, setSeason] = useState(initialSeason || '');
  const [year, setYear] = useState(initialYear || '');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [loadingMoreKey, setLoadingMoreKey] = useState(null);
  const [error, setError] = useState(initialError || '');
  const sortKey = normalizeAiringSort(useSearchParams().get('sort'));

  async function loadMore(group) {
    if (!group?.pageInfo?.hasNextPage || loadingMoreKey) return;

    setLoadingMoreKey(group.key);
    setError('');

    try {
      const nextPage = Number(group.pageInfo.currentPage || 1) + 1;
      const res = await fetch(`/api/airing?category=${encodeURIComponent(group.key)}&page=${nextPage}`, {
        cache: 'no-store',
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Could not load more airing anime.');
      }

      setSeason(data.season || season);
      setYear(data.year || year);
      setGroups((current) =>
        current.map((currentGroup) =>
          currentGroup.key === group.key
            ? {
                ...currentGroup,
                pageInfo: data.category?.pageInfo || data.pageInfo || null,
                anime: [...currentGroup.anime, ...(data.category?.anime || data.anime || [])],
              }
            : currentGroup
        )
      );
    } catch (loadError) {
      console.error(loadError);
      setError(loadError.message || 'Could not load more airing anime.');
    } finally {
      setLoadingMoreKey(null);
    }
  }

  const visibleGroups = useMemo(() => {
    const filter = query.trim().toLowerCase();
    return groups
      .filter((group) => category === 'all' || category === group.key)
      .map((group) => ({
        ...group,
        anime: sortAnime(filter ? group.anime.filter((item) => matches(item, filter)) : group.anime, sortKey),
      }))
      .filter((group) => group.anime.length);
  }, [groups, query, category, sortKey]);
  const categories = [
    { key: 'all', label: 'All' },
    ...groups.map((group) => ({
      key: group.key,
      label: GROUP_NAMES[group.key] || group.label,
    })),
  ];
  const count = visibleGroups.reduce((sum, group) => sum + group.anime.length, 0);
  const heading = season && year ? `${SEASON_NAMES[season] || season} ${year} Airing` : 'Airing Anime';

  return (
    <div className="browse-page">
      <header className="browse-header">
        <h1>{heading}</h1>
        <label className="browse-search-wrap">
          <SearchIcon />
          <span className="sr-only">Filter by title, genre, or studio</span>
          <input
            className="browse-search"
            type="search"
            placeholder="Filter by title, genre, or studio…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </header>
      <div className={styles.toolbar}>
        <div className={styles.categories} role="group" aria-label="Airing categories">
          {categories.map((group) => (
            <button
              key={group.key}
              type="button"
              aria-pressed={category === group.key}
              onClick={() => setCategory(group.key)}
            >
              {group.label}
            </button>
          ))}
        </div>
        <span className={styles.count} role="status">
          {count} {count === 1 ? 'title' : 'titles'}
        </span>
        <div className={styles.mobileCategory}>
          <Options
            options={categories}
            value={category}
            onSelect={setCategory}
            align="left"
            label="Airing category"
            icon={<FilterIcon />}
          />
        </div>
        <Options
          options={AIRING_SORT_OPTIONS}
          value={sortKey}
          onSelect={changeSort}
          label="Sort airing anime by"
          icon={<SortIcon />}
        />
      </div>
      {error && (
        <div className="request-alert error" role="alert">
          {error}
        </div>
      )}
      {!count && !error && (
        <div className="empty-state">
          <SearchIcon className="icon" />
          <h3>No airing anime found</h3>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {visibleGroups.map((group) => (
        <section key={group.key} className={styles.section}>
          <h2>{GROUP_NAMES[group.key] || group.label}</h2>
          <div className={styles.grid}>
            {group.anime.map((item) => (
              <AiringCard key={item.anilist_id} anime={item} />
            ))}
          </div>
          {group.pageInfo?.hasNextPage && !query.trim() && (
            <div className={styles.more}>
              <button
                className="btn btn-secondary"
                type="button"
                disabled={Boolean(loadingMoreKey)}
                onClick={() => loadMore(group)}
              >
                {loadingMoreKey === group.key
                  ? 'Loading…'
                  : `Load more ${GROUP_NAMES[group.key] || group.label}`}
              </button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
