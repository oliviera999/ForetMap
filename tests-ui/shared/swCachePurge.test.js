import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  purgeCachedAuthenticatedApi,
  purgeCachedUserMedia,
  purgeSwCacheEntries,
  SW_ACCOUNT_PARTITION_PARAM,
} from '../../src/shared/pwa/swCachePurge.js';
import { purgeCachedPlanApi } from '../../src/shared/pwa/planCachePurge.js';
import * as localDataCleanup from '../../src/utils/localDataCleanup.js';

/** Faux Cache Storage : un `Map` d'URL par cache. */
function stubCaches(entriesByCache) {
  const stores = new Map();
  for (const [name, urls] of Object.entries(entriesByCache)) {
    stores.set(name, new Map(urls.map((url) => [url, { url }])));
  }
  vi.stubGlobal('caches', {
    keys: async () => [...stores.keys()],
    open: async (name) => ({
      keys: async () => [...stores.get(name).values()],
      delete: async (req) => stores.get(name).delete(req.url),
    }),
  });
  return stores;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('swCachePurge (commun aux produits)', () => {
  test('ForêtMap garde le même contrat : réexport des mêmes fonctions', () => {
    expect(localDataCleanup.purgeCachedAuthenticatedApi).toBe(purgeCachedAuthenticatedApi);
    expect(localDataCleanup.purgeCachedUserMedia).toBe(purgeCachedUserMedia);
    expect(localDataCleanup.SW_ACCOUNT_PARTITION_PARAM).toBe(SW_ACCOUNT_PARTITION_PARAM);
  });

  test('purge par compte et médias, dans tous les caches', async () => {
    const stores = stubCaches({
      'foretmap-gl-1': [
        'https://gl.example/api/gl/chapters?__fm_sw_user=abc',
        'https://gl.example/api/gl/content/narrator',
      ],
      'foretmap-gl-images': [
        'https://gl.example/uploads/gl-player-journal/12/a.png',
        'https://gl.example/gl/logo.png',
      ],
    });
    expect(await purgeCachedAuthenticatedApi()).toBe(1);
    expect(await purgeCachedUserMedia()).toBe(1);
    expect([...stores.get('foretmap-gl-1').keys()]).toEqual([
      'https://gl.example/api/gl/content/narrator',
    ]);
    expect([...stores.get('foretmap-gl-images').keys()]).toEqual([
      'https://gl.example/gl/logo.png',
    ]);
  });

  test('meilleur effort : sans Cache API ou sur erreur, renvoie 0 sans rejeter', async () => {
    vi.stubGlobal('caches', undefined);
    expect(await purgeSwCacheEntries(() => true)).toBe(0);
    vi.stubGlobal('caches', {
      keys: async () => {
        throw new Error('quota');
      },
    });
    expect(await purgeSwCacheEntries(() => true)).toBe(0);
  });
});

describe('purgeCachedPlanApi (plans public et e-nov)', () => {
  test('retire content/settings plan et enov', async () => {
    const stores = stubCaches({
      plan: [
        'https://plan.example/api/plan/content',
        'https://plan.example/api/plan/settings',
        'https://enov.example/api/enov/content',
        'https://enov.example/api/enov/settings',
        'https://plan.example/assets/plan.js',
      ],
    });
    expect(await purgeCachedPlanApi()).toBe(4);
    expect([...stores.get('plan').keys()]).toEqual(['https://plan.example/assets/plan.js']);
  });
});
