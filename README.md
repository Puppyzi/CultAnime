# CultAnime

CultAnime is a self-hosted anime streaming UI backed by Jellyfin metadata, local library sync, and Seerr requests.

Library sync imports Jellyfin series and season image tags, content ratings, and episode audio and subtitle languages.

The homepage's All Anime grid lists the full playable library alphabetically, with four rows per page and up to five titles per row. The filters apply to the entire library. Use the arrows beside the filters or the page numbers below the grid. Opening a title and pressing Back restores your place.

Language badges summarize the tracks found across a title. Hover, focus, or tap them for the full list. Episode filters require both selected languages on the same episode. Untagged tracks, commentary, and signs-only subtitles are omitted. Filtering does not change playback preferences.

## Artwork

The watchlist chooses artwork when the page loads. A saved series follows the newest playable season in the library, even if an older season was imported later. The episode link follows viewing progress independently. Saved episodes and movies keep their own artwork.

- A watchlist card can use a Jellyfin landscape thumbnail. Otherwise CultAnime pairs a poster with the season or series logo and labels later seasons when the logo is generic.
- For posters, CultAnime asks Seerr for the exact Jellyfin-supplied TMDB ID and matches the [season number and poster path](https://github.com/seerr-team/seerr/blob/develop/server/models/Tv.ts). If a sequel poster is unavailable, CultAnime tries the Jellyfin season image and the AniList season cover before generic series art. [TMDB can return another language](https://developer.themoviedb.org/docs/image-languages) when English artwork is unavailable.
- Spotlight picks up to five distinct titles from the 100 most recently added playable series and movies. It leads with the highest-rated title with wide artwork, then prioritizes airing shows, recent unfinished plays, other titles with wide artwork, and finally the remaining titles by rating.
- Spotlight advances every 10 seconds while visible. Selecting a different title restarts the countdown. Use the pause or play button to control rotation. Spotlight starts paused if your device requests reduced motion.
- The featured title uses the Jellyfin series or movie logo. If that image is missing or fails, Spotlight tries the latest playable season's logo, then displays the title as text. The title also appears as text while a slow logo loads.
- Spotlight requests a Jellyfin season or series backdrop sized for the display, up to 3840 pixels wide. The fallbacks are the original TMDB backdrop through Seerr, the AniList banner, then portrait artwork. The carousel requests 320-pixel previews from Jellyfin.

When a new season arrives or an image tag changes, the next library sync updates the image URLs. Browsers can cache tagged Jellyfin images for a day, TMDB redirects for an hour, and temporary poster fallbacks for five minutes. AniList metadata refreshes are eligible every 15 minutes for active or unrated entries and daily for other matched entries. Providers can take longer to publish or refresh artwork. There is no universal publication date for comparing images across providers.

## Getting Started

Install the branch's dependencies, then run the development server:

```bash
npm install
npm run dev
```

Run `npm install` again after switching branches that change `package-lock.json`.
The Video.js branch requires `@videojs/react`; an older `node_modules` directory
will cause a `Module not found: Can't resolve '@videojs/react'` build error.
If the dev server was already running during installation, restart it.

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

The watch page uses Video.js 10 React controls over the existing Jellyfin/hls.js
playback pipeline. See [the player migration report](docs/videojs-migration.md)
for the implementation details, automated checks, and manual testing checklist.

## Local Dev vs Server Deployment

CultAnime has two expected modes.

Local development runs on the developer PC. It can talk to Jellyfin over Tailscale, but it usually cannot see the real anime files directly. Keep the watcher disabled in `.env.local`:

```env
MEDIA_WATCHER_ENABLED=false
JELLYFIN_URL=http://YOUR_TAILSCALE_JELLYFIN_IP:8096
JELLYFIN_API_KEY=replace_with_jellyfin_api_key
```

Server deployment runs on the Linux server or Docker host that can access the real anime folder. Copy `.env.production.example` to `.env.production` and fill in the server values:

```env
MEDIA_WATCHER_ENABLED=true
MEDIA_ROOT=/anime
JELLYFIN_MEDIA_ROOT=/media/anime
ANIME_MOVIE_ROOT=/anime_movies
JELLYFIN_ANIME_MOVIE_ROOT=/media/anime_movies
MEDIA_RESCAN_DEBOUNCE_MS=60000
JELLYFIN_RESCAN_SETTLE_MS=10000
PUID=568
PGID=568
```

`MEDIA_ROOT` is the path CultAnime can read inside its runtime. `JELLYFIN_MEDIA_ROOT` is the path Jellyfin sees for that same folder. Anime movies use the same pairing through `ANIME_MOVIE_ROOT` and `JELLYFIN_ANIME_MOVIE_ROOT`; only Jellyfin movie items under `/media/anime_movies` are imported as movie panels, so the normal `/media/movies` library is ignored. After the watcher sees a change, it waits for the folder to be quiet, asks Jellyfin to rescan the affected series or movie folder, then runs the CultAnime sync.

CultAnime also runs a Jellyfin reconciliation loop by default. `LIBRARY_RECONCILE_INTERVAL_MS` controls how often the app compares Jellyfin's current series/episode list with SQLite, and `LIBRARY_RECONCILE_ON_READ_INTERVAL_MS` controls the minimum time between reconciliation checks triggered by anime list requests. The default read interval is `0`, so a page refresh can remove stale anime panels after Jellyfin has dropped a deleted series; raise this value if you prefer faster list responses over immediate cleanup.

Playback uses signed same-origin HLS URLs so private Jellyfin addresses are never exposed to the browser. Direct and Cloudflare-delivered playback both use the higher Jellyfin HLS ceiling by default. Set `JELLYFIN_PUBLIC_VIDEO_BITRATE` and `JELLYFIN_PUBLIC_AUDIO_BITRATE` only when you intentionally want to cap remote Cloudflare playback after measuring the server's upload capacity. The player lets hls.js adapt quality automatically, retries failed fragments, rebuilds a persistently stalled stream, and resumes at the previous playback position. Important browser playback events are posted back to the app and logged in the server terminal; set `PLAYER_EVENT_LOGGING_ENABLED=false` to silence those event logs.

When recent episodes are missing overviews, CultAnime can also ask Jellyfin to retry metadata for those episode items during reconciliation. This is enabled by default and is rate-limited per item by `MISSING_EPISODE_METADATA_REFRESH_INTERVAL_MS` (default 15 minutes). `MISSING_EPISODE_METADATA_REFRESH_LOOKBACK_DAYS` controls how far back episodes are considered, and `MISSING_EPISODE_METADATA_REFRESH_BATCH_LIMIT` limits each reconciliation batch.

On the server, `LOCAL_MEDIA_PRUNE_ENABLED=true` lets CultAnime remove episode rows when the underlying media files are gone from `MEDIA_ROOT`. If every episode appears missing at once, CultAnime skips local pruning unless `LOCAL_MEDIA_PRUNE_ALLOW_MASS_DELETE=true`, which protects against an accidentally unmounted media folder.

The admin page and `/api/admin/*` routes are protected by `ADMIN_PASSWORD`. After a successful login, CultAnime sets a signed HTTP-only admin session cookie. The cookie is marked secure automatically when the request is HTTPS or includes `x-forwarded-proto=https`; set `ADMIN_COOKIE_SECURE=true` only if your HTTPS proxy does not pass that header.

`PUID` and `PGID` control the Linux user that runs the app inside Docker. On TrueNAS SCALE, `568:568` is commonly used for app datasets. Set these to the owner of the folder mounted at `/app/data` so SQLite can create `cultanime.db`.

The `Request` tab talks to Seerr/Jellyseerr through CultAnime's backend when `SEERR_URL` and `SEERR_API_KEY` are set, for example `SEERR_URL=http://YOUR_SEERR_SERVER:5055`. Keep Seerr connected to Sonarr/Radarr/Jellyfin so requests flow through Seerr first, then the downloader saves series under `/media/anime` and anime movies under `/media/anime_movies`, Jellyfin scans, and CultAnime syncs the new anime into the library. The Seerr API key is server-only and is never exposed to the browser.

The admin Manage tab has two deletion paths. `Delete Local` only removes the CultAnime SQLite row. `Remove Server` is the destructive path: it calls Sonarr for series/season files or Radarr for movies, asks Jellyfin to refresh, runs a CultAnime sync, then removes the local row. CultAnime can discover Sonarr/Radarr API settings from Seerr/Jellyseerr; set `SONARR_URL`/`SONARR_API_KEY` or `RADARR_URL`/`RADARR_API_KEY` only if you want direct downloader configuration. For season-level anime panels, CultAnime removes the linked season files and unmonitors that season instead of deleting unrelated seasons.

Request search and submit are anime-gated. By default, CultAnime only allows TV/movie results that are animation and have Japanese origin/language metadata from Seerr/TMDB. You can extend the accepted metadata with `SEERR_ANIME_ORIGIN_COUNTRIES=JP,CN,KR` or `SEERR_ANIME_LANGUAGES=ja,zh,ko` if your library should include donghua or Korean animation. Movie requests are sent to Seerr with `SEERR_ANIME_MOVIE_ROOT_FOLDER=/media/anime_movies`.

For production, run CultAnime on the server that can reach Jellyfin, Seerr, SQLite storage, and the anime media mount. The included Docker files and production env example are the expected deployment path.

Episode-specific **Skip Intro** and **Skip Credits** controls use Jellyfin media segments. Automatic detection requires a compatible segment provider; admins can also correct times or disable skips per episode. See [episode skipping setup and behavior](docs/episode-skipping.md).

## Health checks and database backups

`GET /api/health` is a fast readiness check for the application and SQLite database. `GET /api/health?deep=1` also reports whether configured Jellyfin and Seerr services are reachable; external-service failures report a degraded state without making the CultAnime container unhealthy. Docker and Compose use the fast readiness check automatically.

Create a transactionally consistent SQLite backup with:

```bash
npm run backup:db
```

Backups are written to `data/backups`, which is inside the persistent `/app/data` Docker volume. The newest 14 backups are retained by default; set `BACKUP_RETENTION` to change that number. For Docker deployments, run `docker exec cultanime node scripts/backup-db.mjs` from a daily host cron job or scheduler, and periodically copy backups to a different device.
