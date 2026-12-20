import Link from 'next/link';
import { ChevronIcon, StarIcon } from '../../components/Icons';
import styles from './index.module.css';
import { CardPoster } from '../../components/AnimeCard';
import { getDb } from '../../lib/db';
import { mediaFormatLabel } from '../../lib/media-format';

export const dynamic = 'force-dynamic';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const INDEX_GROUPS = ['#', ...LETTERS];

function titleFor(anime) {
  return anime.title || anime.title_english || anime.title_romaji || 'Untitled';
}

function groupFor(title) {
  const first = title.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : '#';
}

function sectionId(letter) {
  return `index-${letter === '#' ? 'number' : letter}`;
}

function metaFor(anime) {
  const parts = [];
  const episodeTotal = anime.episode_count || anime.episodes_total;
  const format = mediaFormatLabel(anime.format);

  if (format) parts.push(format);
  if (episodeTotal && anime.format !== 'MOVIE') {
    parts.push(`${episodeTotal} ${episodeTotal === 1 ? 'episode' : 'episodes'}`);
  }
  if (anime.year) parts.push(String(anime.year));
  return parts.join(' · ');
}

function normalizeSelectedLetter(searchParams) {
  const rawLetter = Array.isArray(searchParams?.letter) ? searchParams.letter[0] : searchParams?.letter;
  if (!rawLetter) return null;

  const letter = String(rawLetter).trim().toUpperCase();
  return INDEX_GROUPS.includes(letter) ? letter : null;
}

function loadAnime() {
  return getDb()
    .prepare(
      `
    SELECT a.id, a.title, a.title_romaji, a.title_english, a.cover_image, a.library_media,
           a.episodes_total, a.year, a.rating, a.format, COUNT(e.id) AS episode_count
    FROM anime a LEFT JOIN episodes e ON e.anime_id = a.id
    GROUP BY a.id ORDER BY a.title COLLATE NOCASE
  `
    )
    .all();
}

export default async function AnimeIndexPage({ searchParams }) {
  const params = await searchParams;
  const selectedLetter = normalizeSelectedLetter(params);
  const anime = loadAnime();
  const grouped = Object.fromEntries(INDEX_GROUPS.map((letter) => [letter, []]));

  anime.forEach((item) => {
    grouped[groupFor(titleFor(item))].push(item);
  });

  const populatedGroups = INDEX_GROUPS.filter((letter) => grouped[letter].length > 0);
  const visibleGroups = selectedLetter
    ? grouped[selectedLetter].length > 0
      ? [selectedLetter]
      : []
    : populatedGroups;
  const visibleCount = selectedLetter ? grouped[selectedLetter].length : anime.length;

  return (
    <div className="browse-page">
      <header className={`browse-header ${styles.header}`}>
        <h1>Anime Index</h1>
        <span>
          {visibleCount} {visibleCount === 1 ? 'title' : 'titles'}
        </span>
      </header>

      <nav className={styles.letters} aria-label="Anime index letters">
        <Link href="/anime-index" aria-current={!selectedLetter ? 'page' : undefined} prefetch={false}>
          All
        </Link>
        {INDEX_GROUPS.map((letter) =>
          grouped[letter].length ? (
            <Link
              key={letter}
              href={`/anime-index?letter=${encodeURIComponent(letter)}`}
              aria-current={selectedLetter === letter ? 'page' : undefined}
              prefetch={false}
            >
              {letter}
            </Link>
          ) : (
            <span key={letter} aria-disabled="true">
              {letter}
            </span>
          )
        )}
      </nav>

      {anime.length === 0 ? (
        <div className="empty-state">
          <div className="icon">A-Z</div>
          <h3>No anime yet</h3>
          <p>Your index will appear once the library has anime.</p>
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className="empty-state">
          <div className="icon">{selectedLetter}</div>
          <h3>No anime under {selectedLetter}</h3>
          <p>Choose another letter or go back to All.</p>
        </div>
      ) : (
        <>
          {visibleGroups.map((letter) => (
            <section key={letter} id={sectionId(letter)} className={styles.section}>
              <h2>
                <span>{letter}</span>
                <small>{grouped[letter].length}</small>
              </h2>
              <div className={styles.list}>
                {grouped[letter].map((item) => {
                  const title = titleFor(item);
                  const meta = metaFor(item);

                  return (
                    <Link key={item.id} className={styles.entry} prefetch={false} href={`/anime/${item.id}`}>
                      <CardPoster
                        className={styles.cover}
                        anime={{
                          id: item.id,
                          library_media: item.library_media,
                          cover_image: item.cover_image,
                        }}
                        width={64}
                        height={96}
                        alt=""
                      />
                      <div>
                        <h3>{title}</h3>
                        <p>
                          {meta}
                          {item.rating > 0 && (
                            <span className={styles.rating}>
                              <StarIcon />
                              {item.rating}%
                            </span>
                          )}
                        </p>
                      </div>
                      <ChevronIcon />
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
