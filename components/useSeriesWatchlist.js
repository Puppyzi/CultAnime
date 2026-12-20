'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '../lib/client-api';
import { useToast } from './Feedback';

// One source of truth per page, including titles that appear in multiple rows.
export function useSeriesWatchlist() {
  const notify = useToast();
  const [watchlistIds, setWatchlistIds] = useState(null);
  const [savedEpisodes, setSavedEpisodes] = useState(() => new Set());

  useEffect(() => {
    const controller = new AbortController();
    fetchJson('/api/watchlist', { signal: controller.signal })
      .then(({ watchlist = [] }) => {
        setSavedEpisodes(new Set(watchlist.map((item) => item.episode_id).filter(Boolean)));
        setWatchlistIds(
          new Set(watchlist.filter((item) => !item.episode_id).map((item) => String(item.anime_id)))
        );
      })
      .catch((error) => {
        if (error.name !== 'AbortError') notify('Watchlist status could not be loaded.', 'error');
      });
    return () => controller.abort();
  }, [notify]);

  const updateWatchlist = useCallback(
    async (animeId, shouldAdd) => {
      await fetchJson('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anime_id: animeId, action: shouldAdd ? 'add' : 'remove' }),
      });
      setWatchlistIds((current) => {
        const next = new Set(current);
        if (shouldAdd) next.add(String(animeId));
        else next.delete(String(animeId));
        return next;
      });
      notify(shouldAdd ? 'Added to Watchlist.' : 'Removed from Watchlist.', 'success');
    },
    [notify]
  );

  function markEpisode(id, saved = true) {
    setSavedEpisodes((current) => {
      const next = new Set(current);
      if (saved) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return { watchlistIds, updateWatchlist: watchlistIds ? updateWatchlist : null, savedEpisodes, markEpisode };
}
