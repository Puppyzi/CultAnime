'use client';

import { useRef, useState } from 'react';
import { ListEpisodeCard } from '../../components/EpisodeCard';
import { useToast } from '../../components/Feedback';
import { TrashIcon } from '../../components/Icons';
import { MyLists, useList } from '../../components/MyLists';
import styles from '../../components/MyLists.module.css';
import { fetchJson } from '../../lib/client-api';
import { clearHistory, removeFromHistory } from '../../lib/history-client';

const dateFormat = new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });

function WatchedDate({ value }) {
  // SQLite's CURRENT_TIMESTAMP is UTC. Show the viewer's local calendar day.
  const timestamp = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? value.replace(' ', 'T') + 'Z'
    : value;
  const date = new Date(timestamp);
  if (!value || Number.isNaN(date.valueOf())) return null;
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>;
}

export default function HistoryPage() {
  const list = useList('history');
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  const notify = useToast();

  async function run(action) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    const data = await fetchJson('/api/history?scope=all&offset=' + list.items.length);
    list.setItems((current) => [...current, ...data.history]);
    list.setHasMore(data.hasMore);
  }

  async function remove(item) {
    await removeFromHistory(item.episode_id);
    list.removeItem(item.id);
    if (list.items.length === 1 && list.hasMore) list.reload();
    notify('Removed from History.', 'success');
  }

  async function clear() {
    dialog.current.close();
    await clearHistory();
    list.setItems([]);
    list.setHasMore(false);
    notify('History cleared.', 'success');
  }

  return (
    <MyLists list={list}>
      <section aria-label="Most Recent">
        <div className={styles.heading}>
          <h2>Most Recent</h2>
          <button
            type="button"
            className={styles.clear}
            disabled={busy}
            onClick={() => dialog.current.showModal()}
          >
            Clear History
          </button>
        </div>
        <div className={styles.grid}>
          {list.items.map((item) => (
            <ListEpisodeCard key={item.id} item={item} variant="history">
              <WatchedDate value={item.updated_at} />
              <button
                type="button"
                aria-label={`Remove ${item.title} E${item.episode_number} from History`}
                aria-describedby={`remove-tip-${item.id}`}
                disabled={busy}
                onClick={() => run(() => remove(item))}
              >
                <TrashIcon />
                <span className={styles.removeTip} role="tooltip" id={`remove-tip-${item.id}`}>
                  Remove
                </span>
              </button>
            </ListEpisodeCard>
          ))}
        </div>
        {list.hasMore && (
          <button
            type="button"
            className={`${styles.more} ${styles.secondary}`}
            disabled={busy}
            onClick={() => run(loadMore)}
          >
            Show more
          </button>
        )}
      </section>

      <dialog
        ref={dialog}
        className={styles.confirm}
        aria-labelledby="clear-title"
        aria-describedby="clear-description"
      >
        <h2 id="clear-title">Clear your history?</h2>
        <p id="clear-description">
          This will remove all watched episodes and reset Continue Watching. Your Watchlist will stay intact.
          This can’t be undone.
        </p>
        <div>
          <button type="button" className={styles.secondary} onClick={() => dialog.current.close()}>
            Cancel
          </button>
          <button type="button" className={styles.primary} onClick={() => run(clear)}>
            Clear History
          </button>
        </div>
      </dialog>
    </MyLists>
  );
}
