'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { fetchJson } from '../lib/client-api';
import { CloseIcon, DownloadIcon, FileIcon, RefreshIcon } from './Icons';
import styles from './DownloadConfirm.module.css';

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

export default function DownloadConfirm({ id, series = false }) {
  const trigger = useRef(null);
  const panel = useRef(null);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const kind = series ? 'series' : 'episode';
  const href = series ? `/api/download-series/${id}` : `/api/download/${id}`;
  const label = series ? 'Download All' : 'Download';

  useEffect(() => {
    if (!open || file || error) return;
    const controller = new AbortController();
    async function check() {
      try {
        const data = await fetchJson(href + '?metadata=1', { cache: 'no-store', signal: controller.signal });
        if (controller.signal.aborted) return;
        if (String(series ? data.animeId : data.episodeId) !== String(id)) {
          throw new Error(`The download size did not match this ${kind}.`);
        }
        const bytes = Number(series ? data.totalSizeBytes : data.sizeBytes);
        if (!Number.isFinite(bytes) || bytes <= 0) throw new Error('Could not confirm the file size.');
        setFile({ name: data.filename, size: formatBytes(bytes), count: data.episodeCount });
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || 'Could not check the download size.');
      }
    }
    check();
    return () => controller.abort();
  }, [open, id, href, kind, series, file, error]);

  // Keep the panel beside its trigger even when a long filename changes its height.
  useLayoutEffect(() => {
    if (!open) return;
    const popup = panel.current;
    function place() {
      const rect = trigger.current.getBoundingClientRect();
      const gap = 10;
      const height = popup.offsetHeight;
      const above = rect.top - height - gap;
      const below = rect.bottom + gap;
      const fitsBelow = below + height <= window.innerHeight - gap;
      const top = above >= gap && (!series || !fitsBelow) ? above : below;
      popup.style.top = Math.max(gap, Math.min(top, window.innerHeight - height - gap)) + 'px';
      popup.style.left =
        Math.max(gap, Math.min(rect.right, window.innerWidth - gap) - popup.offsetWidth) + 'px';
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(popup);
    const dismiss = () => popup.hidePopover();
    window.addEventListener('scroll', dismiss);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', dismiss);
      window.removeEventListener('resize', place);
    };
  }, [open, series]);

  return (
    <div className={series ? styles.series : styles.episode}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        popoverTarget={panelId}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <DownloadIcon />
        <span>{label}</span>
      </button>
      <div
        id={panelId}
        ref={panel}
        popover="auto"
        role="dialog"
        aria-label={`Confirm ${kind} download`}
        className={styles.panel}
        data-open={open}
        onToggle={(event) => {
          const visible = event.newState === 'open';
          setOpen(visible);
          if (!visible) setError('');
        }}
      >
        <header>
          <h2>{series ? 'Series download' : 'Episode download'}</h2>
          <button
            type="button"
            aria-label="Close download"
            popoverTarget={panelId}
            popoverTargetAction="hide"
          >
            <CloseIcon />
          </button>
        </header>
        <div className={styles.file} aria-live="polite">
          <FileIcon />
          {error ? (
            <p role="alert">{error}</p>
          ) : file ? (
            <div>
              <strong title={file.name}>{file.name || (series ? 'Series archive' : 'Episode file')}</strong>
              <p>
                {series && file.count > 0 && `${file.count} ${file.count === 1 ? 'episode' : 'episodes'} · `}
                {file.size}
                {series && ' total'}
              </p>
            </div>
          ) : (
            <p role="status">Checking file size…</p>
          )}
        </div>
        {error ? (
          <button className={styles.action} type="button" onClick={() => setError('')}>
            <RefreshIcon />
            Retry
          </button>
        ) : (
          <a
            className={styles.action}
            href={file ? href : undefined}
            aria-disabled={!file}
            onClick={() => file && panel.current.hidePopover()}
          >
            <DownloadIcon />
            {series ? 'Download ZIP' : 'Download now'}
          </a>
        )}
      </div>
    </div>
  );
}
