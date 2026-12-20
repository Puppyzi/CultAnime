import { expect, test } from '@playwright/test';

const anime = {
  id: 201,
  title: 'Night Sky',
  format: 'TV',
  genres: ['Adventure'],
  rating: 88,
  cover_image: '/window.svg',
  banner_image: '/globe.svg',
  episode_count: 12,
};

function episode(number, completed = false) {
  return {
    id: number,
    episode_id: 100 + number,
    anime_id: anime.id,
    episode_number: number,
    season_number: 1,
    title: anime.title,
    episode_title: 'The Sky ' + number,
    duration: 1380,
    progress: completed ? 1380 : 450,
    completed: Number(completed),
    updated_at: '2026-10-13 18:05:00',
    air_date: '2024-03-30',
    overview: 'An adventure under the stars.',
  };
}

async function fixture(page, entries = [episode(2), episode(1, true)], saved = []) {
  const changes = [];
  await page.route('**/api/anime?*', (route) => route.fulfill({ json: { anime: [anime], total: 1 } }));
  await page.route('**/api/thumbnail/**', (route) =>
    route.fulfill({ path: 'public/window.svg', contentType: 'image/svg+xml' })
  );
  await page.route('**/api/watchlist*', (route) => {
    if (route.request().method() === 'POST') changes.push(route.request().postDataJSON());
    return route.fulfill({ json: { watchlist: saved } });
  });
  await page.route('**/api/history*', (route) => {
    const req = route.request();
    const params = new URL(req.url()).searchParams;
    if (req.method() === 'GET') {
      if (params.get('scope') === 'all') {
        const offset = Number(params.get('offset') || 0);
        return route.fulfill({
          json: { history: entries.slice(offset, offset + 40), hasMore: entries.length > offset + 40 },
        });
      }
      return route.fulfill({ json: { history: entries.filter((entry) => !entry.completed).slice(0, 20) } });
    }
    const body = req.postDataJSON();
    changes.push(body);
    if (req.method() === 'DELETE')
      entries = entries.filter((entry) => !body.clearAll && entry.episode_id !== body.episode_id);
    if (req.method() === 'POST')
      Object.assign(
        entries.find((entry) => entry.episode_id === body.episode_id),
        body
      );
    return route.fulfill({ json: { success: true } });
  });
  return changes;
}

test('View History opens the most recent plays and two linked list tabs', async ({ page }) => {
  await fixture(page);
  await page.goto('/');
  const view = page.getByRole('link', { name: 'View History' });
  await expect(view).toHaveAttribute('href', '/history');
  await expect(view).toHaveCSS('color', 'rgb(153, 153, 153)');
  await view.hover();
  await expect(view).toHaveCSS('color', 'rgb(255, 255, 255)');
  await view.click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByRole('heading', { name: 'My Lists' })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'My Lists' });
  await expect(tabs.getByRole('link')).toHaveText(['Watchlist', 'History']);
  await expect(tabs.getByRole('link', { name: 'History' })).toHaveAttribute('aria-current', 'page');
  const cards = page.getByRole('region', { name: 'Most Recent' }).getByRole('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('23m');
  await expect(cards.first().locator('time[datetime$="Z"]')).toHaveAttribute(
    'datetime',
    '2026-10-13T18:05:00.000Z'
  );
  const replay = cards.last().getByRole('link', { name: /Watch again/ });
  await expect(replay).toHaveAttribute('href', '/watch/201/1');
  await tabs.getByRole('link', { name: 'Watchlist' }).click();
  await expect(page).toHaveURL(/\/watchlist$/);
  await expect(tabs.getByRole('link', { name: 'Watchlist' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Go to home feed' })).toHaveAttribute('href', '/');
  await expect.poll(() => page.locator('main img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.goBack();
  await expect(cards).toHaveCount(2);
  await page.reload();
  await expect(cards).toHaveCount(2);
});

test('History keeps the thumbnail and date visible while revealing runtime and the Remove tooltip', async ({
  page,
}) => {
  const changes = await fixture(page, [{ ...episode(1, true), duration: 1440 }, episode(2)]);
  await page.goto('/history');
  const card = page.getByRole('article').first();
  const watched = card.getByText('Watched', { exact: true });
  const duration = card.getByText('24m');
  const trash = card.getByRole('button', { name: /Remove Night Sky/ });
  const tip = page.getByRole('tooltip', { name: 'Remove' });
  await expect(watched).toBeVisible();
  await expect(duration).toBeHidden();
  await card.locator('img').hover();
  await expect.poll(() => card.evaluate((node) => getComputedStyle(node, '::before').opacity)).toBe('1');
  await expect(duration).toBeVisible();
  await expect(watched).toBeHidden();
  await expect(card.getByRole('heading')).toHaveText('S1 E1 – The Sky 1');
  await expect(card.locator('time')).toBeVisible();
  await expect(card.getByText('An adventure under the stars.')).toHaveCount(0);
  await expect(tip).toBeHidden();
  await trash.hover();
  await expect(tip).toBeVisible();
  await expect(trash).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(duration).toBeVisible();
  const bounds = await tip.boundingBox();
  const icon = await trash.locator('svg').boundingBox();
  expect(bounds.y + bounds.height).toBeLessThan(icon.y);
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  await expect(watched).toBeVisible();
  await expect(duration).toBeHidden();
  await card.getByRole('link').focus();
  await page.keyboard.press('Tab');
  await expect(trash).toBeFocused();
  await expect(tip).toBeVisible();
  await expect(duration).toBeVisible();
  expect(changes).toEqual([]);
});

test('mark as watched updates Continue Watching and keeps a replay in History', async ({ page }) => {
  const changes = await fixture(page);
  await page.goto('/');
  const row = page.getByRole('region', { name: 'Continue Watching' });
  const options = row.getByRole('button', { name: /Options for/ });
  await options.click();
  await expect(row.getByText('Mark as Watched')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row.getByText('Mark as Watched')).toBeHidden();
  await options.click();
  await row.getByText('Mark as Watched').click();
  await expect(row).toHaveCount(0);
  expect(changes).toEqual([
    { episode_id: 102, anime_id: 201, duration: 1380, progress: 1380, completed: true },
  ]);
  await page.goto('/history');
  await expect(page.getByText('Watched', { exact: true })).toHaveCount(2);
});

test('named seasons, long movies and failed updates retain their correct cards', async ({ page }) => {
  await fixture(page, [
    { ...episode(1), season_label: 'First Story' },
    { ...episode(2), title: 'An Evening', format: 'MOVIE', duration: 8640 },
  ]);
  await page.route('**/api/history', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 503, json: { error: 'Could not save progress.' } })
      : route.fallback()
  );
  await page.goto('/');
  const row = page.getByRole('region', { name: 'Continue Watching' });
  await expect(row.locator('h3')).toHaveText(['E1 – The Sky 1', 'An Evening']);
  await expect(row.getByText('2h 24m')).toBeVisible();
  await row.getByRole('button', { name: /Options for Night Sky/ }).click();
  await row.getByRole('button', { name: 'Mark as Watched' }).click();
  await expect(page.getByText('Could not save progress.')).toBeVisible();
  await expect(row.getByRole('article')).toHaveCount(2);
});

test('individual and confirmed bulk deletion only affect history', async ({ page }) => {
  const changes = await fixture(page, undefined, [{ ...anime, id: 19, anime_id: 201 }]);
  await page.goto('/history');
  await page.getByRole('button', { name: /Remove Night Sky E2/ }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  const clear = page
    .getByRole('region', { name: 'Most Recent' })
    .getByRole('button', { name: 'Clear History' });
  await clear.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(changes).toEqual([{ episode_id: 102 }]);
  await clear.click();
  await dialog.getByRole('button', { name: 'Clear History' }).click();
  await expect(page.getByText(/Your history is empty/)).toBeVisible();
  expect(changes).toEqual([{ episode_id: 102 }, { clearAll: true }]);
  await page.getByRole('navigation', { name: 'My Lists' }).getByRole('link', { name: 'Watchlist' }).click();
  await expect(page.getByRole('article').getByRole('heading')).toHaveText('Night Sky');
});

test('Watchlist retains saved shows, movies and individual episodes', async ({ page }) => {
  const changes = await fixture(
    page,
    [],
    [
      { ...anime, id: 11, anime_id: 201, added_at: '2026-10-15' },
      { ...anime, id: 12, title: 'An Evening', anime_id: 202, format: 'MOVIE', added_at: '2026-10-14' },
      { ...episode(3), id: 13, playback: { id: 103, anime_id: 201, episode_number: 3, duration: 1380 } },
    ]
  );
  await page.goto('/watchlist');
  await expect(page.locator('main h2')).toHaveText('Recent Activity');
  const titles = page.getByRole('article').getByRole('heading');
  await expect(titles).toHaveText(['Night Sky', 'An Evening', 'Night Sky']);
  await expect(page.getByRole('link', { name: /E3 – The Sky 3/ })).toHaveAttribute('href', '/watch/201/3');
  await page.getByRole('button', { name: /Remove Night Sky E3 from Watchlist/ }).click();
  await expect(titles).toHaveText(['Night Sky', 'An Evening']);
  expect(changes).toEqual([{ anime_id: 201, episode_id: 103, action: 'remove' }]);
});

test.describe('touch lists', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 780 } });
  test('the menu stays in view and older history entries can be loaded', async ({ page }) => {
    await fixture(
      page,
      Array.from({ length: 41 }, (_, index) => episode(index + 1))
    );
    await page.goto('/');
    const row = page.getByRole('region', { name: 'Continue Watching' });
    await row
      .getByRole('button', { name: /Options for/ })
      .first()
      .tap();
    const menu = row.getByRole('button', { name: 'Mark as Watched' });
    await expect(menu).toBeInViewport();
    const box = await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    await row.getByRole('heading', { name: 'Continue Watching' }).tap();
    await row.getByRole('link', { name: 'View History' }).tap();
    await expect(page.getByRole('article')).toHaveCount(40);
    await page.getByRole('button', { name: 'Show more' }).tap();
    await expect(page.getByRole('article')).toHaveCount(41);
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
  });
});
