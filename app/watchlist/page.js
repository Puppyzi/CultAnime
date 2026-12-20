'use client';

import { useState } from 'react';
import Dropdown from '../../components/Dropdown';
import { FilterIcon, SortIcon } from '../../components/Icons';
import { MyLists, useList } from '../../components/MyLists';
import lists from '../../components/MyLists.module.css';
import { dubLanguages } from '../../lib/languages';
import WatchlistCard from './WatchlistCard';
import styles from './watchlist.module.css';

const sorts = ['Recent Activity', 'Updated', 'Watched', 'Added', 'Alphabetical'];
const emptyFilter = { favorites: false, language: 'All', media: 'All' };
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

function sortDate(item, sort) {
  if (sort === 'Updated') return item.updated_at;
  if (sort === 'Watched') return item.watched_at;
  if (sort === 'Added') return item.added_at;
  return [item.added_at, item.watched_at, item.updated_at].filter(Boolean).sort().at(-1);
}

function visibleItems(items, filter, sort, reverse) {
  const matches = items.filter((item) => {
    if (filter.favorites && !item.favorite) return false;
    if (filter.language === 'Subtitled' && !item.languages?.subtitles?.length) return false;
    if (filter.language === 'Dubbed' && !dubLanguages(item.languages).length) return false;
    const media = item.format === 'MOVIE' ? 'Movies' : 'Series';
    return filter.media === 'All' || filter.media === media;
  });
  return matches.sort((a, b) => {
    const direction = reverse ? -1 : 1;
    if (sort === 'Alphabetical') {
      return (
        direction * (collator.compare(a.title, b.title) || (a.episode_number || 0) - (b.episode_number || 0))
      );
    }
    const left = sortDate(a, sort);
    const right = sortDate(b, sort);
    // Entries without any viewing history stay at the end in both directions.
    if (!left || !right) return Number(Boolean(right)) - Number(Boolean(left));
    return direction * (right.localeCompare(left) || b.id - a.id);
  });
}

function Choices({ name, options, selected, onChange, hideLegend = false, disabled = false }) {
  return (
    <fieldset aria-label={name}>
      {!hideLegend && <legend>{name}</legend>}
      {options.map((option) => (
        <label key={option}>
          <input
            type="radio"
            name={name}
            value={option}
            checked={selected === option}
            disabled={disabled && selected !== option}
            onChange={() => onChange(option)}
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}

export default function WatchlistPage() {
  const list = useList('watchlist');
  const [filter, setFilter] = useState(emptyFilter);
  const [sort, setSort] = useState(sorts[0]);
  const [reverse, setReverse] = useState(false);
  const orders = sort === 'Alphabetical' ? ['A–Z', 'Z–A'] : ['Newest', 'Oldest'];
  const active = filter.favorites || filter.language !== 'All' || filter.media !== 'All';
  const items = visibleItems(list.items, filter, sort, reverse);

  function setFavorite(id, favorite) {
    list.setItems((current) => current.map((item) => (item.id === id ? { ...item, favorite } : item)));
  }

  return (
    <MyLists list={list}>
      <section aria-label="Watchlist">
        <header className={`${lists.heading} ${styles.toolbar}`}>
          <h2>{sort}</h2>
          <div className={styles.controls}>
            <Dropdown
              styles={styles}
              label={`Sort by ${sort}`}
              trigger={
                <>
                  <SortIcon />
                  {sort}
                </>
              }
            >
              <Choices name="Sort by" hideLegend options={sorts} selected={sort} onChange={setSort} />
              <Choices
                name="Sort Order"
                options={orders}
                disabled={list.items.length < 2}
                selected={orders[Number(reverse)]}
                onChange={(order) => setReverse(order === orders[1])}
              />
            </Dropdown>
            <Dropdown
              styles={styles}
              label="Filter"
              active={active}
              trigger={
                <>
                  <FilterIcon />
                  Filter
                </>
              }
            >
              <label>
                <input
                  type="checkbox"
                  checked={filter.favorites}
                  onChange={(event) => setFilter({ ...filter, favorites: event.target.checked })}
                />
                Favorites Only
              </label>
              <Choices
                name="Language"
                options={['All', 'Subtitled', 'Dubbed']}
                selected={filter.language}
                onChange={(language) => setFilter({ ...filter, language })}
              />
              <Choices
                name="Media"
                options={['All', 'Series', 'Movies']}
                selected={filter.media}
                onChange={(media) => setFilter({ ...filter, media })}
              />
            </Dropdown>
          </div>
        </header>
        {items.length ? (
          <div className={lists.grid}>
            {items.map((item) => (
              <WatchlistCard key={item.id} item={item} onFavorite={setFavorite} onRemove={list.removeItem} />
            ))}
          </div>
        ) : (
          <div className={styles.noMatches} role="status">
            <p>No saved titles match these filters.</p>
            <button type="button" className={lists.secondary} onClick={() => setFilter(emptyFilter)}>
              Clear filters
            </button>
          </div>
        )}
      </section>
    </MyLists>
  );
}
