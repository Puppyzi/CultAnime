import { expect, test } from '@playwright/test';

const english = { audio: ['ja', 'en'], subtitles: ['en', 'fr'] };
const original = { audio: ['ja'], subtitles: ['de'] };
const seasons = [1, 3].map((n) => ({
  id: 800 + n,
  title: 'Test Show',
  season_label: 'Season ' + n,
  season_number: n,
  episode_count: 2,
  genres: ['Comedy'],
  format: 'TV',
  cover_image: '/window.svg',
  rating: 80,
  library_media: JSON.stringify({ tmdb: 555, primary: 'image', logo: 'logo' }),
  description: 'A tale of adventure.',
  languages: english,
  episodes: [english, n === 1 ? original : { audio: ['ja'], subtitles: ['en'] }].map((languages, i) => ({
    id: n * 10 + i,
    episode_number: i + 1,
    title: 'Chapter ' + (i + 1),
    overview: 'An episode overview ' + i,
    air_date: '2024-03-30',
    duration: 1380,
    completed: n === 3 && i === 1,
    languages,
  })),
}));

async function library(page) {
  const changes = [];
  await page.route('**/api/anime?*', (route) =>
    route.fulfill({
      json: { anime: [{ ...seasons[0], episodes: undefined, season_count: 2, episode_count: 4 }], total: 1 },
    })
  );
  await page.route('**/api/anime/801*', (route) => route.fulfill({ json: { ...seasons[0], seasons } }));
  await page.route('**/api/artwork/**', (route) =>
    route.request().url().includes('/poster?')
      ? route.fulfill({ status: 404 })
      : route.fulfill({ path: 'public/window.svg', contentType: 'image/svg+xml' })
  );
  await page.route('**/api/thumbnail/**', (route) =>
    route.fulfill({ path: 'public/window.svg', contentType: 'image/svg+xml' })
  );
  await page.route('**/api/watchlist', (route) => {
    if (route.request().method() === 'POST') changes.push(route.request().postDataJSON());
    return route.fulfill({ json: { watchlist: [] } });
  });
  return changes;
}

async function hoverPreview(card, preview) {
  await card.locator('img').hover();
  // Check the transition itself so this stays reliable even on slow CI machines.
  const timing = await preview.evaluate((panel) => {
    const style = getComputedStyle(panel);
    return {
      property: style.transitionProperty,
      delay: parseFloat(style.transitionDelay),
      duration: parseFloat(style.transitionDuration),
    };
  });
  expect(timing.property).toBe('opacity');
  expect(timing.delay).toBeGreaterThan(0);
  expect(timing.delay).toBeLessThan(0.1);
  expect(timing.duration).toBeGreaterThan(timing.delay);
  await expect(preview).toHaveCSS('opacity', '1');
}

test('poster fallback, language help, episode picker and series navigation', async ({ page }) => {
  const changes = await library(page);
  await page.goto('/browse');
  const card = page.locator('.anime-card');
  await expect(card.locator('img')).toHaveAttribute('src', /primary\?v=image/);
  await expect(card.locator('.anime-card-image-wrap')).toHaveCSS('border-radius', '0px');
  const badge = card.locator('[data-languages]');
  await expect(badge.locator('span')).toHaveText(['EN', 'EN']);
  await badge.hover();
  await expect(page.getByRole('tooltip')).toHaveText(
    'Available in American English dub and with American English and French subtitles. Availability varies by episode.'
  );
  await page.mouse.move(0, 0);
  await hoverPreview(card, card.getByText('A tale of adventure.').locator('..'));
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  await card.getByRole('button', { name: 'Save an episode of Test Show' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /E2/ }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(changes).toEqual([{ anime_id: 803, episode_id: 31, action: 'add' }]);
  await card.getByRole('link', { name: 'Test Show' }).click();
  await expect(page.getByRole('heading', { name: 'Test Show', exact: true })).toBeVisible();
  await expect(page.locator('h1 img')).toHaveAttribute('src', /logo/);
});

test('hover shows an episode summary and play action while the language row has independent help', async ({
  page,
}) => {
  await library(page);
  await page.goto('/anime/801');
  const episode = page.getByRole('article').first();
  await episode.locator('[data-languages]').hover();
  await expect(page.getByRole('tooltip')).toHaveText(
    'Available in American English dub and with American English and French subtitles.'
  );
  await page.mouse.move(0, 0);
  await hoverPreview(episode, episode.locator('time').locator('..'));

  await expect(episode.locator('time')).toHaveText('03/30/2024');
  await expect(episode).toContainText('An episode overview 0');
  await expect(episode).toContainText('23m');
  await expect(episode.getByText('Play S1 E1')).toBeVisible();
  await expect(episode.locator('a')).toHaveAttribute('href', '/watch/801/1');
  await episode.getByText('Play S1 E1').click({ trial: true });
});

test('watched cards show the replay action and just the subtitle badge for Japanese audio', async ({
  page,
}) => {
  await library(page);
  await page.goto('/anime/801?season=803');
  const episode = page.getByRole('article').nth(1);
  await expect(episode.getByText('Watched', { exact: true })).toBeVisible();
  await expect(episode).not.toContainText('23m');
  await expect(page.getByRole('article').first()).toContainText('23m');
  const badge = episode.locator('[data-languages]');
  await expect(badge).toHaveText('EN');
  await expect(badge.locator('svg')).toHaveCount(1);
  await badge.hover();
  await expect(badge).toHaveCSS('color', 'rgb(170, 170, 170)');
  await expect(page.getByRole('tooltip')).toHaveText('Available with American English subtitles.');
  await hoverPreview(episode, episode.locator('time').locator('..'));
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(episode).toContainText('An episode overview 1');
  await expect(episode.getByText('Watch Again E2')).toHaveCSS('text-transform', 'uppercase');
  await expect(episode.getByRole('link', { name: /Watch again/ })).toHaveAttribute('href', '/watch/803/2');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Audio' }).getByLabel('Japanese')).toBeVisible();
});

test('filter combinations, persistent sorting and nonconsecutive season controls', async ({ page }) => {
  await library(page);
  await page.goto('/anime/801');
  const episodes = page.locator('.episode-item');
  await page.getByRole('button', { name: 'Sort' }).click();
  await page.getByRole('button', { name: 'Newest' }).click();
  await expect(episodes.first()).toHaveAttribute('href', '/watch/801/2');
  await page.reload();
  await expect(episodes.first()).toHaveAttribute('href', '/watch/801/2');
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await filter.click();
  await page.getByRole('group', { name: 'Audio' }).getByLabel('English').check();
  await page.getByRole('button', { name: 'Apply Filter' }).click();
  await expect(episodes).toHaveCount(1);
  await expect(episodes).toHaveAttribute('href', '/watch/801/1');
  await filter.click();
  await page.getByRole('group', { name: 'Subs/CC' }).getByLabel('German').check();
  await page.getByRole('button', { name: 'Apply Filter' }).click();
  await expect(page.getByText('No episodes match these languages.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(episodes).toHaveCount(2);
  const next = page.getByRole('button', { name: 'Next season' });
  const prev = page.getByRole('button', { name: 'Previous season' });
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(episodes.first()).toHaveAttribute('href', '/watch/803/2');
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(page).toHaveURL(/season=801/);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 780 } });
  test('touch users can view details, filter and save an episode without horizontal overflow', async ({
    page,
  }) => {
    const changes = await library(page);
    await page.goto('/anime/801');
    const tools = page.getByRole('button', { name: 'Options for S1 E1' });
    await tools.tap();
    await page.getByRole('button', { name: 'Show details' }).tap();
    await expect(page.getByText('An episode overview 0').locator('..')).toHaveCSS('opacity', '1');
    await tools.tap();
    await page.getByRole('button', { name: 'Add to Watchlist', exact: true }).tap();
    await expect.poll(() => changes).toEqual([{ anime_id: 801, episode_id: 10, action: 'add' }]);
    await page.getByRole('button', { name: 'Filter', exact: true }).tap();
    const box = await page.locator('form').filter({ hasText: 'Apply Filter' }).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    await page.getByRole('radio', { name: 'German' }).tap();
    await page.getByRole('button', { name: 'Apply Filter' }).tap();
    await expect(page.locator('.episode-item')).toHaveAttribute('href', '/watch/801/2');
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test('the Index alphabet stays in complete rows at desktop, tablet and phone widths', async ({ page }) => {
  await page.goto('/anime-index');
  const letters = page.getByRole('navigation', { name: 'Anime index letters' });
  await expect(letters.getByRole('link', { name: 'All', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );
  for (const [width, perRow] of [
    [1440, 28],
    [900, 14],
    [360, 7],
  ]) {
    await page.setViewportSize({ width, height: 800 });
    const rows = await letters.evaluate((nav) => {
      const counts = new Map();
      for (const item of nav.children) {
        counts.set(item.offsetTop, (counts.get(item.offsetTop) || 0) + 1);
      }
      return Array.from(counts.values());
    });
    expect(rows).toEqual(Array(28 / perRow).fill(perRow));
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
