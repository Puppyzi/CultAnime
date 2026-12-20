'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ListEpisodeCard } from '../components/EpisodeCard';
import { MoreIcon } from '../components/Icons';
import { useToast } from '../components/Feedback';
import { markWatched, removeFromHistory } from '../lib/history-client';
import styles from './home.module.css';

export default function ContinueWatchingCard({ item, onDismiss }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef(null);
  const menu = useRef(null);
  const menuId = useId();
  const notify = useToast();

  useEffect(() => {
    if (!open) return;
    const close = () => menu.current?.hidePopover();
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  // Native popovers escape the horizontally scrolling row, even on the last card.
  function positionMenu(event) {
    const visible = event.newState === 'open';
    setOpen(visible);
    if (!visible) return;
    const panel = event.currentTarget;
    const rect = button.current.getBoundingClientRect();
    const left = Math.max(
      8,
      Math.min(rect.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8)
    );
    const top =
      rect.bottom + panel.offsetHeight + 8 <= window.innerHeight
        ? rect.bottom
        : Math.max(8, rect.top - panel.offsetHeight);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }

  async function update(watched) {
    menu.current.hidePopover();
    setBusy(true);
    try {
      if (watched) await markWatched(item);
      else await removeFromHistory(item.episode_id);
      onDismiss(item.episode_id);
      notify(watched ? 'Marked as watched.' : 'Removed from History.', 'success');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ListEpisodeCard item={item} detail={open}>
      <button
        type="button"
        ref={button}
        popoverTarget={menuId}
        disabled={busy}
        aria-label={`Options for ${item.title} E${item.episode_number}`}
        aria-expanded={open}
      >
        <MoreIcon />
      </button>
      <div ref={menu} id={menuId} popover="auto" className={styles.continueMenu} onToggle={positionMenu}>
        <button type="button" onClick={() => update(true)}>
          Mark as Watched
        </button>
        <button type="button" onClick={() => update(false)}>
          Remove from History
        </button>
      </div>
    </ListEpisodeCard>
  );
}
