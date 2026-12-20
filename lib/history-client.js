import { fetchJson } from './client-api';

function updateHistory(method, body) {
  return fetchJson('/api/history', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function markWatched(item) {
  const duration = Number(item.duration) || Number(item.runtime_ticks) / 10000000 || 0;
  return updateHistory('POST', {
    episode_id: item.episode_id,
    anime_id: item.anime_id,
    duration,
    progress: duration || item.progress,
    completed: true,
  });
}

export function removeFromHistory(episodeId) {
  return updateHistory('DELETE', { episode_id: episodeId });
}

export function clearHistory() {
  return updateHistory('DELETE', { clearAll: true });
}
