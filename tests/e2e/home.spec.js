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

async function library(page, { history = [], items = titles } = {}) {
  const changes = [];
  await page.route('**/api/anime?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const query = params.get('q') || '';
    const anime = items.filter((item) => item.title.toLowerCase().includes(query.toLowerCase()));
    return route.fulfill({ json: { anime, total: anime.length } });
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
