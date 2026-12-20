import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getDb } from '../../../lib/db';
import { createSessionCookie, getSessionId } from '../../../lib/session';
import { catalogLanguages } from '../../../lib/languages';
import { withListEpisodeDetails } from '../../../lib/list-episodes';
import { readWatchlistCards } from '../../../lib/watchlist';

function watchlistResponse(watchlist) {
  return NextResponse.json({ watchlist }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request) {
  try {
    const sessionId = await getSessionId();
    const db = getDb();
    if (request && new URL(request.url).searchParams.get('scope') === 'playback') {
      return watchlistResponse(readWatchlistCards(db, sessionId));
    }

    const watchlist = db.prepare(`
      SELECT
        w.id, w.anime_id, w.episode_id, w.added_at, w.favorite,
        a.title,
        a.cover_image,
        a.library_media,
        a.description,
        a.genres,
        a.rating,
        a.episodes_total,
        a.year,
        a.format,
        a.status,
        e.episode_number,
        e.title AS episode_title,
        e.season_number,
        e.air_date,
        e.duration,
        e.runtime_ticks,
        e.overview, e.provider_ids, e.manual_metadata, e.created_at,
        wh.completed,
        (SELECT MIN(ep.episode_number) FROM episodes ep WHERE ep.anime_id = a.id) AS first_episode_number,
        (SELECT json_group_array(DISTINCT ep.languages) FROM episodes ep WHERE ep.anime_id = a.id) AS track_sets,
        (SELECT COUNT(*) FROM episodes ep WHERE ep.anime_id = a.id) AS episode_count
      FROM watchlist w
      JOIN anime a ON w.anime_id = a.id
      LEFT JOIN episodes e ON w.episode_id = e.id
      LEFT JOIN watch_history wh ON wh.episode_id = w.episode_id AND wh.session_id = w.session_id
      WHERE w.session_id = ?
      ORDER BY w.added_at DESC, w.id DESC
    `).all(sessionId);

    const enriched = watchlist.map(({ track_sets, ...w }) => ({
      ...w,
      favorite: Boolean(w.favorite),
      languages: catalogLanguages(track_sets),
      genres: JSON.parse(w.genres || '[]'),
      kind: w.episode_id ? 'episode' : 'series',
    }));

    return watchlistResponse(withListEpisodeDetails(db, enriched));
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  const body = await request.json().catch(() => null);
  if (!Number.isSafeInteger(body?.id) || body.id < 1 || typeof body.favorite !== 'boolean') {
    return NextResponse.json({ error: 'A watchlist ID and favorite status are required.' }, { status: 400 });
  }

  try {
    const sessionId = await getSessionId();
    const result = getDb()
      .prepare('UPDATE watchlist SET favorite = ? WHERE id = ? AND session_id = ?')
      .run(Number(body.favorite), body.id, sessionId);
    if (!result.changes) {
      return NextResponse.json({ error: 'Watchlist entry not found.' }, { status: 404 });
    }
    return NextResponse.json({ favorite: body.favorite });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  try {
    const sessionId = await getSessionId();
    const animeId = Number(body?.anime_id);
    const episodeId = body?.episode_id == null ? null : Number(body.episode_id);
    const action = body?.action === 'remove' ? 'remove' : 'add';
    const db = getDb();

    if (!Number.isInteger(animeId) || animeId <= 0) {
      return NextResponse.json({ error: 'A valid anime ID is required.' }, { status: 400 });
    }

    if (episodeId !== null && (!Number.isInteger(episodeId) || episodeId <= 0)) {
      return NextResponse.json({ error: 'A valid episode ID is required.' }, { status: 400 });
    }

    if (episodeId !== null) {
      const episode = db.prepare('SELECT id FROM episodes WHERE id = ? AND anime_id = ?').get(episodeId, animeId);
      if (!episode) {
        return NextResponse.json({ error: 'Episode not found for this anime.' }, { status: 404 });
      }
    }

    if (action === 'remove') {
      if (episodeId !== null) {
        db.prepare('DELETE FROM watchlist WHERE session_id = ? AND episode_id = ?').run(sessionId, episodeId);
      } else {
        db.prepare('DELETE FROM watchlist WHERE session_id = ? AND anime_id = ? AND episode_id IS NULL')
          .run(sessionId, animeId);
      }
    } else if (episodeId !== null) {
      db.prepare(`
        INSERT OR IGNORE INTO watchlist (session_id, anime_id, episode_id) VALUES (?, ?, ?)
      `).run(sessionId, animeId, episodeId);
    } else {
      db.prepare(`
        INSERT OR IGNORE INTO watchlist (session_id, anime_id, episode_id) VALUES (?, ?, NULL)
      `).run(sessionId, animeId);
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set(createSessionCookie(sessionId, request));
    return response;
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
