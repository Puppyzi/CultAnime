import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getDb } from '../../../lib/db';
import { createSessionCookie, getSessionId } from '../../../lib/session';
import { parseHistoryInput } from '../../../lib/history-input';
import { withListEpisodeDetails } from '../../../lib/list-episodes';

const historyPageSize = 40;

function historyResponse(data) {
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request) {
  try {
    const sessionId = await getSessionId();
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const episodeId = Number(searchParams.get('episode_id'));

    if (Number.isInteger(episodeId) && episodeId > 0) {
      const row = db
        .prepare(
          `
        SELECT wh.id, wh.episode_id, wh.progress, wh.duration, wh.completed, wh.updated_at,
               e.episode_number, e.anime_id, a.title, a.cover_image, a.title_romaji, a.format
        FROM watch_history wh
        JOIN episodes e ON wh.episode_id = e.id
        JOIN anime a ON wh.anime_id = a.id
        WHERE wh.session_id = ? AND wh.episode_id = ?
      `
        )
        .get(sessionId, episodeId);

      return historyResponse({ history: row ? [row] : [] });
    }

    const all = searchParams.get('scope') === 'all';
    const offset = all ? Number(searchParams.get('offset') ?? 0) : 0;
    if (!Number.isSafeInteger(offset) || offset < 0) {
      return NextResponse.json({ error: 'Invalid history offset.' }, { status: 400 });
    }
    const history = db
      .prepare(
        `
      SELECT wh.id, wh.episode_id, wh.anime_id, wh.progress, wh.completed, wh.updated_at,
             COALESCE(NULLIF(wh.duration, 0), e.duration, 0) AS duration,
             e.episode_number, e.title AS episode_title, e.season_number, e.air_date,
             e.runtime_ticks, e.overview, e.provider_ids, e.manual_metadata, e.created_at,
             a.title, a.cover_image, a.title_romaji, a.format, a.status
      FROM watch_history wh
      JOIN episodes e ON wh.episode_id = e.id AND e.anime_id = wh.anime_id
      JOIN anime a ON wh.anime_id = a.id
      WHERE wh.session_id = ? AND (? OR wh.completed = 0)
      ORDER BY wh.updated_at DESC, wh.id DESC
      LIMIT ? OFFSET ?
    `
      )
      .all(sessionId, Number(all), all ? historyPageSize + 1 : 20, offset);

    const hasMore = all && history.length > historyPageSize;
    if (hasMore) history.pop();
    return historyResponse({ history: withListEpisodeDetails(db, history), ...(all && { hasMore }) });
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

  const parsed = parseHistoryInput(body);
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const sessionId = await getSessionId();
    const { episodeId, animeId, progress, duration, completed } = parsed.value;
    const db = getDb();

    const episode = db
      .prepare('SELECT id FROM episodes WHERE id = ? AND anime_id = ?')
      .get(episodeId, animeId);
    if (!episode) return NextResponse.json({ error: 'Episode not found for this anime.' }, { status: 404 });

    db.prepare(
      `
      INSERT INTO watch_history (session_id, episode_id, anime_id, progress, duration, completed, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(session_id, episode_id) DO UPDATE SET
        progress = excluded.progress,
        duration = excluded.duration,
        completed = excluded.completed,
        updated_at = CURRENT_TIMESTAMP
    `
    ).run(sessionId, episodeId, animeId, progress, duration, completed ? 1 : 0);

    const response = NextResponse.json({ success: true });
    response.cookies.set(createSessionCookie(sessionId, request));
    return response;
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const clearAll = body?.clearAll === true && body.episode_id === undefined;
  const episodeId = Number(body?.episode_id);
  if (!clearAll && (!Number.isInteger(episodeId) || episodeId <= 0)) {
    return NextResponse.json({ error: 'A valid episode ID is required.' }, { status: 400 });
  }

  try {
    const sessionId = await getSessionId();
    const db = getDb();

    if (clearAll) {
      db.prepare('DELETE FROM watch_history WHERE session_id = ?').run(sessionId);
    } else {
      db.prepare('DELETE FROM watch_history WHERE session_id = ? AND episode_id = ?').run(
        sessionId,
        episodeId
      );
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set(createSessionCookie(sessionId, request));
    return response;
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
