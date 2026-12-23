import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

// Index d'auto-liens mis en cache (audit du 20/12/2026, E3) : une requête par index demandé,
// sans partager une erreur ni servir l'index d'avant une modification ou d'un autre compte.

const apiMock = vi.fn();
vi.mock('../../src/services/api', () => ({ api: (...args) => apiMock(...args) }));
const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
vi.mock('../../src/shared/platform/fileToDataUrl.js', () => ({
  fileToDataUrl: async () => 'data:,x',
}));

import {
  createTermLinkIndexCache,
  useTermLinkIndex,
} from '../../src/shared/glossary/termLinkIndex.js';
import { useGlossaryLinkIndex } from '../../src/hooks/useGlossaryLinkIndex.js';
import {
  invalidateGlGlossaryLinkIndex,
  useGlGlossaryLinkIndex,
} from '../../src/gl/hooks/useGlGlossaryLinkIndex.js';
import { useGlLoreGlossaryLinkIndex } from '../../src/gl/hooks/useGlLoreGlossaryLinkIndex.js';
import { GLLoreGlossaryImportPanel } from '../../src/gl/components/admin/GLLoreGlossaryImportPanel.jsx';

const A = [{ glossary_code: 'A' }];
const B = [{ glossary_code: 'B' }];

function deferred() {
  const out = {};
  out.promise = new Promise((resolve, reject) => {
    out.resolve = resolve;
    out.reject = reject;
  });
  return out;
}

beforeEach(() => {
  apiMock.mockReset();
  apiGlMock.mockReset();
});

describe('createTermLinkIndexCache', () => {
  test('deux demandes simultanées, une seule requête ; périmètres différents, deux requêtes', async () => {
    const fetchIndex = vi.fn(async (key) => ({ items: [{ key }] }));
    const cache = createTermLinkIndexCache(fetchIndex);
    const [first, second, other] = await Promise.all([
      cache.load('eleve', ''),
      cache.load('eleve', ''),
      cache.load('eleve', 'sahara'),
    ]);
    expect(first).toBe(second);
    expect(other).toEqual([{ key: 'sahara' }]);
    expect(fetchIndex.mock.calls).toEqual([[''], ['sahara']]);
  });

  test('l’échec de la requête en vol n’est pas partagé : l’autre demande refait la sienne', async () => {
    const fetchIndex = vi
      .fn()
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue({ items: A });
    const cache = createTermLinkIndexCache(fetchIndex);
    const results = await Promise.allSettled([
      cache.load('eleve', ''),
      cache.load('eleve', ''),
      cache.load('eleve', ''),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
    expect(results[1].value).toEqual(A);
    expect(fetchIndex).toHaveBeenCalledTimes(2);
  });

  test('serveur en panne : deux requêtes au plus, et rien n’est gardé', async () => {
    const fetchIndex = vi.fn().mockRejectedValue(new Error('panne'));
    const cache = createTermLinkIndexCache(fetchIndex);
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => cache.load('eleve', '')),
    );
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(fetchIndex).toHaveBeenCalledTimes(2);
    fetchIndex.mockResolvedValue({ items: A });
    await expect(cache.load('eleve', '')).resolves.toEqual(A);
  });

  test('une réponse partie avant l’invalidation n’est pas gardée', async () => {
    const old = deferred();
    const fetchIndex = vi.fn().mockReturnValueOnce(old.promise).mockResolvedValue({ items: B });
    const cache = createTermLinkIndexCache(fetchIndex);
    const stale = cache.load('mj', '');
    cache.invalidate();
    old.resolve({ items: A });
    await stale;
    expect(cache.peek('mj', '')).toBeNull();
    await expect(cache.load('mj', '')).resolves.toEqual(B);
  });
});

describe('useTermLinkIndex', () => {
  test('changement de compte : jamais les termes du compte précédent, même en vol', async () => {
    const mj = deferred();
    const eleve = deferred();
    const fetchIndex = vi
      .fn()
      .mockReturnValueOnce(mj.promise)
      .mockReturnValueOnce(eleve.promise)
      .mockResolvedValue({ items: A });
    const cache = createTermLinkIndexCache(fetchIndex);
    const seen = [];
    const { result, rerender } = renderHook(
      ({ account }) => {
        const items = useTermLinkIndex(cache, { account, enabled: Boolean(account) });
        seen.push([account, items]);
        return items;
      },
      { initialProps: { account: 'mj' } },
    );
    rerender({ account: 'eleve' });
    await act(async () => mj.resolve({ items: A }));
    expect(result.current).toEqual([]);
    await act(async () => eleve.resolve({ items: B }));
    expect(result.current).toEqual(B);
    expect(cache.peek('mj', '')).toBeNull();

    rerender({ account: null });
    expect(result.current).toEqual([]);
    rerender({ account: 'mj' });
    expect(result.current).toEqual([]);
    await waitFor(() => expect(result.current).toEqual(A));
    expect(seen.filter(([account, items]) => account === 'eleve' && items === A)).toEqual([]);
  });

  test('après une modification, les écrans montés rechargent leur index', async () => {
    const fetchIndex = vi
      .fn()
      .mockResolvedValueOnce({ items: A })
      .mockResolvedValueOnce({ items: B });
    const cache = createTermLinkIndexCache(fetchIndex);
    const first = renderHook(() => useTermLinkIndex(cache));
    const second = renderHook(() => useTermLinkIndex(cache));
    await waitFor(() => expect(second.result.current).toEqual(A));
    act(() => cache.invalidate());
    await waitFor(() => expect(first.result.current).toEqual(B));
    expect(second.result.current).toEqual(B);
    expect(fetchIndex).toHaveBeenCalledTimes(2);
  });
});

describe('les trois index', () => {
  test('changement de produit : ForetMap et G&L ne se lisent pas l’un l’autre', async () => {
    apiMock.mockResolvedValue({ items: A });
    apiGlMock.mockResolvedValue({ items: B });
    const fm = renderHook(() => useGlossaryLinkIndex());
    const gl = renderHook(() => useGlGlossaryLinkIndex('jeton', []));
    await waitFor(() => expect(fm.result.current).toEqual(A));
    await waitFor(() => expect(gl.result.current).toEqual(B));
  });

  test('glossaire G&L : biomes triés, un tableau recréé à l’identique ne recharge pas', async () => {
    apiGlMock.mockResolvedValue({ items: A });
    const { result, rerender } = renderHook(
      ({ slugs }) => useGlGlossaryLinkIndex('jeton-biomes', slugs),
      { initialProps: { slugs: ['toundra', null, 'sahara'] } },
    );
    await waitFor(() => expect(result.current).toEqual(A));
    rerender({ slugs: ['sahara', 'toundra'] });
    expect(apiGlMock.mock.calls).toEqual([['/api/gl/glossary?biomeSlugs=sahara%2Ctoundra']]);
    apiGlMock.mockResolvedValue({ items: B });
    act(() => invalidateGlGlossaryLinkIndex());
    await waitFor(() => expect(result.current).toEqual(B));
  });

  test('lexique du lore : l’élève connecté après le MJ ne garde pas ses termes secrets', async () => {
    const SECRET = [{ lore_code: 'SECRET' }];
    apiGlMock.mockResolvedValueOnce({ items: SECRET }).mockResolvedValueOnce({ items: [] });
    const mj = renderHook(() => useGlLoreGlossaryLinkIndex('jeton-mj'));
    await waitFor(() => expect(mj.result.current).toEqual(SECRET));
    mj.unmount();
    const eleve = renderHook(() => useGlLoreGlossaryLinkIndex('jeton-eleve'));
    expect(eleve.result.current).toEqual([]);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(eleve.result.current).toEqual([]);
  });

  test('import du lexique : la simulation ne recharge rien, l’import appliqué recharge', async () => {
    const indexCalls = () =>
      apiGlMock.mock.calls.filter(([path]) => path === '/api/gl/lore/glossary/link-index').length;
    apiGlMock.mockResolvedValue({ items: [] });
    renderHook(() => useGlLoreGlossaryLinkIndex('jeton-import'));
    const { container } = render(<GLLoreGlossaryImportPanel />);
    await waitFor(() => expect(indexCalls()).toBe(1));
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(['x'], 'lore.xlsx')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Importer' }));
    await screen.findByText('Simulation terminée.');
    expect(indexCalls()).toBe(1);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Importer' }));
    await screen.findByText('Import appliqué.');
    await waitFor(() => expect(indexCalls()).toBe(2));
  });
});
