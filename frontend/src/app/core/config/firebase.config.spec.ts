import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIREBASE_INIT_JSON_URL, loadFirebaseHostingConfig } from './firebase.config';

describe('loadFirebaseHostingConfig', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as { __HOMEBASE_FIREBASE_CONFIG__?: unknown }).__HOMEBASE_FIREBASE_CONFIG__;
  });

  it('returns FirebaseOptions when /__/firebase/init.json responds with valid JSON', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          apiKey: 'test-key',
          projectId: 'test-project',
          authDomain: 'test-project.firebaseapp.com',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const config = await loadFirebaseHostingConfig();
    expect(fetchSpy).toHaveBeenCalledWith(FIREBASE_INIT_JSON_URL, { cache: 'no-store' });
    expect(config).toMatchObject({ apiKey: 'test-key', projectId: 'test-project' });
  });

  it('returns null on non-OK responses or HTML SPA fallback responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('not found', { status: 404 }));
    expect(await loadFirebaseHostingConfig()).toBeNull();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );
    expect(await loadFirebaseHostingConfig()).toBeNull();
  });

  it('returns null when fetch rejects', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await loadFirebaseHostingConfig()).toBeNull();
  });
});
