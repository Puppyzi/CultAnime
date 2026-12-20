import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../lib/local-media-prune', () => ({ pruneMissingLocalMedia: vi.fn() }));
vi.mock('../../lib/missing-metadata-refresh', () => ({ refreshMissingEpisodeMetadata: vi.fn() }));

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.doUnmock('../../lib/admin-sync');
  delete globalThis[Symbol.for('cultanime.libraryReconciler')];
});

it('replaces the development sync timer when the artwork importer reloads', async () => {
  vi.useFakeTimers();
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('JELLYFIN_URL', 'http://localhost');
  vi.stubEnv('JELLYFIN_API_KEY', 'test');
  vi.stubEnv('LIBRARY_RECONCILE_ENABLED', 'true');
  vi.stubEnv('LIBRARY_RECONCILE_STARTUP_DELAY_MS', '0');
  vi.stubEnv('LIBRARY_RECONCILE_INTERVAL_MS', '60000');

  async function loadImporter() {
    vi.resetModules();
    const sync = vi.fn().mockResolvedValue({ synced: 1 });
    vi.doMock('../../lib/admin-sync', () => ({ syncJellyfinLibrary: sync }));
    const { ensureLibraryReconciler } = await import('../../lib/library-reconciler');
    ensureLibraryReconciler();
    return sync;
  }

  const oldSync = await loadImporter();
  await vi.advanceTimersByTimeAsync(1000);
  expect(oldSync).toHaveBeenCalledTimes(1);
  const currentSync = await loadImporter();
  await vi.advanceTimersByTimeAsync(120000);
  expect(oldSync).toHaveBeenCalledTimes(1);
  expect(currentSync).toHaveBeenCalledTimes(2);
});
