// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const apiMock = vi.fn();
vi.mock('../../src/services/api', () => ({ api: (...args) => apiMock(...args) }));

import { useFoodWebData } from '../../src/hooks/useFoodWebData.js';
import { setExternalAssetsMode } from '../../src/shared/privacy/externalAssets.js';

const VIGNETTE =
  'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Abeille.jpg/120px-Abeille.jpg';
const LIGNE = {
  id: 1,
  from_photo: VIGNETTE,
  from_photo_credit: 'Une photographe · CC BY 4.0',
  to_photo: '/uploads/plants/3/photo.thumb.jpg',
};

afterEach(() => setExternalAssetsMode('local'));

/** Transfert T3 : la vignette d'un tiers passe par le relais, celle du site reste telle quelle. */
test('photos du réseau : relais du site en mode local, adresse directe en mode external', async () => {
  apiMock.mockResolvedValue({ items: [LIGNE, { id: 2, from_photo: null, to_photo: null }] });
  const { result, unmount } = renderHook(() => useFoodWebData());
  await waitFor(() => expect(result.current.items).toHaveLength(2));
  const [ligne, sans] = result.current.items;
  expect(ligne.from_photo).toBe(`/api/media/remote?url=${encodeURIComponent(VIGNETTE)}`);
  expect(ligne.to_photo).toBe(LIGNE.to_photo);
  expect(ligne.from_photo_credit).toBe(LIGNE.from_photo_credit);
  expect(sans.from_photo).toBeNull();
  unmount();

  setExternalAssetsMode('external');
  const direct = renderHook(() => useFoodWebData());
  await waitFor(() => expect(direct.result.current.items).toHaveLength(2));
  expect(direct.result.current.items[0].from_photo).toBe(VIGNETTE);
});
