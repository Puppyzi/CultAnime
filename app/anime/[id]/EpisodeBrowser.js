'use client';

import Dropdown from '../../../components/Dropdown';
import { EpisodeCard, episodeCode } from '../../../components/EpisodeCard';
import { useEffect, useRef, useState } from 'react';
import SeasonSelector from '../../../components/SeasonSelector';
import { ChevronIcon, FilterIcon, MoreIcon, SortIcon } from '../../../components/Icons';
import Languages from '../../../components/Languages';
import { languageName } from '../../../lib/languages';
import { changeEpisode } from '../../../components/AddEpisode';
import { useToast } from '../../../components/Feedback';
import styles from './episodes.module.css';

const sortKey = 'cultanime:episode-sort';
const emptyFilter = { audio: '', subtitles: '' };

function singleSeasonTitle(anime) {
  if (/^(Season \d+|Specials)$/.test(anime.season_label)) return anime.season_label;
  const number = anime.season_number ?? anime.episodes?.[0]?.season_number ?? 1;
  return number === 0 ? 'Specials' : `Season ${number}`;
}

function TrackFilter({ languages, value, onApply }) {
  const [draft, setDraft] = useState(value);
  return (
    <form
      className={styles.filter}
      onSubmit={(event) => {
        event.preventDefault();
        onApply(draft);
      }}
    >
      <div className={styles.columns}>
        {['audio', 'subtitles'].map((kind) => (
          <fieldset key={kind}>
            <legend>{kind === 'audio' ? 'Audio' : 'Subs/CC'}</legend>
            <div>
              {languages[kind].length ? (
                languages[kind].map((code) => (
                  <label key={code}>
                    <input
                      type="radio"
                      name={kind}
                      value={code}
                      checked={draft[kind] === code}
                      onChange={() => setDraft({ ...draft, [kind]: code })}
                    />
                    {languageName(code)}
                  </label>
                ))
              ) : (
                <p>None listed</p>
              )}
            </div>
          </fieldset>
        ))}
      </div>
      <button type="submit" disabled={!draft.audio && !draft.subtitles}>
        Apply Filter
      </button>
      <button type="button" disabled={!draft.audio && !draft.subtitles} onClick={() => onApply(emptyFilter)}>
        Clear
      </button>
    </form>
  );
}

function SeasonEpisode({ anime, episode, hidden, saved, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState(false);
  const notify = useToast();
  const code = episodeCode(anime, episode);

  async function toggle() {
    setBusy(true);
    try {
      await changeEpisode(anime.id, episode.id, !saved);
      onSaved(episode.id, !saved);
      notify(saved ? 'Episode removed from Watchlist.' : 'Episode saved to Watchlist.', 'success');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EpisodeCard anime={anime} episode={episode} hidden={hidden} detail={detail}>
      <Languages languages={episode.languages} />
      <Dropdown styles={styles} label={`Options for ${code}`} trigger={<MoreIcon />} align="episode">
        {(close) => (
          <>
            <button
              type="button"
              onClick={() => {
                setDetail(!detail);
                close();
              }}
            >
              {detail ? 'Hide' : 'Show'} details
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                toggle();
                close();
              }}
            >
              {saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
            </button>
            <a href={`/api/download/${episode.id}`} download>
              Download episode
            </a>
          </>
        )}
      </Dropdown>
    </EpisodeCard>
  );
}

export default function EpisodeBrowser({ anime, seasons, selectSeason, languages, savedEpisodes, onSaved }) {
  const [sort, setSort] = useState('Oldest');
  const [filter, setFilter] = useState(emptyFilter);
  const [hidden, setHidden] = useState(false);
  const section = useRef(null);
  const multipleSeasons = seasons.length > 1;
  const index = seasons.findIndex((s) => s.id === anime.id);
  const active = Boolean(filter.audio || filter.subtitles);
  const episodes = (anime.episodes || []).filter(
    (ep) =>
      (!filter.audio || ep.languages?.audio?.includes(filter.audio)) &&
      (!filter.subtitles || ep.languages?.subtitles?.includes(filter.subtitles))
  );
  if (sort === 'Newest') episodes.reverse();

  useEffect(() => {
    if (localStorage.getItem(sortKey) === 'Newest') setSort('Newest');
    setHidden(localStorage.getItem('cultanime:hide-spoilers') === 'true');
  }, []);

  useEffect(() => setFilter(emptyFilter), [anime.id]);

  function step(offset) {
    selectSeason(seasons[index + offset].id);
    section.current.scrollIntoView({ block: 'start' });
    section.current.querySelector('.season-selector-trigger')?.focus({ preventScroll: true });
  }

  return (
    <section className={styles.browser} ref={section} aria-label="Episodes">
      <header className={styles.toolbar}>
        {multipleSeasons && (
          <SeasonSelector seasons={seasons} selectedId={anime.id} onChange={selectSeason} />
        )}
        {seasons.length === 1 && anime.format !== 'MOVIE' && (
          <h2 className={styles.seasonTitle}>{singleSeasonTitle(anime)}</h2>
        )}
        <div className={styles.tools}>
          <Dropdown
            styles={styles}
            label="Sort"
            trigger={
              <>
                <SortIcon style={{ transform: sort === 'Newest' ? 'scaleY(-1)' : undefined }} />
                {sort}
              </>
            }
          >
            {(close) =>
              ['Oldest', 'Newest'].map((order) => (
                <button
                  type="button"
                  key={order}
                  aria-pressed={sort === order}
                  onClick={() => {
                    setSort(order);
                    localStorage.setItem(sortKey, order);
                    close();
                  }}
                >
                  {order}
                </button>
              ))
            }
          </Dropdown>
          <Dropdown
            styles={styles}
            label="Filter"
            align="filter"
            active={active}
            trigger={
              <>
                <FilterIcon /> Filter
              </>
            }
            disabled={!languages.audio.length && !languages.subtitles.length}
          >
            {(close) => (
              <TrackFilter
                languages={languages}
                value={filter}
                onApply={(next) => {
                  setFilter(next);
                  close();
                }}
              />
            )}
          </Dropdown>
          <Dropdown
            styles={styles}
            label="Options"
            trigger={
              <>
                <MoreIcon /> Options
              </>
            }
          >
            {(close) => (
              <button
                type="button"
                onClick={() => {
                  setHidden(!hidden);
                  localStorage.setItem('cultanime:hide-spoilers', String(!hidden));
                  close();
                }}
              >
                {hidden ? 'Show' : 'Hide'} spoilers
              </button>
            )}
          </Dropdown>
        </div>
      </header>
      {active && (
        <div className={styles.applied}>
          <span>
            {[
              filter.audio && 'Audio: ' + languageName(filter.audio),
              filter.subtitles && 'Subs/CC: ' + languageName(filter.subtitles),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button type="button" onClick={() => setFilter(emptyFilter)}>
            Clear filters
          </button>
        </div>
      )}
      {episodes.length ? (
        <div className={styles.grid}>
          {episodes.map((ep) => (
            <SeasonEpisode
              key={ep.id + ':' + hidden}
              anime={anime}
              episode={ep}
              hidden={hidden}
              saved={savedEpisodes.has(ep.id)}
              onSaved={onSaved}
            />
          ))}
        </div>
      ) : (
        <p className={styles.empty} role="status">
          {active ? 'No episodes match these languages.' : 'No episodes linked yet.'}
        </p>
      )}
      {multipleSeasons && (
        <nav className={styles.seasonNav} aria-label="Season navigation">
          <button type="button" disabled={index <= 0} onClick={() => step(-1)}>
            <ChevronIcon direction="left" />
            Previous season
          </button>
          <button type="button" disabled={index < 0 || index >= seasons.length - 1} onClick={() => step(1)}>
            Next season
            <ChevronIcon />
          </button>
        </nav>
      )}
    </section>
  );
}
