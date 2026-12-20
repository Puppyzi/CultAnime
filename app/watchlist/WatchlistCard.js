import Link from 'next/link';
import { useState } from 'react';
import { CardPoster } from '../../components/AnimeCard';
import { runtime } from '../../components/EpisodeCard';
import { useToast } from '../../components/Feedback';
import { HeartIcon, TrashIcon } from '../../components/Icons';
import Languages from '../../components/Languages';
import lists from '../../components/MyLists.module.css';
import { artworkSrc, seriesArt } from '../../lib/artwork';
import { fetchJson } from '../../lib/client-api';
import styles from './watchlist.module.css';

// Jellyfin logos are transparent. Sample the lettering, ignoring the empty canvas,
// so a white wordmark gets a darker panel while colored lettering stays on light.
function matchLogoContrast(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 24;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let white = 0;
  let total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    total += alpha;
    if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 205) white += alpha;
  }
  if (white > total / 2) image.dataset.light = 'true';
}

function Artwork({ item }) {
  const [failed, setFailed] = useState([]);
  const { thumb, seasonLogo, logo, seasonNumber, posters } = seriesArt(item);
  const available = (src) => src && !failed.includes(src);
  const fail = (src) => setFailed((previous) => [...previous, src]);
  const mark = [seasonLogo, logo].find(available);
  const banner = artworkSrc(item.banner_image);
  const hasSeasonPoster = seasonNumber > 1 && posters.length > 1;
  const wide = available(thumb) ? thumb : !mark && !hasSeasonPoster && available(banner) && banner;
  if (wide) {
    return <img className={styles.banner} src={wide} alt="" loading="lazy" onError={() => fail(wide)} />;
  }
  return (
    <>
      <CardPoster anime={item} className={styles.wash} />
      <div className={styles.poster}>
        <CardPoster anime={item} className={styles.cover} />
      </div>
      <div className={styles.logo}>
        {mark ? (
          <img
            key={mark}
            src={mark}
            alt=""
            loading="lazy"
            onLoad={(event) => matchLogoContrast(event.currentTarget)}
            onError={() => fail(mark)}
          />
        ) : (
          <span>{item.title}</span>
        )}
        {seasonNumber > 1 && (!mark || mark !== seasonLogo) && (
          <strong className={styles.season}>Season {seasonNumber}</strong>
        )}
      </div>
    </>
  );
}

function playbackLabel(item) {
  const ep = item.playback;
  if (!ep) return 'View details';
  const action = ep.completed
    ? 'Watch Again'
    : ep.progress > 0
      ? 'Continue Watching'
      : item.watched_at
        ? 'Up Next'
        : 'Start Watching';
  if (item.format === 'MOVIE') return action;
  const showSeason = ep.season_number > 1 || (ep.season_number === 1 && item.season_number > 1);
  const season = showSeason ? 'S' + ep.season_number + ' ' : '';
  const title = item.episode_id && item.episode_title ? ' – ' + item.episode_title : '';
  return `${action}: ${season}E${ep.episode_number}${title}`;
}

export default function WatchlistCard({ item, onFavorite, onRemove }) {
  const [busy, setBusy] = useState(false);
  const notify = useToast();
  const episode = item.playback;
  const details = '/anime/' + item.anime_id;
  const href = episode ? `/watch/${episode.anime_id}/${episode.episode_number}` : details;
  const duration = episode && runtime(episode);
  const label = playbackLabel(item);
  const name = item.episode_id ? item.title + ' E' + item.episode_number : item.title;

  async function update(action) {
    if (busy) return;
    setBusy(true);
    const remove = action === 'remove';
    try {
      await fetchJson('/api/watchlist', {
        method: remove ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          remove
            ? { anime_id: item.anime_id, episode_id: item.episode_id || undefined, action: 'remove' }
            : { id: item.id, favorite: !item.favorite }
        ),
      });
      if (remove) {
        onRemove(item.id);
        notify('Removed from Watchlist.', 'success');
      } else {
        onFavorite(item.id, !item.favorite);
      }
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={styles.card}>
      <div className={styles.body}>
        <Link className={styles.play} href={href} prefetch={false} aria-label={`${item.title}, ${label}`}>
          <div className={styles.art}>
            <Artwork item={item} />
            {episode && (
              <div className={styles.preview}>
                <img
                  src={`/api/thumbnail/${episode.id}?width=512&height=288`}
                  alt=""
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                />
                {duration && <span>{duration}</span>}
              </div>
            )}
          </div>
        </Link>
        <h3>
          <Link href={details} prefetch={false}>
            {item.title}
          </Link>
        </h3>
        <p>{label}</p>
      </div>
      <div className={styles.foot}>
        <Languages languages={item.languages} large />
        <div className={styles.actions}>
          <button
            type="button"
            aria-label={`Favorite ${name}`}
            aria-pressed={Boolean(item.favorite)}
            disabled={busy}
            onClick={() => update('favorite')}
          >
            <HeartIcon fill={item.favorite ? 'currentColor' : 'none'} />
            <span className={`${lists.removeTip} ${styles.heartTip}`} role="tooltip">
              {item.favorite ? 'Unfavorite' : 'Favorite'}
            </span>
          </button>
          <button
            type="button"
            aria-label={`Remove ${name} from Watchlist`}
            aria-describedby={`remove-tip-${item.id}`}
            disabled={busy}
            onClick={() => update('remove')}
          >
            <TrashIcon />
            <span className={lists.removeTip} role="tooltip" id={`remove-tip-${item.id}`}>
              Remove
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
