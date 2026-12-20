import { expect, test } from '@playwright/test';

const titles = Array.from({ length: 14 }, (_, index) => ({
  id: index + 1,
  title: index === 0 ? 'First Story' : `Title ${index + 1}`,
  cover_image: '/window.svg',
  banner_image: '/globe.svg',
  description: 'A story about a pair of explorers.',
  format: index === 1 ? 'MOVIE' : 'TV',
  rating: 90 - index,
  genres: ['Adventure', 'Comedy'],
  episode_count: 6,
  first_episode_number: 4,
  season_ids: index === 0 ? [1, 31] : [index + 1],
}));

function numberedTitles(count) {
  return Array.from({ length: count }, (_, index) => ({
    ...titles[0],
    id: index + 1,
    season_ids: [index + 1],
    title: `Story ${String(index + 1).padStart(3, '0')}`,
    format: index === count - 1 ? 'MOVIE' : 'TV',
  }));
}

async function library(page, { history = [], items = titles, libraryPage } = {}) {
  const changes = [];
  await page.route('**/api/anime?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (libraryPage && params.has('filter')) return libraryPage(route, params);
    const query = params.get('q') || '';
    const anime = items.filter((item) => item.title.toLowerCase().includes(query.toLowerCase()));
    return route.fulfill({ json: { anime: anime.slice(0, 100), total: anime.length } });
  });
  await page.route('**/api/search?*', (route) => route.fulfill({ json: { anime: items } }));
  await page.route('**/api/watchlist', (route) => {
    if (route.request().method() === 'POST') changes.push(route.request().postDataJSON());
    return route.fulfill({ json: { watchlist: [] } });
  });
  await page.route('**/api/history', (route) => {
    if (route.request().method() === 'DELETE') changes.push(route.request().postDataJSON());
    return route.fulfill({ json: { history } });
  });
  await page.route('**/api/thumbnail/**', (route) =>
    route.fulfill({ path: 'public/placeholder.svg', contentType: 'image/svg+xml' })
  );
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  return changes;
}

test('spotlight resumes the correct season, navigates by keyboard and shares saved state', async ({
  page,
}) => {
  const changes = await library(page, {
    history: [
      {
        id: 3,
        anime_id: 31,
        episode_id: 82,
        episode_number: 7,
        episode_title: 'Discoveries',
        season_number: 2,
        overview: 'An unexpected discovery.',
        air_date: '2024-03-30',
        duration: 1200,
        progress: 650,
        title: 'First Story',
      },
    ],
  });
  const hero = page.locator('.hero');
  const resume = page.getByRole('region', { name: 'Continue Watching' });
  await expect(resume.getByText('20m')).toBeVisible();
  await expect(resume.getByRole('heading', { name: 'S2 E7 – Discoveries' })).toBeVisible();
  await expect(resume.getByRole('link', { name: /First Story/ })).toHaveAttribute('href', '/watch/31/7');
  await resume.locator('img').hover();
  await expect(resume.getByText('An unexpected discovery.').locator('..')).toHaveCSS('opacity', '1');
  await expect(resume.getByText('Play S2 E7')).toBeVisible();
  await expect(resume.getByText('03/30/2024')).toBeVisible();
  await expect(hero.getByRole('link', { name: 'Continue EP 7' })).toHaveAttribute('href', '/watch/31/7');
  const next = hero.getByRole('button', { name: 'Next feature' });
  await next.click();
  await expect(hero.getByRole('heading')).toHaveText('Title 2');
  await next.press('ArrowLeft');
  await expect(hero.getByRole('heading')).toHaveText('First Story');

  await hero.getByRole('button', { name: 'Add First Story to Watchlist' }).click();
  const grid = page.locator('.home-anime-grid');
  const saved = grid.getByRole('button', { name: 'Remove First Story from Watchlist' });
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await saved.click();
  await expect(hero.getByRole('button', { name: 'Add First Story to Watchlist' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await resume.getByRole('button', { name: /Options for First Story/ }).click();
  await resume.getByRole('button', { name: 'Remove from History' }).click();
  await expect(resume).toHaveCount(0);
  await expect(hero.getByRole('link', { name: 'Watch Now' })).toHaveAttribute('href', '/watch/1/4');
  expect(changes).toEqual([
    { anime_id: 1, action: 'add' },
    { anime_id: 1, action: 'remove' },
    { episode_id: 82 },
  ]);
});

test('Spotlight rotates every ten seconds, resets on manual navigation and wraps', async ({ page }) => {
  await page.clock.install();
  await library(page, { items: titles.slice(0, 3) });
  const hero = page.locator('.hero');
  const heading = hero.getByRole('heading');
  await expect(heading).toHaveAttribute('aria-live', 'off');
  await page.clock.fastForward(10_000);
  await expect(heading).toHaveText('Title 2');
  await page.clock.fastForward(6_000);
  await hero.getByRole('button', { name: 'Next feature' }).click();
  await expect(heading).toHaveText('Title 3');
  await page.clock.fastForward(9_000);
  await expect(heading).toHaveText('Title 3');
  await page.clock.fastForward(1_000);
  await expect(heading).toHaveText('First Story');
  await expect(hero.getByRole('link', { name: 'Details' })).toHaveAttribute('href', '/anime/1');

  await hero.getByRole('button', { name: 'Pause slideshow' }).click();
  await page.clock.fastForward(20_000);
  await expect(heading).toHaveText('First Story');
  await hero.getByRole('button', { name: 'Play slideshow' }).click();
  await page.clock.fastForward(10_000);
  await expect(heading).toHaveText('Title 2');
});

test('Spotlight starts paused with reduced motion and still supports manual selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await library(page);
  const hero = page.locator('.hero');
  await expect(hero.getByRole('button', { name: 'Play slideshow' })).toBeVisible();
  await hero.getByRole('button', { name: 'Show Title 3' }).click();
  await page.clock.fastForward(15_000);
  await expect(hero.getByRole('heading')).toHaveText('Title 3');
});

test('Spotlight follows the selected title and falls back from series logo to season logo to text', async ({
  page,
}) => {
  const season = { id: 'abc', number: 2, logo: 'second' };
  const series = {
    ...titles[7],
    latest_season_id: 88,
    season_ids: [8, 88],
    rating: 99,
    library_media: JSON.stringify({ logo: 'new tag', season }),
  };
  const sequel = {
    ...titles[2],
    library_media: JSON.stringify({ logo: 'missing', season }),
  };
  const movie = { ...titles[1], library_media: JSON.stringify({ logo: 'missing' }) };
  const requested = [];
  await page.route('**/api/artwork/**', (route) => {
    const { pathname, search } = new URL(route.request().url());
    requested.push(pathname + search);
    return search === '?v=missing'
      ? route.fulfill({ status: 404 })
      : route.fulfill({ path: 'public/globe.svg', contentType: 'image/svg+xml' });
  });
  await library(page, { items: [titles[0], movie, sequel, ...titles.slice(3, 7), series] });
  const hero = page.locator('.hero');
  const title = hero.getByRole('heading', { level: 1 });
  const logo = title.locator('img');
  await expect(title).toHaveAccessibleName(series.title);
  await expect(logo).toHaveCSS('object-fit', 'contain');
  await expect(logo).toHaveAttribute('src', '/api/artwork/88/logo?v=new%20tag');
  expect(requested).toEqual(['/api/artwork/88/logo?v=new%20tag']);
  await expect(hero.getByRole('link', { name: 'Details' })).toHaveAttribute('href', '/anime/8');

  await hero.getByRole('button', { name: 'Show Title 3', exact: true }).click();
  await expect(logo).toHaveAttribute('src', '/api/artwork/3/season-logo?v=second');
  await expect(logo).toHaveCSS('object-fit', 'contain');
  await expect(title).toHaveAccessibleName(sequel.title);
  expect(requested).toContain('/api/artwork/3/logo?v=missing');

  await hero.getByRole('button', { name: 'Show Title 2', exact: true }).click();
  await expect(logo).toHaveCount(0);
  await expect(title).toHaveText(movie.title);
  await hero.getByRole('button', { name: 'Show Title 8', exact: true }).click();
  await expect(logo).toHaveAttribute('alt', series.title);
  await expect(logo).toHaveCSS('object-fit', 'contain');
});

test('a slow Spotlight logo keeps the title readable and the mobile watch button in place', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const name = 'An exceptionally long title for a small screen '.repeat(3).trim();
  let releaseLogo;
  const pending = new Promise((resolve) => {
    releaseLogo = resolve;
  });
  await page.route('**/api/artwork/**', async (route) => {
    await pending;
    await route.fulfill({ path: 'public/window.svg', contentType: 'image/svg+xml' });
  });
  await library(page, { items: [{ ...titles[0], title: name, library_media: '{"logo":"slow"}' }] });
  const hero = page.locator('.hero');
  const title = hero.getByRole('heading', { name, exact: true });
  const watch = hero.getByRole('link', { name: 'Watch Now' });
  await expect(title.locator('..')).toHaveCSS('opacity', '1');
  await expect(title).toHaveText(name);
  const before = await watch.boundingBox();
  releaseLogo();
  await expect(title.locator('img')).toHaveCSS('object-fit', 'contain');
  await expect(title).toHaveText('');
  await expect(watch).toBeInViewport();
  expect((await watch.boundingBox()).y).toBe(before.y);
});

test('Spotlight requests a screen-sized backdrop and falls back through TMDB, banner and cover', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 960 });
  const items = titles.slice(0, 4).map((item) => ({
    ...item,
    latest_season_id: item.id + 30,
    library_media: JSON.stringify({ tmdb: 400 + item.id, backdrop: 'wide' }),
    banner_image: item.id === 4 ? '/no-banner.png' : '/globe.svg',
  }));
  await page.route('**/no-banner.png', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/artwork/**', (route) => {
    const { pathname } = new URL(route.request().url());
    return pathname.endsWith('/31/backdrop') || pathname.endsWith('/32/tmdb-backdrop')
      ? route.fulfill({ path: 'public/globe.svg', contentType: 'image/svg+xml' })
      : route.fulfill({ status: 404 });
  });
  await library(page, { items });
  const background = page.locator('.hero-bg-image');
  await expect(background).toHaveAttribute('src', '/api/artwork/31/backdrop?v=wide');
  await expect(background).toHaveJSProperty(
    'currentSrc',
    new URL('/api/artwork/31/backdrop?v=wide&width=1920', page.url()).href
  );
  await expect(page.getByRole('button', { name: 'Show First Story' }).locator('img')).toHaveAttribute(
    'src',
    /width=320/
  );
  const next = page.getByRole('button', { name: 'Next feature' });
  await next.click();
  await expect(background).toHaveAttribute('src', '/api/artwork/32/tmdb-backdrop?v=402');
  await next.click();
  await expect(background).toHaveAttribute('src', '/globe.svg');
  await next.click();
  await expect(background).toHaveAttribute('src', '/window.svg');
});

test('home badges stay gray on hover and omit Japanese audio without hiding dubs', async ({ page }) => {
  await library(page, {
    items: [
      { ...titles[0], languages: { audio: ['ja'], subtitles: ['en'] } },
      { ...titles[1], languages: { audio: ['ja', 'en'], subtitles: ['en'] } },
      { ...titles[2], languages: { audio: ['ja-JP'], subtitles: [] } },
    ],
  });
  const cards = page.locator('.home-anime-grid .anime-card');
  const badge = cards.first().locator('[data-languages]');
  await expect(badge).toHaveText('EN');
  await expect(badge.locator('svg')).toHaveCount(1);
  await expect(badge).toHaveCSS('color', 'rgb(170, 170, 170)');
  await badge.hover();
  await expect(page.getByRole('tooltip')).toHaveText(
    'Available with American English subtitles. Availability varies by episode.'
  );
  await expect(badge).toHaveCSS('color', 'rgb(170, 170, 170)');
  await expect(cards.nth(1).locator('[data-languages] span')).toHaveText(['EN', 'EN']);
  await expect(cards.nth(2).locator('[data-languages]')).toHaveCount(0);
});

test('recent releases page in both directions and library filters keep the correct titles', async ({
  page,
}) => {
  await library(page);
  const previous = page.getByRole('button', { name: 'Previous Recently Added' });
  const next = page.getByRole('button', { name: 'Next Recently Added' });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect(previous).toBeDisabled();
  await page.getByRole('button', { name: 'Movies', exact: true }).click();
  await expect(page.locator('.home-anime-grid .anime-card-title')).toHaveText(['Title 2']);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.locator('.home-anime-grid .anime-card')).toHaveCount(titles.length);
});

test('All Anime shows four rows of five and pages independently of the other shelves', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 960 });
  const items = numberedTitles(22);
  await library(page, { items: [...items].reverse() });
  const section = page.getByRole('region', { name: 'All Anime' });
  const cards = section.locator('.anime-card');
  const names = section.locator('.anime-card-title');
  const previous = section.getByRole('button', { name: 'Previous All Anime page' });
  const next = section.getByRole('button', { name: 'Next All Anime page' });
  const pages = section.getByRole('navigation');
  await expect(names).toHaveText(items.slice(0, 20).map((item) => item.title));
  const layout = await cards.evaluateAll((nodes) => [
    new Set(nodes.map((node) => node.offsetLeft)).size,
    new Set(nodes.map((node) => node.offsetTop)).size,
  ]);
  expect(layout).toEqual([5, 4]);
  await expect(previous).toBeDisabled();
  await expect(pages.locator('[aria-current]')).toHaveText('1');
  await next.click();
  await expect(names).toHaveText(['Story 021', 'Story 022']);
  await expect(next).toBeDisabled();
  await expect(pages.locator('[aria-current]')).toHaveText('2');
  await previous.click();
  await expect(cards).toHaveCount(20);
  await pages.getByRole('button', { name: 'Page 2' }).click();
  await expect(section.getByRole('heading')).toBeInViewport();
  await expect(names).toHaveText(['Story 021', 'Story 022']);
  await section.getByRole('button', { name: 'Movies' }).click();
  await expect(names).toHaveText(['Story 022']);
  await expect(pages).toHaveCount(0);
  await section.getByRole('button', { name: 'All', exact: true }).click();
  await expect(pages.locator('[aria-current]')).toHaveText('1');
  const recent = page.getByRole('region', { name: 'Recently Added' });
  await expect(recent.locator('.anime-card-title').first()).toHaveText('Story 022');
});

test('Back from a title restores the All Anime page, filter and reading position', async ({ page }) => {
  const items = numberedTitles(43);
  await page.route('**/api/anime/36?*', (route) =>
    route.fulfill({ json: { ...items[35], episodes: [], studios: [] } })
  );
  await library(page, { items });
  const section = page.getByRole('region', { name: 'All Anime' });
  const series = section.getByRole('button', { name: 'Series', exact: true });
  await series.click();
  await section.getByRole('button', { name: 'Next All Anime page' }).click();
  const title = section.getByRole('link', { name: 'Story 036', exact: true });
  await title.click();
  await expect(page).toHaveURL(/\/anime\/36$/);
  await page.goBack();
  await expect(series).toHaveAttribute('aria-pressed', 'true');
  await expect(section.locator('[aria-current]')).toHaveText('2');
  await expect(title).toBeInViewport();
});

test('All Anime can jump beyond the 100 most recent titles and retry a failed page', async ({ page }) => {
  const items = numberedTitles(162);
  const queries = [];
  await library(page, {
    items,
    libraryPage(route, params) {
      queries.push(Object.fromEntries(params));
      const number = Number(params.get('page'));
      if (number === 9 && queries.filter((q) => q.page === '9').length === 1) {
        return route.fulfill({ status: 503, json: { error: 'Temporary error' } });
      }
      const limit = Number(params.get('limit'));
      const anime = params.get('filter') === 'Movies' ? items.slice(-1) : items;
      return route.fulfill({
        json: {
          anime: anime.slice((number - 1) * limit, number * limit),
          filters: ['All', 'Series', 'Movies'],
          page: number,
          totalPages: Math.ceil(anime.length / limit),
          total: anime.length,
        },
      });
    },
  });
  const section = page.getByRole('region', { name: 'All Anime' });
  const pages = section.getByRole('navigation');
  const names = section.locator('.anime-card-title');
  await expect(pages.getByRole('button')).toHaveCount(6);
  await pages.getByRole('button', { name: 'Page 9' }).click();
  await section.getByRole('button', { name: 'Try Again' }).click();
  await expect(names).toHaveText(['Story 161', 'Story 162']);
  expect(queries.at(-1)).toMatchObject({
    group: 'series',
    sort: 'title',
    order: 'ASC',
    filter: 'All',
    page: '9',
    limit: '20',
  });
  await section.getByRole('button', { name: 'Movies' }).click();
  await expect(names).toHaveText(['Story 162']);
  expect(queries.at(-1)).toMatchObject({ filter: 'Movies', page: '1' });
});

test('search shortcut and Enter refresh Browse even when already on it', async ({ page }) => {
  await library(page);
  const search = page.getByRole('combobox', { name: 'Search anime' });
  for (const query of ['First Story', 'Title 14']) {
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await search.fill(query);
    await search.press('Enter');
    await expect(page.getByRole('searchbox')).toHaveValue(query);
    await expect(page.locator('.anime-grid .anime-card-title')).toHaveText([query]);
  }
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('searchbox')).toBeEmpty();
  await expect(page.locator('.anime-grid .anime-card')).toHaveCount(titles.length);
});

test('the library stays usable if history and watchlist requests fail', async ({ page }) => {
  await page.route('**/api/anime?*', (route) => route.fulfill({ json: { anime: titles } }));
  await page.route(/\/api\/(history|watchlist)$/, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto('/');
  await expect(page.locator('.hero').getByRole('link', { name: 'Watch Now' })).toHaveAttribute(
    'href',
    '/watch/1/4'
  );
  await expect(page.locator('.home-anime-grid .anime-card')).toHaveCount(titles.length);
  await expect(page.getByText('Watchlist status could not be loaded.')).toBeVisible();
  await expect(page.getByText('Continue Watching could not be loaded.')).toBeVisible();
  await expect(page.getByRole('button', { name: /to Watchlist/ })).toHaveCount(0);
});

test.describe('touch layout', () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true });
  test('All Anime keeps four rows, usable arrows and the current title across resizes', async ({ page }) => {
    await library(page, { items: numberedTitles(22) });
    const section = page.getByRole('region', { name: 'All Anime' });
    const cards = section.locator('.anime-card');
    await expect(cards).toHaveCount(8);
    await section.getByRole('button', { name: 'Next All Anime page' }).tap();
    await expect(section.locator('.anime-card-title').first()).toHaveText('Story 009');
    await section.getByRole('button', { name: 'Next All Anime page' }).tap();
    await expect(cards).toHaveCount(6);
    await expect(section.locator('[aria-current]')).toHaveText('3');
    await page.setViewportSize({ width: 768, height: 980 });
    await expect(section.locator('[aria-current]')).toHaveText('2');
    await expect(section.locator('.anime-card-title').first()).toHaveText('Story 017');
    await section.getByRole('button', { name: 'Previous All Anime page' }).tap();
    await expect(cards).toHaveCount(16);
  });
  test('long titles, genre links and mobile navigation fit a narrow screen', async ({ page }) => {
    await library(page, {
      items: [
        { ...titles[0], title: 'An exceptionally long title for a small screen'.repeat(2) },
        ...titles.slice(1),
      ],
    });
    await expect(page.locator('.hero').getByRole('link', { name: 'Watch Now' })).toBeInViewport();
    await expect(
      page
        .getByRole('region', { name: 'Recently Added' })
        .getByRole('button', { name: /Add .* to Watchlist/ })
        .first()
    ).toBeVisible();
    await page.getByRole('button', { name: 'Open navigation menu' }).tap();
    await expect(page.getByRole('link', { name: 'Watchlist' })).toBeVisible();
    await page.getByRole('button', { name: 'Close navigation menu' }).tap();
    await page.locator('.hero').getByRole('link', { name: 'Adventure' }).tap();
    await expect(page).toHaveURL(/browse\?genre=Adventure/);
    await expect(page.getByRole('combobox', { name: 'Filter by genre' })).toHaveValue('Adventure');
    await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
  });
});
