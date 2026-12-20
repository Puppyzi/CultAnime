'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchJson } from '../lib/client-api';
import { ErrorState } from './Feedback';
import { BookmarkIcon } from './Icons';
import styles from './MyLists.module.css';

export function useList(name) {
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const url = name === 'history' ? '/api/history?scope=all' : '/api/watchlist?scope=playback';
        const data = await fetchJson(url, { signal: controller.signal });
        setItems(data[name] || []);
        setHasMore(Boolean(data.hasMore));
      } catch (error) {
        if (error.name !== 'AbortError') setError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [name, revision]);

  function reload() {
    setRevision((key) => key + 1);
  }

  function removeItem(id) {
    setItems((current) => current.filter((item) => item.id !== id));
  }

  return { name, items, setItems, hasMore, setHasMore, loading, error, reload, removeItem };
}

function EmptyList({ history }) {
  return (
    <div className={styles.empty}>
      <Image src="/empty-watchlist.png" width={208} height={208} alt="" />
      <p>
        {history ? 'Your history is empty.' : 'Your watchlist is empty.'}
        <br />
        {history
          ? 'Episodes you watch will appear here.'
          : 'Save a series, movie, or episode to find it here.'}
      </p>
      <Link className={styles.primary} href="/">
        Go to home feed
      </Link>
    </div>
  );
}

export function MyLists({ list, children }) {
  const { name, items, error, loading, reload } = list;
  const history = name === 'history';
  const title = history ? 'History' : 'Watchlist';
  return (
    <div className={styles.page}>
      <h1>
        <BookmarkIcon /> My Lists
      </h1>
      <nav className={styles.tabs} aria-label="My Lists">
        <Link href="/watchlist" aria-current={!history ? 'page' : undefined}>
          Watchlist
        </Link>
        <Link href="/history" aria-current={history ? 'page' : undefined}>
          History
        </Link>
      </nav>
      {error ? (
        <ErrorState title={`Could not load your ${title}`} message={error} onRetry={reload} />
      ) : loading ? (
        <div className={styles.grid} role="status" aria-label={`Loading ${title}`}>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="skeleton" style={{ aspectRatio: '16 / 9' }} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyList history={history} />
      ) : (
        children
      )}
    </div>
  );
}
