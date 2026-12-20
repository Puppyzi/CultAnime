import { expect, test } from '@playwright/test';

const titles = [
  {
    title: 'Night Sky',
    added_at: '2026-04-02',
    updated_at: '2026-04-03',
    languages: { audio: ['ja', 'en'], subtitles: ['en'] },
  },
  {
    title: 'Autumn',
    format: 'MOVIE',
    added_at: '2026-04-06',
    updated_at: '2026-04-01',
    watched_at: '2026-04-07',
    languages: { audio: ['en'], subtitles: [] },
  },
  {
    title: 'Rainy Days',
    added_at: '2026-04-01',
    updated_at: '2026-04-05',
    watched_at: '2026-04-08',
    languages: { audio: ['ja-JP'], subtitles: ['en'] },
  },
];

async function load(page) {
  const mutations = [];
  let watchlist = titles.map((title, i) => ({
    id: i + 11,
    anime_id: i + 21,
    format: 'TV',
    cover_image: '/window.svg',
    library_media: '{"logo":"abc"}',
    favorite: false,
    playback: {
      id: i + 31,
      anime_id: i + 21,
      episode_number: i + 1,
      duration: 1440,
      completed: i === 1,
      progress: i === 2 ? 100 : 0,
    },
    ...title,
  }));
  await page.route('**/api/watchlist*', (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: { watchlist } });
    const body = request.postDataJSON();
    mutations.push(body);
    if (request.method() === 'PATCH')
      watchlist.find((entry) => entry.id === body.id).favorite = body.favorite;
    if (request.method() === 'POST')
      watchlist = watchlist.filter((entry) => entry.anime_id !== body.anime_id);
    return route.fulfill({ json: { success: true } });
  });
  await page.route('**/api/thumbnail/**', (route) =>
    route.fulfill({ path: 'public/globe.svg', contentType: 'image/svg+xml' })
  );
  await page.route('**/api/artwork/**', (route) =>
    route.fulfill({ path: 'public/window.svg', contentType: 'image/svg+xml' })
  );
  await page.goto('/watchlist');
  await expect(page.getByRole('article')).toHaveCount(3);
  return mutations;
}

test('Watchlist previews stay on the card for language and remove tooltips', async ({ page }) => {
  const changes = await load(page);
  const card = page.getByRole('article').filter({ hasText: 'Night Sky' });
  const play = card.getByRole('link', { name: 'Night Sky, Start Watching: E1' });
  await expect(play).toHaveAttribute('href', '/watch/21/1');
  await expect(card.getByRole('heading').getByRole('link')).toHaveAttribute('href', '/anime/21');
  const preview = card.getByText('24m').locator('..');
  await expect(preview).toHaveCSS('opacity', '0');
  await expect(preview.locator('img')).toHaveAttribute('src', /thumbnail\/31\?/);
  await expect(card.locator('img[src*="logo"]')).toHaveCount(1);
  const rect = await card.boundingBox();
  await play.hover();
  await expect(preview).toHaveCSS('opacity', '1');
  const badges = card.locator('[data-languages]');
  await expect(badges).toHaveText('EN EN');
  const color = await badges.evaluate((el) => getComputedStyle(el).color);
  await badges.hover();
  await expect(badges).toHaveCSS('color', color);
  await expect(page.getByRole('tooltip')).toHaveText(
    'Available in American English dub and with American English subtitles.'
  );
  const trash = card.getByRole('button', { name: 'Remove Night Sky from Watchlist' });
  await trash.hover();
  await expect(page.getByRole('tooltip')).toHaveText('Remove');
  await expect(preview).toHaveCSS('opacity', '1');
  expect(await card.boundingBox()).toEqual(rect);
  await page.getByRole('heading', { name: 'My Lists' }).hover();
  await expect(preview).toHaveCSS('opacity', '0');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await trash.focus();
  await expect(page.getByRole('tooltip')).toHaveText('Remove');
  await expect(preview).toHaveCSS('opacity', '1');
  await trash.click();
  await expect(card).toHaveCount(0);
  expect(changes).toEqual([{ anime_id: 21, action: 'remove' }]);
  await expect(page.getByText('Continue Watching: E3')).toBeVisible();
  await expect(page.getByText('Watch Again', { exact: true })).toBeVisible();
});

test('sorts by activity, updates, plays, date added and title in both directions', async ({ page }) => {
  await load(page);
  const headings = page.getByRole('article').getByRole('heading');
  const sort = page.getByRole('button', { name: /Sort by/ });
  const radio = (name) => page.getByRole('radio', { name, exact: true });
  await expect(headings).toHaveText(['Rainy Days', 'Autumn', 'Night Sky']);
  await sort.hover();
  await expect(sort).toHaveCSS('background-color', 'rgb(38, 38, 38)');
  await sort.click();
  await expect(radio('Recent Activity')).toBeChecked();
  await expect(radio('Newest')).toBeChecked();
  await radio('Updated').check();
  await expect(headings).toHaveText(['Rainy Days', 'Night Sky', 'Autumn']);
  await radio('Watched').check();
  await radio('Oldest').check();
  await expect(headings).toHaveText(['Autumn', 'Rainy Days', 'Night Sky']);
  await radio('Added').check();
  await expect(headings).toHaveText(['Rainy Days', 'Night Sky', 'Autumn']);
  await radio('Newest').check();
  await expect(headings).toHaveText(['Autumn', 'Night Sky', 'Rainy Days']);
  await radio('Alphabetical').check();
  await expect(page.locator('main h2')).toHaveText('Alphabetical');
  await expect(headings).toHaveText(['Autumn', 'Night Sky', 'Rainy Days']);
  await radio('Z–A').check();
  await expect(headings).toHaveText(['Rainy Days', 'Night Sky', 'Autumn']);
  await page.keyboard.press('Escape');
  await expect(sort).toBeFocused();
  await expect(sort).toHaveAttribute('aria-expanded', 'false');
});

test('favorites survive reloading and can be combined with track and media filters', async ({ page }) => {
  const changes = await load(page);
  const heart = page.getByRole('button', { name: 'Favorite Night Sky' });
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  const headings = page.getByRole('article').getByRole('heading');
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await page.getByRole('button', { name: /Sort by/ }).click();
  await filter.click();
  await expect(page.getByRole('radio', { name: 'Updated' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Dubbed' }).check();
  await expect(headings).toHaveText(['Autumn', 'Night Sky']);
  await page.getByRole('radio', { name: 'Movies' }).check();
  await expect(headings).toHaveText(['Autumn']);
  await page.getByRole('radio', { name: 'Series' }).check();
  await expect(headings).toHaveText(['Night Sky']);
  await page.getByRole('radio', { name: 'Subtitled' }).check();
  await expect(headings).toHaveText(['Rainy Days', 'Night Sky']);
  await page.getByRole('checkbox', { name: 'Favorites Only' }).check();
  await expect(headings).toHaveText(['Night Sky']);
  await page.getByRole('heading', { name: 'My Lists' }).click();
  await expect(filter).toHaveAttribute('aria-expanded', 'false');
  await heart.click();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(headings).toHaveCount(3);
  expect(changes).toEqual([
    { id: 11, favorite: true },
    { id: 11, favorite: false },
  ]);
});

test('failed saves leave the watchlist unchanged', async ({ page }) => {
  await load(page);
  await page.route('**/api/watchlist', (route) =>
    route.fulfill({ status: 503, json: { error: 'Watchlist offline.' } })
  );
  const heart = page.getByRole('button', { name: 'Favorite Night Sky' });
  await heart.click();
  await expect(page.getByText('Watchlist offline.')).toBeVisible();
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await expect(heart).toBeEnabled();
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('a new season changes the artwork without moving a viewer to a later episode', async ({ page }) => {
  const card = {
    id: 9,
    anime_id: 21,
    latest_season_id: 25,
    season_number: 3,
    title: 'Night Sky',
    format: 'TV',
    cover_image: '/window.svg',
    library_media: JSON.stringify({
      tmdb: 555,
      logo: 'show',
      primary: 'first',
      season: { id: 'abc', number: 3, logo: 'third', primary: 'current' },
    }),
    playback: { id: 31, anime_id: 21, season_number: 1, episode_number: 2, progress: 8 },
  };
  await page.route('**/api/watchlist*', (route) => route.fulfill({ json: { watchlist: [card] } }));
  await page.route('**/api/thumbnail/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/artwork/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return path.endsWith('/logo')
      ? route.fulfill({ path: 'public/globe.svg', contentType: 'image/svg+xml' })
      : route.fulfill({ status: 404 });
  });
  await page.goto('/watchlist');
  const entry = page.getByRole('article');
  await expect(entry.getByText('Season 3')).toBeVisible();
  await expect(entry.locator('img[src*="/25/logo"]')).toHaveCount(1);
  await expect(entry.locator('img[src="/window.svg"]')).toHaveCount(2);
  await expect(entry.getByRole('link', { name: /Continue Watching: S1 E2/ })).toHaveAttribute(
    'href',
    '/watch/21/2'
  );
  await expect(entry.getByRole('heading').getByRole('link')).toHaveAttribute('href', '/anime/21');
});

test('missing artwork and episodes fall back to the title and details page', async ({ page }) => {
  await page.route('**/api/watchlist*', (route) =>
    route.fulfill({
      json: {
        watchlist: [
          {
            id: 9,
            title: 'No Artwork',
            anime_id: 42,
            library_media: '{"logo":"absent"}',
            banner_image: '/missing-banner.svg',
          },
        ],
      },
    })
  );
  await page.route('**/api/artwork/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/missing-banner.svg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/watchlist');
  const card = page.getByRole('article');
  await expect(card.getByRole('link', { name: 'No Artwork, View details' })).toHaveAttribute(
    'href',
    '/anime/42'
  );
  await expect(card.locator('img').first()).toHaveAttribute('src', /placeholder\.svg/);
  await expect(card.locator('img[src*="thumbnail"]')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Remove No Artwork from Watchlist' })).toBeEnabled();
  await page.getByRole('button', { name: /Sort by/ }).click();
  await expect(page.getByRole('radio', { name: 'Oldest' })).toBeDisabled();
});

test.describe('touch watchlist', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 690 } });
  test('keeps both dropdowns and actions in view at phone widths', async ({ page }) => {
    await load(page);
    await page.getByRole('button', { name: /Sort by/ }).tap();
    await expect(page.getByRole('radio', { name: 'Alphabetical' })).toBeInViewport();
    await page.getByRole('button', { name: 'Filter', exact: true }).tap();
    await page.getByRole('radio', { name: 'Dubbed' }).tap();
    await expect(page.getByRole('article')).toHaveCount(2);
    await page.getByRole('heading', { name: 'My Lists' }).tap();
    const card = page.getByRole('article').filter({ hasText: 'Night Sky' });
    const badges = await card.locator('[data-languages]').boundingBox();
    const trash = await card.getByRole('button', { name: /Remove Night Sky/ }).boundingBox();
    expect(Math.abs(badges.y + badges.height / 2 - trash.y - trash.height / 2)).toBeLessThan(1);
    await page.getByRole('button', { name: 'Favorite Night Sky' }).tap();
    await expect(page.getByRole('button', { name: 'Favorite Night Sky' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});
