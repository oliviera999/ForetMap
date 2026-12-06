import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useAdminCrud } from '../../src/shared/hooks/useAdminCrud.js';

const EMPTY_FORM = { thing_code: '', label: '' };

/**
 * Construit un transport factice : `request(path, method, body)` renvoie la
 * réponse enregistrée pour la clé `METHOD path`, et journalise les appels.
 */
function makeRequest(responses = {}) {
  const calls = [];
  const request = vi.fn(async (path, method = 'GET', body) => {
    calls.push({ path, method, body });
    const key = `${method} ${path}`;
    if (!(key in responses)) throw new Error(`Réponse non prévue : ${key}`);
    const value = responses[key];
    if (value instanceof Error) throw value;
    return value;
  });
  return { request, calls };
}

function baseOptions(request, overrides = {}) {
  return {
    request,
    listPath: '/api/things',
    basePath: '/api/things',
    codeField: 'thing_code',
    entityKey: 'thing',
    emptyForm: EMPTY_FORM,
    toForm: (entity) => ({ ...EMPTY_FORM, ...(entity || {}) }),
    toPayload: (form) => ({ ...form }),
    // Autosave neutralisé par défaut : les tests ciblent le CRUD explicite.
    isAutoSaveReady: () => false,
    messages: {
      updated: 'Fiche mise à jour',
      created: 'Fiche créée',
      startNewError: 'Code indisponible',
    },
    ...overrides,
  };
}

describe('useAdminCrud (hook partagé ForetMap/GL)', () => {
  it('charge la liste au montage via le transport injecté', async () => {
    const { request, calls } = makeRequest({
      'GET /api/things': { items: [{ thing_code: 'T1' }, { thing_code: 'T2' }] },
    });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request)));

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(calls[0]).toMatchObject({ path: '/api/things' });
  });

  it('vide la liste sans appel réseau quand `listPath` est falsy', async () => {
    const { request, calls } = makeRequest({});
    const { result } = renderHook(() => useAdminCrud(baseOptions(request, { listPath: null })));

    await waitFor(() => expect(result.current.items).toEqual([]));
    expect(calls).toHaveLength(0);
  });

  it('remonte une erreur de chargement de liste sans casser le rendu', async () => {
    const { request } = makeRequest({ 'GET /api/things': new Error('Réseau indisponible') });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request)));

    await waitFor(() => expect(result.current.error).toBe('Réseau indisponible'));
  });

  it('ouvre une fiche, encode le code dans le chemin et notifie `onItemLoaded`', async () => {
    const onItemLoaded = vi.fn();
    const { request, calls } = makeRequest({
      'GET /api/things': { items: [] },
      'GET /api/things/a%2Fb': { thing: { thing_code: 'a/b', label: 'Chose' } },
    });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request, { onItemLoaded })));
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      await result.current.loadItem('a/b');
    });

    expect(result.current.selectedCode).toBe('a/b');
    expect(result.current.form).toEqual({ thing_code: 'a/b', label: 'Chose' });
    expect(onItemLoaded).toHaveBeenCalledWith({ thing_code: 'a/b', label: 'Chose' });
    expect(calls.some((c) => c.path === '/api/things/a%2Fb')).toBe(true);
  });

  it('prépare une nouvelle fiche depuis « next-code » avec les extras', async () => {
    const { request } = makeRequest({
      'GET /api/things': { items: [] },
      'GET /api/things/next-code': { thing_code: 'T42' },
    });
    const { result } = renderHook(() =>
      useAdminCrud(baseOptions(request, { newFormExtra: { biome_slug: 'foret' } })),
    );
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      await result.current.startNew();
    });

    expect(result.current.selectedCode).toBeNull();
    expect(result.current.form).toEqual({
      thing_code: 'T42',
      label: '',
      biome_slug: 'foret',
    });
  });

  it('retombe sur un formulaire vierge si « next-code » échoue', async () => {
    const { request } = makeRequest({
      'GET /api/things': { items: [] },
      'GET /api/things/next-code': new Error(''),
    });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request)));
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      await result.current.startNew();
    });

    expect(result.current.error).toBe('Code indisponible');
    expect(result.current.form).toEqual(EMPTY_FORM);
  });

  it('crée via POST puis bascule en édition (PUT) et recharge la liste', async () => {
    const { request, calls } = makeRequest({
      'GET /api/things': { items: [] },
      'POST /api/things': { thing: { thing_code: 'T7', label: 'Neuf' } },
      'PUT /api/things/T7': { thing: { thing_code: 'T7', label: 'Modifié' } },
    });
    // Autosave activé : `persist` est déclenché par le hook d'enregistrement.
    const { result } = renderHook(() =>
      useAdminCrud(baseOptions(request, { isAutoSaveReady: () => true })),
    );
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      result.current.setField('label', 'Neuf');
    });
    await waitFor(() => expect(result.current.info).toBe('Fiche créée'), { timeout: 3000 });
    expect(result.current.selectedCode).toBe('T7');

    await act(async () => {
      result.current.setField('label', 'Modifié');
    });
    await waitFor(() => expect(result.current.info).toBe('Fiche mise à jour'), { timeout: 3000 });

    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/things')).toBe(true);
    expect(calls.some((c) => c.method === 'PUT' && c.path === '/api/things/T7')).toBe(true);
  });

  it('`persist` expose le code enregistré pour une soumission manuelle', async () => {
    const { request } = makeRequest({
      'GET /api/things': { items: [] },
      'POST /api/things': { thing: { thing_code: 'T9', label: 'Manuel' } },
    });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request)));
    await waitFor(() => expect(result.current.items).toEqual([]));

    let outcome;
    await act(async () => {
      outcome = await result.current.persist();
    });

    expect(outcome).toEqual({ code: 'T9', form: { thing_code: 'T9', label: 'Manuel' } });
  });

  it('`mergeServerForm` préserve les frappes saisies pendant la requête en vol', async () => {
    const { request } = makeRequest({
      'GET /api/things': { items: [] },
      'POST /api/things': { thing: { thing_code: 'T3', label: 'version serveur' } },
    });
    // Réconciliation : on garde la saisie locale et n'accepte du serveur que le code.
    const mergeServerForm = (current, _sent, serverForm) => ({
      ...current,
      thing_code: serverForm.thing_code,
    });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request, { mergeServerForm })));
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      result.current.setField('label', 'frappe en vol');
    });
    await act(async () => {
      await result.current.persist();
    });

    expect(result.current.form).toEqual({ thing_code: 'T3', label: 'frappe en vol' });
  });

  it('sans `mergeServerForm`, la version serveur remplace le formulaire (défaut inchangé)', async () => {
    const { request } = makeRequest({
      'GET /api/things': { items: [] },
      'POST /api/things': { thing: { thing_code: 'T3', label: 'version serveur' } },
    });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request)));
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      result.current.setField('label', 'frappe en vol');
    });
    await act(async () => {
      await result.current.persist();
    });

    expect(result.current.form).toEqual({ thing_code: 'T3', label: 'version serveur' });
  });

  it('deux brouillons consécutifs au même code réarment l’autosave', async () => {
    // `next-code` renvoie deux fois le même code : sans numéro de brouillon dans la
    // clé de réinitialisation, la baseline ne serait pas réarmée et la seconde
    // fiche passerait pour déjà enregistrée.
    const { request } = makeRequest({
      'GET /api/things': { items: [] },
      'GET /api/things/next-code': { thing_code: 'T5' },
      'POST /api/things': { thing: { thing_code: 'T5', label: 'second brouillon' } },
    });
    const { result } = renderHook(() =>
      useAdminCrud(baseOptions(request, { isAutoSaveReady: (form) => Boolean(form.label) })),
    );
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      await result.current.startNew();
    });
    await act(async () => {
      await result.current.startNew();
    });

    await act(async () => {
      result.current.setField('label', 'second brouillon');
    });
    await waitFor(() => expect(result.current.info).toBe('Fiche créée'), { timeout: 3000 });
  });

  it('`closeItem` ferme la fiche ouverte sans rien enregistrer (audit 2026-11-30, E15)', async () => {
    const { request, calls } = makeRequest({
      'GET /api/things': { items: [] },
      'GET /api/things/T1': { thing: { thing_code: 'T1', label: 'Existante' } },
    });
    // Autosave actif dès qu'un libellé est saisi : c'est ce qui envoyait le POST du code existant.
    const { result } = renderHook(() =>
      useAdminCrud(baseOptions(request, { isAutoSaveReady: (form) => Boolean(form.label) })),
    );
    await waitFor(() => expect(result.current.items).toEqual([]));
    await act(async () => {
      await result.current.loadItem('T1');
    });

    await act(async () => {
      result.current.closeItem({ biome_slug: 'savane' });
    });

    expect(result.current.selectedCode).toBeNull();
    expect(result.current.form).toEqual({ ...EMPTY_FORM, biome_slug: 'savane' });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(calls.some((c) => c.method === 'POST' || c.method === 'PUT')).toBe(false);
  });

  it('liste : la dernière demande gagne, une réponse lente périmée est ignorée (E22)', async () => {
    let releaseSlow;
    const request = vi.fn((path) => {
      if (path === '/api/things?f=a') {
        return new Promise((resolve) => {
          releaseSlow = () => resolve({ items: [{ thing_code: 'ANCIEN' }] });
        });
      }
      return Promise.resolve({ items: [{ thing_code: 'RECENT' }] });
    });
    const { result, rerender } = renderHook(
      ({ listPath }) => useAdminCrud(baseOptions(request, { listPath })),
      { initialProps: { listPath: '/api/things?f=a' } },
    );
    rerender({ listPath: '/api/things?f=b' });
    await waitFor(() => expect(result.current.items).toEqual([{ thing_code: 'RECENT' }]));

    await act(async () => {
      releaseSlow();
      await Promise.resolve();
    });

    expect(result.current.items).toEqual([{ thing_code: 'RECENT' }]);
  });

  describe('fiche quittée pendant un enregistrement (lot H, E23, E25, E26)', () => {
    const T1 = { thing_code: 'T1', label: 'Un' };
    const T2 = { thing_code: 'T2', label: 'Deux' };

    /**
     * Transport dont les PUT/POST restent en vol jusqu'à `release(n)` ; les GET répondent tout
     * de suite (liste selon le chemin, fiches T1 et T2, prochain code).
     */
    function makeDeferredRequest() {
      const calls = [];
      const pending = [];
      const request = vi.fn((path, method = 'GET', body) => {
        calls.push({ path, method, body });
        if (method === 'GET') {
          if (path === '/api/things/T1') return Promise.resolve({ thing: T1 });
          if (path === '/api/things/T2') return Promise.resolve({ thing: T2 });
          if (path === '/api/things/next-code') return Promise.resolve({ thing_code: 'T9' });
          return Promise.resolve({ items: [{ thing_code: path }] });
        }
        return new Promise((resolve) => {
          pending.push(() =>
            resolve({ thing: { ...body, thing_code: body.thing_code || 'NOUVEAU' } }),
          );
        });
      });
      const release = async () => {
        const next = pending.shift();
        next?.();
        await new Promise((resolve) => setTimeout(resolve, 0));
      };
      const writes = () => calls.filter((c) => c.method !== 'GET');
      return { request, calls, release, writes };
    }

    const mergeServerForm = (current, sent, serverForm) => {
      const merged = { ...serverForm };
      for (const key of Object.keys(current)) {
        if (current[key] !== sent[key]) merged[key] = current[key];
      }
      return merged;
    };

    function renderCrud(transport, extra = {}) {
      return renderHook(
        ({ listPath }) =>
          useAdminCrud(
            baseOptions(transport.request, {
              listPath,
              isAutoSaveReady: (form) => Boolean(form.label),
              mergeServerForm,
              ...extra,
            }),
          ),
        { initialProps: { listPath: '/api/things?f=a' } },
      );
    }

    async function openAndType(result, transport, code, label) {
      await act(async () => {
        await result.current.loadItem(code);
      });
      await act(async () => {
        result.current.setField('label', label);
      });
    }

    async function waitForWrites(transport, n) {
      await waitFor(() => expect(transport.writes()).toHaveLength(n), { timeout: 3000 });
    }

    it('E23 — fermer pendant le PUT : la fiche ne revient pas, la frappe suivante crée', async () => {
      const transport = makeDeferredRequest();
      const onSaved = vi.fn();
      const { result } = renderCrud(transport, { onSaved });
      await openAndType(result, transport, 'T1', 'Un modifié');
      await waitForWrites(transport, 1);

      await act(async () => {
        result.current.closeItem({ biome_slug: 'savane' });
      });
      await act(async () => {
        await transport.release();
      });

      expect(result.current.selectedCode).toBeNull();
      expect(result.current.form).toEqual({ ...EMPTY_FORM, biome_slug: 'savane' });
      expect(result.current.info).toBe('');
      expect(onSaved).not.toHaveBeenCalled();

      await act(async () => {
        result.current.setField('label', 'Autre');
      });
      await waitForWrites(transport, 2);
      expect(transport.writes()[1]).toMatchObject({ method: 'POST', path: '/api/things' });
    });

    it('E23 bis — ouvrir T2 pendant le PUT de T1 : T2 reste ouverte, aucun PUT de T1 avec T2', async () => {
      const transport = makeDeferredRequest();
      const { result } = renderCrud(transport);
      await openAndType(result, transport, 'T1', 'Un modifié');
      await waitForWrites(transport, 1);

      await act(async () => {
        await result.current.loadItem('T2');
      });
      await act(async () => {
        await transport.release();
      });

      expect(result.current.selectedCode).toBe('T2');
      expect(result.current.form).toEqual(T2);

      await act(async () => {
        result.current.setField('label', 'Deux modifié');
      });
      await waitForWrites(transport, 2);
      expect(transport.writes()[1]).toMatchObject({
        method: 'PUT',
        path: '/api/things/T2',
        body: { thing_code: 'T2', label: 'Deux modifié' },
      });
      expect(
        transport.writes().some((c) => c.path === '/api/things/T1' && c.body.thing_code === 'T2'),
      ).toBe(false);
    });

    it('`persist` rend `stale: true` et n’applique rien quand la fiche a changé', async () => {
      const transport = makeDeferredRequest();
      const onSaved = vi.fn();
      const { result } = renderHook(() =>
        useAdminCrud(baseOptions(transport.request, { onSaved, mergeServerForm })),
      );
      await act(async () => {
        await result.current.loadItem('T1');
      });

      let outcome;
      await act(async () => {
        const pending = result.current.persist();
        result.current.closeItem();
        await transport.release();
        outcome = await pending;
      });

      expect(outcome).toEqual({ code: 'T1', form: T1, stale: true });
      expect(result.current.selectedCode).toBeNull();
      expect(result.current.form).toEqual(EMPTY_FORM);
      expect(result.current.info).toBe('');
      expect(onSaved).not.toHaveBeenCalled();
    });

    it.each([
      ['closeItem', (r) => r.current.closeItem()],
      ['loadItem', (r) => r.current.loadItem('T2')],
      ['startNew', (r) => r.current.startNew()],
    ])(
      'E25 — %s dans les 800 ms envoie le PUT de l’ancienne fiche avec la frappe',
      async (_name, gesture) => {
        const transport = makeDeferredRequest();
        const { result } = renderCrud(transport);
        await openAndType(result, transport, 'T1', 'Un modifié');

        await act(async () => {
          await gesture(result);
        });

        expect(transport.writes()).toEqual([
          {
            path: '/api/things/T1',
            method: 'PUT',
            body: { thing_code: 'T1', label: 'Un modifié' },
          },
        ]);
        await act(async () => {
          await transport.release();
        });
      },
    );

    it('E25 — `closeItem(extra, { discard: true })` n’envoie rien', async () => {
      const transport = makeDeferredRequest();
      const { result } = renderCrud(transport);
      await openAndType(result, transport, 'T1', 'Un modifié');

      await act(async () => {
        result.current.closeItem({}, { discard: true });
      });
      await new Promise((resolve) => setTimeout(resolve, 1000));

      expect(transport.writes()).toEqual([]);
    });

    it('E25 — frappe pendant un envoi en vol, puis fermeture : la frappe part', async () => {
      const transport = makeDeferredRequest();
      const { result } = renderCrud(transport);
      await openAndType(result, transport, 'T1', 'Un modifié');
      await waitForWrites(transport, 1);

      await act(async () => {
        result.current.setField('label', 'Un modifié encore');
      });
      await act(async () => {
        result.current.closeItem();
      });
      await act(async () => {
        await transport.release();
      });
      await waitForWrites(transport, 2);

      expect(transport.writes()[1]).toEqual({
        path: '/api/things/T1',
        method: 'PUT',
        body: { thing_code: 'T1', label: 'Un modifié encore' },
      });
      await act(async () => {
        await transport.release();
      });
      expect(result.current.selectedCode).toBeNull();
      expect(result.current.form).toEqual(EMPTY_FORM);
    });

    it('E32 — PUT de T1 en vol, frappe, ouverture de T2, frappe : la frappe de T1 part aussi', async () => {
      const transport = makeDeferredRequest();
      const { result } = renderCrud(transport);
      await openAndType(result, transport, 'T1', 'Un A');
      await waitForWrites(transport, 1);

      // Frappe dans T1 pendant le PUT, puis ouverture de T2 : la frappe est mise en file.
      await act(async () => {
        result.current.setField('label', 'Un AB');
      });
      await openAndType(result, transport, 'T2', 'Deux C');
      // Délai de l'enregistrement automatique de T2 écoulé pendant le même vol.
      await new Promise((resolve) => setTimeout(resolve, 1000));

      for (let i = 0; i < 3; i += 1) {
        await act(async () => {
          await transport.release();
        });
      }
      await waitForWrites(transport, 3);

      expect(transport.writes().map((c) => `${c.method} ${c.path} ${c.body.label}`)).toEqual([
        'PUT /api/things/T1 Un A',
        'PUT /api/things/T1 Un AB',
        'PUT /api/things/T2 Deux C',
      ]);
      expect(result.current.selectedCode).toBe('T2');
      expect(result.current.form).toEqual({ thing_code: 'T2', label: 'Deux C' });
    });

    it('E26 — PUT en vol puis nouveau filtre : liste et dernier GET du nouveau filtre', async () => {
      const transport = makeDeferredRequest();
      const { result, rerender } = renderCrud(transport);
      await openAndType(result, transport, 'T1', 'Un modifié');
      await waitForWrites(transport, 1);

      rerender({ listPath: '/api/things?f=b' });
      await waitFor(() =>
        expect(result.current.items).toEqual([{ thing_code: '/api/things?f=b' }]),
      );
      await act(async () => {
        await transport.release();
      });

      const lastGet = transport.calls.filter((c) => c.path.startsWith('/api/things?')).at(-1);
      expect(lastGet.path).toBe('/api/things?f=b');
      expect(result.current.items).toEqual([{ thing_code: '/api/things?f=b' }]);
    });
  });

  it('`runAction` enveloppe une action et capture son erreur', async () => {
    const { request } = makeRequest({ 'GET /api/things': { items: [] } });
    const { result } = renderHook(() => useAdminCrud(baseOptions(request)));
    await waitFor(() => expect(result.current.items).toEqual([]));

    await act(async () => {
      await result.current.runAction(async () => {
        throw new Error('');
      }, 'Archivage impossible');
    });

    expect(result.current.error).toBe('Archivage impossible');
    expect(result.current.loading).toBe(false);
  });

  /**
   * Audit G&L du 03/12, E41 (choix du prof du 02/12, point 3) : l'échec de l'envoi d'une fiche
   * quittée est signalé à part, avec son nom et « Rouvrir », jamais comme l'erreur de la fiche
   * ouverte.
   */
  describe('échec de l’envoi d’une fiche quittée (E41)', () => {
    const T1 = { thing_code: 'T1', label: 'Un' };
    const T2 = { thing_code: 'T2', label: 'Deux' };

    function makeFailingRequest() {
      const calls = [];
      const pending = [];
      const request = vi.fn((path, method = 'GET', body) => {
        calls.push({ path, method, body });
        if (method === 'GET') {
          if (path === '/api/things/T1') return Promise.resolve({ thing: T1 });
          if (path === '/api/things/T2') return Promise.resolve({ thing: T2 });
          return Promise.resolve({ items: [] });
        }
        return new Promise((_resolve, reject) => {
          pending.push(() => reject(new Error('Refusé par le serveur')));
        });
      });
      const fail = async () => {
        pending.shift()?.();
        await new Promise((resolve) => setTimeout(resolve, 0));
      };
      const writes = () => calls.filter((c) => c.method !== 'GET');
      return { request, fail, writes };
    }

    async function quitterT1PendantSonPut(result, transport) {
      await act(async () => {
        await result.current.loadItem('T1');
      });
      await act(async () => {
        result.current.setField('label', 'Un modifié');
      });
      await waitFor(() => expect(transport.writes()).toHaveLength(1), { timeout: 3000 });
      await act(async () => {
        await result.current.loadItem('T2');
      });
      await act(async () => {
        await transport.fail();
      });
    }

    it('l’erreur ne va pas sur T2 ; le message nomme T1 (code par défaut)', async () => {
      const transport = makeFailingRequest();
      const { result } = renderHook(() =>
        useAdminCrud(
          baseOptions(transport.request, { isAutoSaveReady: (form) => Boolean(form.label) }),
        ),
      );
      await quitterT1PendantSonPut(result, transport);

      expect(result.current.selectedCode).toBe('T2');
      expect(result.current.saveError).toBe('');
      expect(result.current.saveLeftError).toMatchObject({ label: 'T1' });
      expect(result.current.saveLeftError.message).toContain('« T1 »');
    });

    it('`entryLabel` nomme la fiche ; « Rouvrir » rouvre T1 et retire le message', async () => {
      const transport = makeFailingRequest();
      const { result } = renderHook(() =>
        useAdminCrud(
          baseOptions(transport.request, {
            isAutoSaveReady: (form) => Boolean(form.label),
            entryLabel: (form) => form.label,
          }),
        ),
      );
      await quitterT1PendantSonPut(result, transport);

      expect(result.current.saveLeftError).toMatchObject({ label: 'Un modifié' });
      await act(async () => {
        result.current.saveLeftError.reopen();
      });
      await waitFor(() => expect(result.current.selectedCode).toBe('T1'));
      expect(result.current.form).toEqual(T1);
      expect(result.current.saveLeftError).toBeNull();
    });
  });
});
