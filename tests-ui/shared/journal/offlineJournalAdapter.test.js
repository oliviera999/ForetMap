// Carnet sans réseau et article créé à la première saisie : la mécanique commune aux deux
// produits, avec un faux serveur qui se comporte comme les vraies routes (clé `client_uuid`).
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { clearAccountQueues } from '../../../src/shared/accountQueues.js';
import { createJournalDraftQueue } from '../../../src/shared/journal/journalDraftQueue.js';
import {
  JOURNAL_DRAFT_TOO_LONG_MESSAGE,
  JOURNAL_OFFLINE_IMAGE_MESSAGE,
  JOURNAL_OFFLINE_PIN_MESSAGE,
  createOfflineJournalAdapter,
} from '../../../src/shared/journal/offlineJournalAdapter.js';

const KEY = 'test_offline_journal';
const queue = createJournalDraftQueue({
  storageKey: KEY,
  normalizeFields: (raw) => (raw.lieu === undefined ? {} : { lieu: raw.lieu }),
  requestFields: ['lieu'],
});
const offlineError = () => Object.assign(new Error('Pas de réseau'), { network: true });
const refusal = (message, status = 400) => Object.assign(new Error(message), { status });

let server;
let owner;
let fail;
let base;

/** Faux serveur : `fail(geste)` lève avant (ou après, `lostResponse`) d'écrire. */
function fakeServer() {
  const rows = new Map();
  let nextId = 40;
  const call =
    (name, run) =>
    async (...args) => {
      const err = fail(name, ...args);
      if (err && !err.lostResponse) throw err;
      const result = run(...args);
      if (err) throw err;
      return result;
    };
  const view = (row) => ({ ...row, assets: [...row.assets] });
  return {
    rows,
    base: {
      fetchJournal: call('fetch', () => ({
        limits: { maxChars: 500, maxAssets: 3 },
        articles: [...rows.values()].map(view),
        imports: [],
      })),
      createArticle: call('create', (content) => {
        const known = [...rows.values()].find((r) => r.client_uuid === content.client_uuid);
        if (known) return { article: view(known), replayed: true };
        const row = { assets: [], ...content, id: nextId++ };
        rows.set(row.id, row);
        return { article: view(row) };
      }),
      updateArticle: call('update', (id, content) => {
        Object.assign(rows.get(id), content);
        return { article: view(rows.get(id)) };
      }),
      deleteArticle: call('delete', (id) => {
        rows.delete(id);
        return { ok: true };
      }),
      pinArticle: call('pin', () => ({ ok: true })),
      addArticleAsset: call('asset', (id) => {
        const asset = { id: 9, url: '/uploads/9.jpg' };
        rows.get(id).assets.push(asset);
        return { asset, usage: { assetCount: 1 } };
      }),
      removeArticleAsset: call('removeAsset', () => ({ usage: { assetCount: 0 } })),
    },
  };
}

function makeAdapter(options = {}) {
  const onOfflineChange = vi.fn();
  const adapter = createOfflineJournalAdapter({
    base,
    queue,
    getOwnerId: () => owner,
    isNetworkFailure: (err) => !!err?.network,
    onOfflineChange,
    ...options,
  });
  return { adapter, onOfflineChange };
}

beforeEach(() => {
  localStorage.removeItem(KEY);
  owner = 'u1';
  fail = () => null;
  server = fakeServer();
  base = Object.fromEntries(Object.entries(server.base).map(([k, f]) => [k, vi.fn(f)]));
});

const texte = (bodyMarkdown, title = '') => ({ title, bodyMarkdown });

describe('article créé à la première saisie réelle', () => {
  test('ouvrir un article, ou n’y mettre que des espaces, n’écrit rien nulle part', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    expect(article).toMatchObject({ unsaved: true, local: false, title: '', bodyMarkdown: '' });
    await adapter.updateArticle(article.id, texte('  \n '));
    await adapter.deleteArticle(article.id);
    expect(base.createArticle).not.toHaveBeenCalled();
    expect(base.deleteArticle).not.toHaveBeenCalled();
    expect(queue.listFor('u1')).toEqual([]);
  });

  test('deux enregistrements qui se croisent : un seul article, le dernier texte', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    const [first] = await Promise.all([
      adapter.updateArticle(article.id, texte('Des')),
      adapter.updateArticle(article.id, texte('Des têtards')),
    ]);
    expect(base.createArticle).toHaveBeenCalledTimes(1);
    expect([...server.rows.values()]).toMatchObject([{ bodyMarkdown: 'Des têtards' }]);
    // L'identifiant reste celui de la vue : l'éditeur n'est pas remonté.
    expect(first.article).toMatchObject({ id: article.id, unsaved: false, local: false });
    const { articles } = await adapter.fetchJournal();
    expect(articles.map((a) => a.id)).toEqual([article.id]);
    expect(articles[0].createdAt).toBe(article.createdAt);
  });

  test('réponse perdue puis texte poursuivi : un article, sans perdre la suite', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = (name) =>
      name === 'create' ? Object.assign(offlineError(), { lostResponse: true }) : null;
    await adapter.updateArticle(article.id, texte('Des'));
    await adapter.updateArticle(article.id, texte('Des têtards'));
    fail = () => null;
    await adapter.flushDrafts();
    expect([...server.rows.values()]).toMatchObject([{ bodyMarkdown: 'Des têtards' }]);
    expect(queue.listFor('u1')).toEqual([]);
  });

  test('supprimer pendant la création : l’article part, et l’éditeur ne le recrée pas', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    const saving = adapter.updateArticle(article.id, texte('Brouillon'));
    const deleting = adapter.deleteArticle(article.id);
    // Enregistrement de sortie de l'éditeur démonté.
    const last = adapter.updateArticle(article.id, texte('Brouillon fini'));
    await Promise.all([saving, deleting, last]);
    expect(server.rows.size).toBe(0);
    expect(queue.listFor('u1')).toEqual([]);
  });

  test('épingler pendant la création attend l’article ; sans article, message clair', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    await expect(adapter.pinArticle(article.id, true)).rejects.toThrow(JOURNAL_OFFLINE_PIN_MESSAGE);
    await Promise.all([
      adapter.updateArticle(article.id, texte('Mare')),
      adapter.pinArticle(article.id, true),
    ]);
    expect(base.pinArticle).toHaveBeenCalledWith(40, true);
  });

  test('refus du serveur : le texte est gardé avec le message, puis part une fois corrigé', async () => {
    const { adapter, onOfflineChange } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = (name) => (name === 'create' ? refusal('Zone introuvable') : null);
    const saved = await adapter.updateArticle(article.id, texte('Mare'));
    expect(saved.article).toMatchObject({ local: true, offlineError: 'Zone introuvable' });
    expect(onOfflineChange).not.toHaveBeenCalled();
    fail = () => null;
    const fixed = await adapter.updateArticle(article.id, texte('Mare corrigée'));
    expect(fixed.article.offlineError).toBe('');
    await adapter.flushDrafts();
    expect([...server.rows.values()]).toMatchObject([{ bodyMarkdown: 'Mare corrigée' }]);
  });

  test('erreur passagère du serveur : elle remonte, le texte attend le prochain envoi', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = () => refusal('Erreur serveur', 500);
    await expect(adapter.updateArticle(article.id, texte('Mare'))).rejects.toThrow('Erreur');
    expect(queue.listFor('u1')).toMatchObject([{ bodyMarkdown: 'Mare', refused: false }]);
  });

  test('fil relu pendant la création : l’article n’y est pas deux fois', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    const saving = adapter.updateArticle(article.id, texte('Mare'));
    const { articles } = await adapter.fetchJournal();
    await saving;
    expect(articles.map((a) => a.id)).toEqual([article.id]);
  });
});

describe('première image', () => {
  test('sur un article vide : un article créé, puis l’image', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    const out = await adapter.addArticleAsset(article.id, 'data:', { lieu: 'mare' });
    expect(out.asset.id).toBe(9);
    expect([...server.rows.values()]).toMatchObject([{ lieu: 'mare', assets: [{ id: 9 }] }]);
    await adapter.updateArticle(article.id, texte('Légende'));
    expect(base.createArticle).toHaveBeenCalledTimes(1);
  });

  test('image refusée : pas d’article vide laissé, et le texte écrit ensuite est créé', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = (name) => (name === 'asset' ? refusal('Image trop lourde') : null);
    await expect(adapter.addArticleAsset(article.id, 'data:')).rejects.toThrow('Image trop lourde');
    expect(server.rows.size).toBe(0);
    await adapter.updateArticle(article.id, texte('Sans image'));
    expect([...server.rows.values()]).toMatchObject([{ bodyMarkdown: 'Sans image' }]);
  });

  test('image refusée sur un article déjà écrit : le texte reste', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = (name) => (name === 'asset' ? refusal('Image trop lourde') : null);
    await expect(adapter.addArticleAsset(article.id, 'data:', texte('Mare'))).rejects.toThrow();
    expect([...server.rows.values()]).toMatchObject([{ bodyMarkdown: 'Mare' }]);
  });

  test('réseau revenu, éditeur ouvert sur un brouillon : l’image fait partir l’article', async () => {
    const { adapter } = makeAdapter({ newArticleFields: () => ({ lieu: 'mare' }) });
    const { article } = await adapter.createArticle();
    fail = offlineError;
    await adapter.updateArticle(article.id, texte('Tritons'));
    await expect(adapter.addArticleAsset(article.id, 'data:', texte('Tritons'))).rejects.toThrow(
      JOURNAL_OFFLINE_IMAGE_MESSAGE,
    );
    fail = () => null;
    await adapter.addArticleAsset(article.id, 'data:', texte('Tritons palmés'));
    expect([...server.rows.values()]).toMatchObject([
      { bodyMarkdown: 'Tritons palmés', lieu: 'mare', assets: [{ id: 9 }] },
    ]);
    expect(queue.listFor('u1')).toEqual([]);
  });
});

describe('sans réseau', () => {
  test('la saisie est gardée sur l’appareil, avec le lieu connu à l’ouverture', async () => {
    let lieu = 'monde-1';
    const { adapter, onOfflineChange } = makeAdapter({ newArticleFields: () => ({ lieu }) });
    const { article } = await adapter.createArticle();
    lieu = 'monde-2';
    fail = offlineError;
    const saved = await adapter.updateArticle(article.id, texte('Trois tritons.', 'Mare'));
    expect(saved.article).toMatchObject({ id: article.id, local: true, unsaved: false });
    expect(onOfflineChange).toHaveBeenLastCalledWith(true);
    // Brouillon ouvert : la suite s'écrit sur l'appareil, sans interroger le réseau.
    await adapter.updateArticle(article.id, texte('Trois tritons, un crapaud.', 'Mare'));
    expect(base.createArticle).toHaveBeenCalledTimes(1);

    fail = () => null;
    const out = await adapter.flushDrafts();
    expect(out.synced).toBe(1);
    expect(base.createArticle).toHaveBeenLastCalledWith({
      client_uuid: base.createArticle.mock.calls[0][0].client_uuid,
      title: 'Mare',
      bodyMarkdown: 'Trois tritons, un crapaud.',
      lieu: 'monde-1',
    });
    // En ligne, le lieu connu de l'appareil n'est pas envoyé : le serveur fait foi.
    expect(base.createArticle.mock.calls[0][0]).not.toHaveProperty('lieu');

    // Un enregistrement tardif de l'éditeur part vers l'article créé.
    await adapter.updateArticle(article.id, texte('Fin.', 'Mare'));
    expect(base.updateArticle).toHaveBeenLastCalledWith(40, texte('Fin.', 'Mare'));
  });

  test('tout effacer avant l’envoi : plus de brouillon, l’article redevient non écrit', async () => {
    const { adapter } = makeAdapter({ newArticleFields: () => ({ lieu: 'mare' }) });
    const { article } = await adapter.createArticle();
    fail = offlineError;
    await adapter.updateArticle(article.id, texte('Oups'));
    const { article: emptied } = await adapter.updateArticle(article.id, texte(''));
    expect(emptied).toMatchObject({ id: article.id, unsaved: true, local: false, lieu: 'mare' });
    expect(queue.listFor('u1')).toEqual([]);
  });

  test('lecture : brouillons en tête ; sans réseau, le fil ne montre qu’eux', async () => {
    server.rows.set(1, { id: 1, title: 'En ligne', assets: [] });
    const { adapter, onOfflineChange } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = offlineError;
    await adapter.updateArticle(article.id, texte('x', 'Brouillon'));
    fail = () => null;
    expect((await adapter.fetchJournal()).articles.map((a) => a.title)).toEqual([
      'Brouillon',
      'En ligne',
    ]);
    expect(onOfflineChange).toHaveBeenLastCalledWith(false);
    fail = offlineError;
    const offline = await adapter.fetchJournal();
    expect(offline.articles.map((a) => a.title)).toEqual(['Brouillon']);
    expect(offline.limits).toEqual({ maxChars: 500, maxAssets: 3 });
    // Une erreur du serveur n'est pas une panne de réseau : elle remonte telle quelle.
    fail = () => refusal('Erreur serveur', 500);
    await expect(adapter.fetchJournal()).rejects.toThrow('Erreur serveur');
  });

  test('texte trop long pour l’appareil : message clair', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = offlineError;
    await expect(adapter.updateArticle(article.id, texte('x'.repeat(20001)))).rejects.toThrow(
      JOURNAL_DRAFT_TOO_LONG_MESSAGE,
    );
  });
});

describe('tablette partagée', () => {
  test('déconnexion volontaire : l’éditeur qui se ferme ne remet rien sur l’appareil', async () => {
    const { adapter } = makeAdapter();
    const { article: neuf } = await adapter.createArticle();
    const { article: garde } = await adapter.createArticle();
    fail = offlineError;
    await adapter.updateArticle(garde.id, texte('Un soir'));
    clearAccountQueues([KEY], 'u1');
    owner = '';
    // Enregistrements de sortie, partis après l'effacement.
    await adapter.updateArticle(garde.id, texte('Un soir au camp')).catch(() => {});
    await adapter.updateArticle(neuf.id, texte('Autre')).catch(() => {});
    expect(queue.listFor('u1')).toEqual([]);

    // Le même élève revient : ses brouillons sont de nouveau gardés.
    owner = 'u1';
    const { adapter: retour } = makeAdapter();
    const { article } = await retour.createArticle();
    await retour.updateArticle(article.id, texte('De retour'));
    expect(queue.listFor('u1')).toMatchObject([{ bodyMarkdown: 'De retour' }]);
  });

  test('création en vol au moment de la déconnexion : son échec ne laisse rien', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    let echouer;
    base.createArticle.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        echouer = () => reject(offlineError());
      }),
    );
    const saving = adapter.updateArticle(article.id, texte('En vol'));
    await vi.waitFor(() => expect(base.createArticle).toHaveBeenCalled());
    clearAccountQueues([KEY], 'u1');
    echouer();
    await expect(saving).rejects.toThrow();
    expect(queue.listFor('u1')).toEqual([]);
  });

  test('les brouillons d’un autre compte ne sont ni montrés ni envoyés', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = offlineError;
    await adapter.updateArticle(article.id, texte('secret'));
    fail = () => null;
    owner = 'u2';
    base.createArticle.mockClear();
    const { adapter: other } = makeAdapter();
    expect((await other.fetchJournal()).articles).toEqual([]);
    await other.flushDrafts();
    expect(base.createArticle).not.toHaveBeenCalled();
    expect(queue.listFor('u1')).toHaveLength(1);
  });

  test('compte changé en cours d’écriture : rien ne part sous l’autre, le texte attend', async () => {
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    owner = 'u2';
    await adapter.updateArticle(article.id, texte('à u1')).catch(() => {});
    expect(base.createArticle).not.toHaveBeenCalled();
    expect(queue.listFor('u1')).toMatchObject([{ bodyMarkdown: 'à u1', refused: false }]);
  });

  test('sans compte joueur (équipe, invité) : rien n’est gardé sur l’appareil', async () => {
    owner = '';
    const { adapter } = makeAdapter();
    const { article } = await adapter.createArticle();
    fail = offlineError;
    await expect(adapter.updateArticle(article.id, texte('x'))).rejects.toThrow('Pas de réseau');
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
