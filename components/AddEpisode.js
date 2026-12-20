'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchJson } from '../lib/client-api';
import { CloseIcon, PlusIcon } from './Icons';
import { useToast } from './Feedback';
import styles from './AddEpisode.module.css';

export function changeEpisode(animeId, episodeId, add) {
  return fetchJson('/api/watchlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ anime_id: animeId, episode_id: episodeId, action: add ? 'add' : 'remove' }),
  });
}

export default function AddEpisode({ anime, onSaved }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Save an episode"
        aria-label={`Save an episode of ${anime.title}`}
      >
        <PlusIcon />
      </button>
      {open && <EpisodePicker anime={anime} onSaved={onSaved} onClose={() => setOpen(false)} />}
    </>
  );
}

function EpisodePicker({ anime, onSaved, onClose }) {
  const dialog = useRef(null);
  const [data, setData] = useState(anime.episodes ? anime : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const notify = useToast();

  useEffect(() => {
    dialog.current.showModal();
    if (anime.episodes) return;
    const controller = new AbortController();
    fetchJson(`/api/anime/${anime.id}?include=seasons`, { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => controller.abort();
  }, [anime]);

  async function save(season, episode) {
    setBusy(true);
    try {
      await changeEpisode(season.id, episode.id, true);
      onSaved?.(episode.id);
      notify('Episode saved to Watchlist.', 'success');
      dialog.current?.close();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className={styles.picker} onClose={onClose} aria-label="Save an episode">
      <header>
        <h2>Save an episode</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current.close()}>
          <CloseIcon />
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Loading episodes…</p>}
      {data &&
        (data.seasons?.length ? data.seasons : [data]).map((season) => (
          <section key={season.id}>
            <h3>{season.title}</h3>
            {season.episodes?.map((episode) => (
              <button key={episode.id} type="button" disabled={busy} onClick={() => save(season, episode)}>
                <PlusIcon /> E{episode.episode_number} {episode.title && '– ' + episode.title}
              </button>
            ))}
          </section>
        ))}
    </dialog>
  );
}
