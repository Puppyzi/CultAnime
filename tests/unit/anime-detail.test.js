import Database from 'better-sqlite3';
import { expect, it, vi } from 'vitest';
import { GET } from '../../app/api/anime/[id]/route';
import { getDb } from '../../lib/db';
import { getSessionId } from '../../lib/session';

vi.mock('../../lib/db', () => ({ getDb: vi.fn() }));
vi.mock('../../lib/session', () => ({ getSessionId: vi.fn() }));
vi.mock('../../lib/library-reconciler', () => ({ reconcileForRead: vi.fn() }));

it('includes only the current viewer’s completion flags across all downloaded seasons', async () => {
  const db = new Database(':memory:');
  try {
    db.exec(`
      CREATE TABLE anime (id INTEGER, title TEXT, jellyfin_id TEXT);
      CREATE TABLE episodes (id INTEGER, anime_id INTEGER, episode_number INTEGER, season_number INTEGER, languages TEXT);
      CREATE TABLE watch_history (session_id TEXT, episode_id INTEGER, anime_id INTEGER, completed INTEGER);
      INSERT INTO anime VALUES (1, 'Example', 'show:season:1'), (3, 'Example', 'show:season:3');
      INSERT INTO episodes VALUES (11, 1, 1, 1, NULL), (12, 1, 2, 1, NULL), (31, 3, 1, 3, NULL);
      INSERT INTO watch_history VALUES ('one', 11, 1, 1), ('one', 12, 1, 0), ('one', 31, 3, 1), ('two', 12, 1, 1);
    `);
    getDb.mockReturnValue(db);

    async function load(viewer) {
      getSessionId.mockResolvedValueOnce(viewer);
      const response = await GET(new Request('http://localhost/api/anime/1?include=seasons'), {
        params: Promise.resolve({ id: '1' }),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      const data = await response.json();
      expect(data.episodes).toEqual(data.seasons[0].episodes);
      expect(JSON.stringify(data)).not.toContain('session_id');
      return data.seasons.map((season) => season.episodes.map((episode) => episode.completed));
    }
    expect(await load('one')).toEqual([[true, false], [true]]);
    expect(await load('two')).toEqual([[false, true], [false]]);
    expect(await load('new')).toEqual([[false, false], [false]]);
  } finally {
    db.close();
  }
});
