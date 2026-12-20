import { expect, test } from '@playwright/test';
import { preparePlayer } from '../helpers/player-fixture.mjs';

const season = (number, title = number === 1 ? 'Example' : 'Example Season ' + number) => ({
  id: 9000 + number,
  title,
  season_label: 'Season ' + number,
  description: 'Description for season ' + number,
  cover_image: '/season-' + number + '.png',
  banner_image: '/banner-' + number + '.png',
  episode_count: number === 1 ? 2 : 1,
  episodes_total: number === 1 ? 2 : 1,
  genres: ['Adventure'],
  studios: [],
  status: 'FINISHED',
  format: 'TV',
  year: 2020 + number,
  episodes: Array.from({ length: number === 1 ? 2 : 1 }, (_, i) => ({
    id: number * 100 + i,
    episode_number: i + 4,
    title: 'Season ' + number + ' episode ' + (i + 4),
  })),
});

async function fixture(page, seasons = [season(1), season(3)]) {
  const requests = [];
  const watchlist = [];
  // Serve the synthetic season artwork for both native and Next.js image URLs.
  await page.route(/(?:\/|%2F)(?:banner|season)-\d+\.png(?:&|$)/i, (route) =>
    route.fulfill({ path: 'public/placeholder.svg', contentType: 'image/svg+xml' })
  );
  await page.route('**/api/anime/900*', (route) => {
    requests.push(route.request().url());
    const id = Number(new URL(route.request().url()).pathname.split('/').pop());
    return route.fulfill({ json: { ...(seasons.find((item) => item.id === id) || seasons[0]), seasons } });
  });
  await page.route('**/api/watchlist', (route) => {
    if (route.request().method() === 'POST') watchlist.push(route.request().postDataJSON());
    return route.fulfill({ json: { watchlist: [] } });
  });
  await page.route('**/api/history', (route) => route.fulfill({ json: { history: [] } }));
  await page.route('**/api/thumbnail/**', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/download-series/*?metadata=1', (route) => {
    const animeId = Number(new URL(route.request().url()).pathname.split('/').pop());
    return route.fulfill({
      json: { animeId, totalSizeBytes: 1024, episodeCount: 1, filename: 'season.zip' },
    });
  });
  return { requests, watchlist };
}

test('series download verifies the active season and offers retry without starting a download', async ({
  page,
}) => {
  await fixture(page);
  let attempts = 0;
  await page.route('**/api/download-series/9001?metadata=1', (route) => {
    attempts += 1;
    return route.fulfill({
      json: {
        animeId: attempts === 1 ? 9003 : 9001,
        filename: 'Example.zip',
        episodeCount: 2,
        totalSizeBytes: attempts === 2 ? 0 : 15 * 1024 ** 3,
      },
    });
  });
  await page.goto('/anime/9001');
  const trigger = page.getByRole('button', { name: 'Download All', exact: true });
  const panel = page.getByRole('dialog', { name: 'Confirm series download' });
  await trigger.click();
  await expect(panel.getByRole('alert')).toContainText('did not match');
  await expect(panel.getByRole('link')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Retry' }).click();
  await expect(panel.getByRole('alert')).toContainText('file size');
  await expect(panel.getByRole('link')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Retry' }).click();
  await expect(panel).toContainText('2 episodes · 15 GB total');
  await expect(panel.getByRole('link', { name: 'Download ZIP' })).toHaveAttribute(
    'href',
    '/api/download-series/9001'
  );
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('episode download fits a phone and wraps a long file name', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await preparePlayer(page);
  const filename = 'ExtraLongMovieTitle'.repeat(6) + '.mkv';
  await page.route('**/api/download/9101?metadata=1', (route) =>
    route.fulfill({ json: { episodeId: 9101, filename, sizeBytes: 1024 ** 3 } })
  );
  await page.goto('/watch/9001/1');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Confirm episode download' });
  await expect(panel).toContainText(filename);
  await expect(panel.getByRole('link', { name: 'Download now' })).toHaveAttribute(
    'href',
    '/api/download/9101'
  );
  await expect
    .poll(() =>
      panel.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.left >= 0 &&
          rect.right <= innerWidth &&
          rect.top >= 0 &&
          rect.bottom <= innerHeight &&
          el.scrollWidth <= el.clientWidth
        );
      })
    )
    .toBe(true);
  await panel.getByRole('button', { name: 'Close download' }).click();
  await expect(panel).toBeHidden();
});

test('switches all season content instantly, preserving selection on refresh and back', async ({ page }) => {
  const { requests, watchlist } = await fixture(page);
  await page.goto('/anime/9001');
  await expect(page.getByRole('heading', { name: 'Example', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Select season: Season 1', exact: true }).click();
  await expect(page.getByRole('menuitemradio')).toHaveCount(2);
  await expect(page.getByRole('menuitemradio', { name: 'Season 1 2 Episodes' })).toBeVisible();
  await expect(page.getByRole('menuitemradio', { name: /Season 2/ })).toHaveCount(0);
  const before = requests.length;
  await page.getByRole('menuitemradio', { name: 'Season 3 1 Episode' }).click();
  await expect(page.getByRole('heading', { name: 'Example Season 3', exact: true })).toBeVisible();
  await expect(page.locator('.anime-detail-description')).toHaveText('Description for season 3');
  await expect(page.locator('.anime-detail-cover')).toHaveAttribute('src', '/season-3.png');
  await expect(page.locator('.anime-detail-banner-bg')).toHaveAttribute('style', /banner-3/);
  await expect(page.getByText(/^Episodes \(\d+\)$/)).toHaveCount(0);
  await expect(page.getByText('1 Episode', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Start Watching' })).toHaveAttribute('href', '/watch/9003/4');
  await expect(page.locator('.episode-item')).toHaveAttribute('href', '/watch/9003/4');
  expect(requests).toHaveLength(before);
  await page.getByRole('button', { name: '+ Add to Watchlist', exact: true }).click();
  await expect(page.getByRole('button', { name: '✓ In Watchlist', exact: true })).toBeVisible();
  expect(watchlist).toEqual([{ anime_id: 9003, action: 'add' }]);
  await page.getByRole('button', { name: 'Download All', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Download ZIP' })).toHaveAttribute(
    'href',
    '/api/download-series/9003'
  );
  await expect(page).toHaveURL(/season=9003/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Example Season 3', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Example', exact: true })).toBeVisible();
});

test('supports named seasons and keyboard selection on mobile without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const seasons = [
    season(1, 'Bakemonogatari'),
    season(2, 'Nisemonogatari'),
    season(3, 'Monogatari Series Second Season'),
  ].map((item, index) => ({ ...item, season_label: item.title, season_number: index + 1 }));
  await fixture(page, seasons);
  await page.goto('/anime/9001');
  const trigger = page.getByRole('button', { name: 'Select season: Bakemonogatari', exact: true });
  await expect(page.locator('.episode-item h3').first()).toHaveText('E4 – Season 1 episode 4');
  await expect(page.getByText(/^Episodes \(\d+\)$/)).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitemradio').first()).toBeFocused();
  await expect(page.getByRole('menuitemradio').first()).toHaveAccessibleName('Bakemonogatari 2 Episodes');
  await expect(page.getByRole('menuitemradio').nth(1)).toHaveAccessibleName('Nisemonogatari 1 Episode');
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitemradio').last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Monogatari Series Second Season', exact: true })
  ).toBeVisible();
  const selectedTrigger = page.getByRole('button', {
    name: 'Select season: Monogatari Series Second Season',
    exact: true,
  });
  await expect(selectedTrigger).toBeFocused();
  await selectedTrigger.click();
  const box = await page.getByRole('menu', { name: 'Available seasons' }).boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(selectedTrigger).toBeFocused();
});

test('Watch Again opens the completed episode from the start', async ({ page }) => {
  const first = season(1);
  first.episodes[0] = { id: 9101, episode_number: 1, title: 'Test episode 1', completed: true };
  await fixture(page, [first]);
  const state = await preparePlayer(page);
  await page.route('**/api/history?episode_id=9101', (route) =>
    route.fulfill({ json: { history: [{ progress: 29, duration: 30, completed: 1 }] } })
  );
  await page.goto('/anime/9001');
  const card = page.getByRole('article').first();
  await expect(card.getByText('Watched', { exact: true })).toBeVisible();
  await card.locator('img').hover();
  await card.getByText('Watch Again E1').click();
  await expect(page).toHaveURL(/\/watch\/9001\/1$/);
  const video = page.locator('[data-cultanime-player="videojs"] video');
  await expect.poll(() => video.evaluate((element) => element.readyState)).toBeGreaterThanOrEqual(2);
  expect(await video.evaluate((element) => element.currentTime)).toBeLessThan(5);
  expect(state.errors).toEqual([]);
});

test('desktop episode grid fits six wide thumbnails with even gutters', async ({ page }) => {
  // The 1920px desktop reference has 1905px of content beside the scrollbar.
  await page.setViewportSize({ width: 1905, height: 900 });
  const item = season(1);
  item.episodes = Array.from({ length: 7 }, (_, index) => ({
    id: 100 + index,
    episode_number: index + 1,
    title: 'Chapter ' + (index + 1),
    languages: { audio: ['ja', 'en'], subtitles: ['en'] },
  }));
  item.episode_count = item.episodes_total = item.episodes.length;
  await fixture(page, [item]);
  await page.route('**/api/thumbnail/**', (route) =>
    route.fulfill({ path: 'public/window.svg', contentType: 'image/svg+xml' })
  );
  await page.goto('/anime/9001');
  const thumbnails = page.getByRole('region', { name: 'Episodes' }).locator('article img');
  await expect(thumbnails).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
  const boxes = await thumbnails.evaluateAll((images) =>
    images.map((img) => img.getBoundingClientRect().toJSON())
  );
  const first = boxes[0];
  expect(Math.round(first.left)).toBe(80);
  expect(Math.round(first.width)).toBe(266);
  expect(Math.round(first.height)).toBe(150);
  for (let i = 1; i < 6; i++) {
    expect(boxes[i].top).toBe(first.top);
    expect(Math.round(boxes[i].left - boxes[i - 1].right)).toBe(30);
  }
  expect(Math.round(1905 - boxes[5].right)).toBe(80);
  expect(boxes[6].left).toBe(first.left);
  expect(Math.round(boxes[6].top - first.top)).toBe(275);
});

for (const number of [1, 2, 3]) {
  test(`season ${number} alone has a plain heading and no season controls`, async ({ page }) => {
    const item = season(number);
    await fixture(page, [
      { ...item, season_number: number, season_label: number === 2 ? item.title : item.season_label },
    ]);
    await page.goto('/anime/' + item.id);
    const section = page.getByRole('region', { name: 'Episodes' });
    await expect(section.getByRole('heading', { name: 'Season ' + number, exact: true })).toBeVisible();
    await expect(
      section.getByRole('button', { name: /Select season|Previous season|Next season/i })
    ).toHaveCount(0);
    await expect(section.getByRole('navigation')).toHaveCount(0);
    await expect(section.locator('.episode-item').first()).toHaveAttribute(
      'href',
      '/watch/' + item.id + '/4'
    );
    await expect(page.locator('footer')).not.toContainText('TMDB');
  });
}

test('only downloaded seasons 2 and 3 appear in the selector and navigation', async ({ page }) => {
  await fixture(
    page,
    [2, 3].map((number) => ({ ...season(number), season_number: number }))
  );
  await page.goto('/anime/9002');
  const trigger = page.getByRole('button', { name: /Select season/ });
  await expect(trigger).toContainText('Season 2');
  await trigger.click();
  await expect(page.getByRole('menuitemradio')).toHaveCount(2);
  await expect(page.getByRole('menuitemradio', { name: /Season 2/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', { name: /Season 3/ }).click();
  await expect(trigger).toContainText('Season 3');
  await expect(page.locator('.episode-item')).toHaveAttribute('href', '/watch/9003/4');
  await page.getByRole('button', { name: 'Previous season' }).click();
  await expect(trigger).toContainText('Season 2');
  await expect(page.getByRole('button', { name: 'Next season' })).toBeEnabled();
});

test.describe('touch season selection', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  for (const losesFocus of [false, true]) {
    test(`selects a season by tapping${losesFocus ? ' when touch clears focus' : ''}`, async ({ page }) => {
      await fixture(page);
      await page.goto('/anime/9001');
      await page.getByRole('button', { name: 'Select season: Season 1', exact: true }).tap();
      await expect(page.getByRole('menuitemradio').first()).toBeFocused();

      if (losesFocus) {
        // Reproduce browsers that blur the focused option without focusing the tapped button.
        await page.getByRole('menu').evaluate((menu) => {
          menu.addEventListener('pointerdown', () => document.activeElement.blur(), { once: true });
        });
      }

      await page.getByRole('menuitemradio', { name: 'Season 3 1 Episode' }).tap();
      await expect(page.getByRole('heading', { name: 'Example Season 3', exact: true })).toBeVisible();
      await expect(page).toHaveURL(/season=9003/);
      await expect(page.getByRole('menu')).toHaveCount(0);
      await expect(page.locator('.episode-item')).toHaveAttribute('href', '/watch/9003/4');

      const trigger = page.getByRole('button', { name: 'Select season: Season 3', exact: true });
      await trigger.tap();
      await page.getByRole('heading', { name: 'Example Season 3', exact: true }).tap();
      await expect(page.getByRole('menu')).toHaveCount(0);
      await trigger.tap();
      await page.getByRole('menuitemradio', { name: 'Season 1 2 Episodes' }).tap();
      await expect(page.getByRole('heading', { name: 'Example', exact: true })).toBeVisible();
    });
  }
});

test('detail pages never paint a fallback banner while the library backdrop loads', async ({ page }) => {
  await fixture(page, [{ ...season(1), library_media: '{"backdrop":"wide"}' }]);
  const fallbacks = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/banner-1.png')) fallbacks.push(request.url());
  });
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/artwork/9001/backdrop?*', async (route) => {
    await pending;
    await route.fulfill({ path: 'public/globe.svg', contentType: 'image/svg+xml' });
  });
  await page.goto('/anime/9001', { waitUntil: 'domcontentloaded' });
  const banner = page.locator('.anime-detail-banner-bg');
  const image = banner.locator('img');
  await expect(image).toHaveAttribute('src', '/api/artwork/9001/backdrop?v=wide');
  await expect(image).toHaveJSProperty('complete', false);
  await expect(banner).toHaveCSS('background-image', 'none');
  release();
  await image.evaluate((img) => img.decode());
  await expect(image).toBeVisible();
  await expect(banner).toHaveCSS('background-image', 'none');
  expect(fallbacks).toEqual([]);
});

test('a failed season backdrop tries the series before the fallback banner', async ({ page }) => {
  const item = {
    ...season(1),
    library_media: JSON.stringify({ backdrop: 'series', season: { number: 1, backdrop: 'season' } }),
  };
  await fixture(page, [item]);
  const requests = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/artwork/') || path === '/banner-1.png') requests.push(path);
  });
  await page.route('**/api/artwork/**', (route) => route.fulfill({ status: 404 }));
  await page.goto('/anime/9001');
  const banner = page.locator('.anime-detail-banner-bg');
  await expect(banner).toHaveCSS('background-image', /banner-1\.png/);
  await expect(banner.locator('img')).toHaveCount(0);
  await expect
    .poll(() => requests)
    .toEqual(['/api/artwork/9001/season-backdrop', '/api/artwork/9001/backdrop', '/banner-1.png']);
});

test('missing artwork keeps the hero and details usable without invalid image requests', async ({ page }) => {
  const missing = { ...season(1), banner_image: '', cover_image: '' };
  const coverOnly = { ...season(2), banner_image: '  ', cover_image: '/window.svg' };
  const both = { ...season(3), banner_image: '/globe.svg', cover_image: '/window.svg' };
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /src attribute|ReactDOM\.preload|missing required.*src/.test(message.text())
    ) {
      errors.push(message.text());
    }
  });
  await fixture(page, [missing]);
  await page.route('**/api/anime?*', (route) =>
    route.fulfill({ json: { anime: [missing, coverOnly, both], total: 3 } })
  );
  await page.goto('/');
  const hero = page.locator('.hero');
  await hero.getByRole('button', { name: 'Show Example Season 3' }).click();
  await expect(hero.locator('.hero-bg-image')).toHaveJSProperty(
    'src',
    new URL('/globe.svg', page.url()).href
  );
  await hero.getByRole('button', { name: 'Show Example Season 2' }).click();
  await expect(hero.locator('.hero-bg-image')).toHaveJSProperty(
    'src',
    new URL('/window.svg', page.url()).href
  );
  await hero.getByRole('button', { name: 'Show Example', exact: true }).click();
  await expect(hero.getByRole('heading')).toHaveText('Example');
  await expect(hero.locator('.hero-bg-image')).toHaveCount(0);
  await expect(hero.getByRole('link', { name: 'Watch Now' })).toHaveAttribute('href', '/watch/9001/1');
  const poster = page.locator('.home-anime-grid img').first();
  await expect(poster).toHaveJSProperty('src', new URL('/placeholder.svg', page.url()).href);
  await expect.poll(() => poster.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  await hero.getByRole('link', { name: 'Details' }).click();
  await expect(page.locator('.anime-detail-cover')).toHaveAttribute('src', '/placeholder.svg');
  await expect(page.locator('.anime-detail-banner-bg')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('homepage requests grouped cards and uses current artwork with an earliest-season link', async ({
  page,
}) => {
  await fixture(page);
  await page.route('**/api/anime?*', (route) => {
    expect(new URL(route.request().url()).searchParams.get('group')).toBe('series');
    return route.fulfill({
      json: {
        anime: [
          {
            ...season(3),
            id: 9001,
            title: 'Example',
            first_episode_number: 4,
            season_ids: [9001, 9003],
            season_count: 2,
          },
        ],
        total: 1,
      },
    });
  });
  await page.goto('/');
  const card = page.locator('.home-anime-grid .anime-card');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.anime-card-image')).toHaveAttribute('src', /season-3/);
  await expect(card.locator('.anime-card-image-link')).toHaveAttribute('href', '/anime/9001');
  await expect(card.getByRole('link', { name: 'Watch', exact: true })).toHaveAttribute(
    'href',
    '/watch/9001/4'
  );
  await card.locator('.anime-card-link').click();
  await expect(page).toHaveURL(/\/anime\/9001$/);
  await expect(page.getByRole('heading', { name: 'Example', exact: true })).toBeVisible();
  await expect(page.locator('.anime-detail-cover')).toHaveAttribute('src', '/season-1.png');
});
