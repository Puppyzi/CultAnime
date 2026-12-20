import Database from 'better-sqlite3';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET, POST, DELETE } from '../../app/api/history/route';
import { GET as readWatchlist, PATCH as favorite } from '../../app/api/watchlist/route';
import { getDb } from '../../lib/db';
import { getSessionId } from '../../lib/session';

vi.mock('../../lib/db', () => ({ getDb: vi.fn() }));
vi.mock('../../lib/session', () => ({
  getSessionId: vi.fn(),
  createSessionCookie: (value) => ({ name: 'cultanime_session', value }),
}));

const url = 'http://localhost/api/history';
const read = async (search = '') => (await GET(new Request(url + search))).json();
const write = (method, data) =>
  (method === 'POST' ? POST : DELETE)(new Request(url, { method, body: JSON.stringify(data) }));
let db;

beforeEach(() => {
  db = new Database(':memory:');
  getDb.mockReturnValue(db);
  getSessionId.mockResolvedValue('viewer');
  db.exec(`
    CREATE TABLE anime (
      id INTEGER, title TEXT, title_romaji TEXT, cover_image TEXT, format TEXT, status TEXT,
      anilist_id INTEGER, jellyfin_id TEXT, title_english TEXT, series_relations TEXT, season TEXT, year INTEGER,
      genres TEXT, rating INTEGER, description TEXT, episodes_total INTEGER, library_media TEXT,
      updated_at TEXT, banner_image TEXT
    );
    CREATE TABLE episodes (
      id INTEGER PRIMARY KEY, anime_id INTEGER, title TEXT, episode_number INTEGER, season_number INTEGER,
      duration INTEGER, air_date TEXT, runtime_ticks INTEGER, overview TEXT, provider_ids TEXT,
      manual_metadata INTEGER, created_at TEXT, languages TEXT
    );
    CREATE TABLE watch_history (
      id INTEGER PRIMARY KEY, session_id TEXT, episode_id INTEGER, anime_id INTEGER,
      progress REAL, duration REAL, completed INTEGER, updated_at TEXT, UNIQUE(session_id,episode_id)
    );
    CREATE TABLE watchlist (
      id INTEGER PRIMARY KEY, session_id TEXT, anime_id INTEGER, episode_id INTEGER, added_at TEXT,
      favorite INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO anime (id,title,format,status) VALUES (1,'Series','TV','FINISHED');
    INSERT INTO episodes (id,anime_id,title,episode_number,season_number,duration,air_date,overview) VALUES
      (101,1,'A beginning',1,2,1380,'2024-01-01','An adventure begins.'),
      (102,1,'A middle',2,2,1380,'2024-01-02','Same description'),
      (103,1,'An end',3,2,1380,'2024-01-03','Same description');
    INSERT INTO watch_history VALUES
      (1,'viewer',101,1,62,0,0,'2025-03-01 12:00:00'),
      (2,'viewer',102,1,1380,1380,1,'2025-03-02 12:00:00'),
      (3,'other',101,1,30,1380,0,'2025-03-03 12:00:00');
  `);
});

afterEach(() => db.close());

it('keeps Continue Watching separate from full history and validates episode metadata', async () => {
  const { history } = await read();
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({
    episode_id: 101,
    episode_title: 'A beginning',
    season_number: 2,
    season_label: 'Season 2',
    air_date: '2024-01-01',
    overview: 'An adventure begins.',
    duration: 1380,
    progress: 62,
    title: 'Series',
  });
  expect(history[0]).not.toHaveProperty('session_id');
  const all = await read('?scope=all');
  expect(all.history.map((item) => item.episode_id)).toEqual([102, 101]);
  expect(all.history[0].overview).toBeNull();
  expect(all.hasMore).toBe(false);
  expect((await read('?episode_id=102')).history[0].completed).toBe(1);
});

it('matches named seasons and watched status across History and saved episodes', async () => {
  db.exec(`
    UPDATE anime SET title='Nisemonogatari', jellyfin_id='show:season:2' WHERE id=1;
    INSERT INTO anime (id,title,jellyfin_id,format) VALUES (2,'Bakemonogatari','show:season:1','TV');
    INSERT INTO episodes (id,anime_id,episode_number,season_number) VALUES (104,2,1,1);
    INSERT INTO watchlist VALUES (1,'viewer',1,102,'2025-03-02',0), (2,'other',1,101,'2025-03-03',0);
  `);
  expect((await read()).history[0].season_label).toBe('Nisemonogatari');
  const { watchlist } = await (await readWatchlist()).json();
  expect(watchlist).toHaveLength(1);
  expect(watchlist[0]).toMatchObject({
    season_label: 'Nisemonogatari',
    episode_id: 102,
    completed: 1,
    overview: null,
  });
  await write('DELETE', { clearAll: true });
  const saved = await (await readWatchlist()).json();
  expect(saved.watchlist[0]).toMatchObject({ episode_id: 102, completed: null });
});

const watchlistUrl = 'http://localhost/api/watchlist?scope=playback';
const savedItems = async () => (await (await readWatchlist(new Request(watchlistUrl))).json()).watchlist;

it('refreshes saved series art independently of playback and pinned episode artwork', async () => {
  db.exec(`
    UPDATE anime SET jellyfin_id='abc:season:2', cover_image='two.jpg';
    INSERT INTO anime (id,title,jellyfin_id,format,cover_image,banner_image,library_media) VALUES
      (2,'Series Season 4','abc:season:4','TV','four.jpg','wide.jpg','{"tmdb":"123"}'),
      (3,'Series Season 5','abc:season:5','TV','future.jpg',NULL,NULL),
      (4,'Movie','def','MOVIE','film.jpg',NULL,NULL);
    INSERT INTO episodes (id,anime_id,episode_number) VALUES (105,4,1);
    INSERT INTO watchlist (id,session_id,anime_id,episode_id) VALUES
      (1,'viewer',1,NULL), (2,'viewer',1,102), (3,'viewer',4,NULL);
  `);
  expect((await savedItems())[2]).toMatchObject({ latest_season_id: 1, cover_image: 'two.jpg' });
  db.exec('INSERT INTO episodes (id,anime_id,episode_number,season_number) VALUES (104,2,1,4)');
  const [movie, episode, series] = await savedItems();
  expect(series).toMatchObject({
    anime_id: 1,
    title: 'Series',
    latest_season_id: 2,
    season_number: 4,
    cover_image: 'four.jpg',
    banner_image: 'wide.jpg',
    library_media: '{"tmdb":"123"}',
    playback: { anime_id: 1, id: 103, season_number: 2 },
  });
  expect(episode).toMatchObject({ anime_id: 1, episode_id: 102, season_number: 2, cover_image: 'two.jpg' });
  expect(episode).not.toHaveProperty('latest_season_id');
  expect(movie).toMatchObject({ anime_id: 4, cover_image: 'film.jpg' });
  expect(movie).not.toHaveProperty('latest_season_id');
});

it('handles an episode-only list and keeps unavailable series removable', async () => {
  db.exec("INSERT INTO watchlist (id,session_id,anime_id,episode_id) VALUES (1,'viewer',1,102)");
  const [saved] = await savedItems();
  expect(saved).toMatchObject({
    title: 'Series',
    episode_title: 'A middle',
    playback: { id: 102, completed: true },
  });
  expect(saved).not.toHaveProperty('session_id');
  db.exec(`
    INSERT INTO anime (id,title,format) VALUES (2,'Upcoming','TV');
    INSERT INTO watchlist (id,session_id,anime_id) VALUES (2,'viewer',2);
  `);
  const [upcoming] = await savedItems();
  expect(upcoming).toMatchObject({ title: 'Upcoming', anime_id: 2, favorite: false });
  expect(upcoming.playback).toBeUndefined();
});

it('saves and clears a favorite for one viewer and one watchlist entry only', async () => {
  db.exec(`
    INSERT INTO watchlist (id, session_id, anime_id, episode_id) VALUES
      (1,'viewer',1,NULL), (2,'viewer',1,102), (3,'other',1,NULL);
  `);
  const patch = (body) =>
    favorite(new Request(watchlistUrl, { method: 'PATCH', body: JSON.stringify(body) }));
  expect((await patch({ id: 1, favorite: 'false' })).status).toBe(400);
  expect((await patch({ id: -1, favorite: false })).status).toBe(400);
  expect((await patch({ id: 3, favorite: true })).status).toBe(404);
  expect((await patch({ id: 1, favorite: true })).ok).toBe(true);
  expect((await savedItems()).map((item) => [item.id, item.favorite])).toEqual([
    [2, false],
    [1, true],
  ]);
  expect((await patch({ id: 1, favorite: false })).ok).toBe(true);
  expect(db.prepare('SELECT sum(favorite) FROM watchlist').pluck().get()).toBe(0);
});

it('picks the next downloaded episode across seasons, keeping episode bookmarks and their tracks separate', async () => {
  db.exec(`
    UPDATE anime SET jellyfin_id='show:season:2';
    INSERT INTO anime (id,title,jellyfin_id,format) VALUES (2,'Series Season 3','show:season:3','TV');
    INSERT INTO episodes (id,anime_id,episode_number,season_number,languages,created_at)
      VALUES (104,2,5,3,'{"audio":["ja","en"],"subtitles":[]}', '2025-03-05');
    UPDATE episodes SET languages='{"audio":["ja"],"subtitles":["en"]}' WHERE anime_id=1;
    INSERT INTO watchlist (id, session_id, anime_id, episode_id) VALUES (1,'viewer',1,NULL), (2,'viewer',1,102);
  `);
  const [episode, series] = await savedItems();
  expect(episode).toMatchObject({
    episode_id: 102,
    playback: { id: 102, completed: true },
    languages: { audio: ['ja'], subtitles: ['en'] },
  });
  expect(series).toMatchObject({
    episode_id: null,
    playback: { id: 103, episode_number: 3, duration: 1380 },
    watched_at: '2025-03-02 12:00:00',
    updated_at: '2025-03-05',
    languages: { audio: ['en', 'ja'], subtitles: ['en'] },
  });
  db.exec("INSERT INTO watch_history VALUES (4,'viewer',103,1,1380,1380,1,'2025-03-06')");
  expect((await savedItems())[1].playback).toMatchObject({ id: 104, anime_id: 2, episode_number: 5 });
  db.exec("INSERT INTO watch_history VALUES (5,'viewer',104,2,120,1440,0,'2025-03-07')");
  expect((await savedItems())[1].playback).toMatchObject({ id: 104, duration: 1440, progress: 120 });
  db.exec("UPDATE watch_history SET completed=1 WHERE session_id='viewer'");
  expect((await savedItems())[1].playback).toMatchObject({ id: 101, completed: true });
  db.exec("DELETE FROM watch_history WHERE session_id='viewer'");
  expect((await savedItems())[1].playback).toMatchObject({ id: 101, completed: false, progress: 0 });
});

it('keeps stable ordering for equal timestamps and provides older pages beyond the resume limit', async () => {
  for (let id = 104; id < 144; id++) {
    db.prepare('INSERT INTO episodes (id, anime_id, episode_number) VALUES (?,1,?)').run(id, id - 100);
    db.prepare(
      "INSERT INTO watch_history VALUES (?, 'viewer', ?, 1, 62, 1380, 0, '2025-03-04 12:00:00')"
    ).run(id, id);
  }
  expect((await read()).history).toHaveLength(20);
  const page = await read('?scope=all');
  expect(page.history).toHaveLength(40);
  expect(page.history[0].episode_id).toBe(143);
  expect(page.hasMore).toBe(true);
  const last = await read('?scope=all&offset=40');
  expect(last.history.map((item) => item.episode_id)).toEqual([102, 101]);
  expect(last.hasMore).toBe(false);
  expect((await GET(new Request(url + '?scope=all&offset=-1'))).status).toBe(400);
});

it('marks an entry as watched without removing the replay or changing another viewer’s progress', async () => {
  expect(
    (await write('POST', { anime_id: 1, episode_id: 101, duration: 1380, progress: 1380, completed: true }))
      .ok
  ).toBe(true);
  expect((await read()).history).toEqual([]);
  const all = await read('?scope=all');
  expect(all.history).toHaveLength(2);
  expect(all.history[0]).toMatchObject({ episode_id: 101, completed: 1, progress: 1380 });
  getSessionId.mockResolvedValue('other');
  expect((await read()).history[0].progress).toBe(30);
});

it('requires explicit bulk deletion and scopes both removal operations to this viewer', async () => {
  for (const input of [{}, { clearAll: 'true' }, { clearAll: true, episode_id: null }]) {
    expect((await write('DELETE', input)).status).toBe(400);
  }
  expect((await read('?scope=all')).history).toHaveLength(2);
  expect((await write('DELETE', { episode_id: 101 })).ok).toBe(true);
  expect((await read('?scope=all')).history.map((item) => item.episode_id)).toEqual([102]);
  expect((await write('DELETE', { clearAll: true })).ok).toBe(true);
  expect((await read('?scope=all')).history).toEqual([]);
  getSessionId.mockResolvedValue('other');
  expect((await read('?scope=all')).history).toHaveLength(1);
});
