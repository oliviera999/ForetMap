'use strict';

require('./helpers/setup');
const { before, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('url');
const { join } = require('path');

/** @type {Record<string, string>} */
let memoryStore = {};

function installMemoryLocalStorage() {
  memoryStore = {};
  const mock = {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    },
    setItem(key, value) {
      memoryStore[key] = String(value);
    },
    removeItem(key) {
      delete memoryStore[key];
    },
  };
  global.localStorage = mock;
  global.window = { localStorage: mock };
}

let safeVisitProgressPayload;
let compactVisitSeenQueue;
let enqueueVisitSeenAction;
let loadVisitSeenQueue;
let applyVisitSeenQueueToSet;
let flushVisitSeenQueue;
let replaceQueuedVisitSeenAction;
let VISIT_SEEN_QUEUE_STORAGE_KEY;
let visitSeenQueueFor;
let visitSeenOwnerFromAccountKey;
let dropOwnerlessVisitSeenEntries;

/** Deux élèves successifs sur la même tablette, et le visiteur sans compte. */
const A = 'student:a-111';
const B = 'student:b-222';

before(async () => {
  installMemoryLocalStorage();
  const mod = await import(
    pathToFileURL(join(__dirname, '../src/utils/visitProgressClient.js')).href
  );
  safeVisitProgressPayload = mod.safeVisitProgressPayload;
  compactVisitSeenQueue = mod.compactVisitSeenQueue;
  enqueueVisitSeenAction = mod.enqueueVisitSeenAction;
  loadVisitSeenQueue = mod.loadVisitSeenQueue;
  applyVisitSeenQueueToSet = mod.applyVisitSeenQueueToSet;
  flushVisitSeenQueue = mod.flushVisitSeenQueue;
  replaceQueuedVisitSeenAction = mod.replaceQueuedVisitSeenAction;
  VISIT_SEEN_QUEUE_STORAGE_KEY = mod.VISIT_SEEN_QUEUE_STORAGE_KEY;
  visitSeenQueueFor = mod.visitSeenQueueFor;
  visitSeenOwnerFromAccountKey = mod.visitSeenOwnerFromAccountKey;
  dropOwnerlessVisitSeenEntries = mod.dropOwnerlessVisitSeenEntries;
});

function resetStore() {
  memoryStore = {};
}

describe('visitProgressClient', () => {
  it('extrait seen valides depuis une réponse API typique', () => {
    const { seen } = safeVisitProgressPayload({
      mode: 'anonymous',
      seen: [
        { target_type: 'zone', target_id: 'z1' },
        { target_type: 'marker', target_id: 'm2' },
      ],
    });
    assert.deepEqual(seen, [
      { target_type: 'zone', target_id: 'z1' },
      { target_type: 'marker', target_id: 'm2' },
    ]);
  });

  it('renvoie seen vide si corps null ou non-objet', () => {
    assert.deepEqual(safeVisitProgressPayload(null).seen, []);
    assert.deepEqual(safeVisitProgressPayload(undefined).seen, []);
    assert.deepEqual(safeVisitProgressPayload([]).seen, []);
    assert.deepEqual(safeVisitProgressPayload('x').seen, []);
  });

  it('renvoie seen vide si seen absent ou non-tableau', () => {
    assert.deepEqual(safeVisitProgressPayload({ mode: 'student' }).seen, []);
    assert.deepEqual(safeVisitProgressPayload({ seen: null }).seen, []);
    assert.deepEqual(safeVisitProgressPayload({ seen: {} }).seen, []);
  });

  it('filtre les entrées invalides sans rejeter le lot', () => {
    const { seen } = safeVisitProgressPayload({
      seen: [
        { target_type: 'zone', target_id: 'ok' },
        null,
        { target_type: '', target_id: 'x' },
        { target_type: 'marker', target_id: '' },
        { target_type: 'marker', target_id: '  good  ' },
      ],
    });
    assert.deepEqual(seen, [
      { target_type: 'zone', target_id: 'ok' },
      { target_type: 'marker', target_id: 'good' },
    ]);
  });

  it('compacte la file : dernier état par cible', () => {
    const compact = compactVisitSeenQueue([
      { owner: A, target_type: 'zone', target_id: 'a', seen: true, updated_at: 1 },
      { owner: A, target_type: 'zone', target_id: 'a', seen: false, updated_at: 2 },
      { owner: A, target_type: 'marker', target_id: 'b', seen: true, updated_at: 3 },
    ]);
    assert.strictEqual(compact.length, 2);
    assert.strictEqual(compact[0].target_id, 'a');
    assert.strictEqual(compact[0].seen, false);
    assert.strictEqual(compact[1].target_id, 'b');
    assert.strictEqual(compact[1].seen, true);
  });

  it('enqueue persiste et applique sur un Set seen', () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    enqueueVisitSeenAction({ target_type: 'marker', target_id: 'm1', seen: true }, A);
    assert.strictEqual(loadVisitSeenQueue().length, 2);
    const seenSet = applyVisitSeenQueueToSet(new Set(), A);
    assert.ok(seenSet.has('zone:z1'));
    assert.ok(seenSet.has('marker:m1'));
    assert.ok(memoryStore[VISIT_SEEN_QUEUE_STORAGE_KEY]);
  });

  it('flush vide la file quand toutes les actions réussissent', async () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    const posted = [];
    const result = await flushVisitSeenQueue(async (action) => {
      posted.push(action);
    }, A);
    assert.strictEqual(result.synced, 1);
    assert.strictEqual(result.remaining, 0);
    assert.strictEqual(loadVisitSeenQueue().length, 0);
    assert.strictEqual(posted.length, 1);
  });

  it('flush conserve les actions en échec', async () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    enqueueVisitSeenAction({ target_type: 'marker', target_id: 'm1', seen: false }, A);
    const result = await flushVisitSeenQueue(async (action) => {
      if (action.target_type === 'marker') throw new Error('network');
    }, A);
    assert.strictEqual(result.synced, 1);
    assert.strictEqual(result.failed, 1);
    assert.strictEqual(result.remaining, 1);
    const left = loadVisitSeenQueue();
    assert.strictEqual(left.length, 1);
    assert.strictEqual(left[0].target_id, 'm1');
  });

  it('remplace une action en attente après un succès réseau pour la même cible', () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    const queue = replaceQueuedVisitSeenAction(
      {
        target_type: 'zone',
        target_id: 'z1',
        seen: false,
      },
      A,
    );
    assert.strictEqual(queue.length, 1);
    assert.strictEqual(queue[0].target_id, 'z1');
    assert.strictEqual(queue[0].seen, false);
  });

  it('ne perd pas une mise à jour locale arrivée pendant le flush', async () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    const result = await flushVisitSeenQueue(async () => {
      replaceQueuedVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: false }, A);
    }, A);
    assert.strictEqual(result.synced, 1);
    assert.strictEqual(result.failed, 0);
    assert.strictEqual(result.remaining, 1);
    const left = loadVisitSeenQueue();
    assert.strictEqual(left.length, 1);
    assert.strictEqual(left[0].target_id, 'z1');
    assert.strictEqual(left[0].seen, false);
  });

  // ── Tablette partagée : la file suit le compte, pas l'appareil ──────────────────────────

  it('propriétaire : session vide → anonyme ; jeton illisible → inconnu', () => {
    assert.strictEqual(visitSeenOwnerFromAccountKey(''), 'anonymous');
    assert.strictEqual(visitSeenOwnerFromAccountKey(undefined), 'anonymous');
    assert.strictEqual(visitSeenOwnerFromAccountKey(A), A);
    assert.strictEqual(visitSeenOwnerFromAccountKey(null), null);
    assert.strictEqual(visitSeenOwnerFromAccountKey('token:abc.def'), null);
  });

  it('deux élèves successifs : le flush de B n’envoie jamais le « vu » hors ligne de A', async () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'zA', seen: true }, A);
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'zB', seen: true }, B);
    const posted = [];
    const result = await flushVisitSeenQueue(async (action) => {
      posted.push(action.target_id);
    }, B);
    assert.deepEqual(posted, ['zB']);
    assert.deepEqual(result, { synced: 1, failed: 0, remaining: 0 });
    // L'entrée de A attend sa reconnexion, intacte.
    const left = loadVisitSeenQueue();
    assert.strictEqual(left.length, 1);
    assert.strictEqual(left[0].owner, A);
    assert.strictEqual(left[0].target_id, 'zA');
    // A revient : sa file part sous son compte.
    const postedA = [];
    await flushVisitSeenQueue(async (action) => postedA.push(action.target_id), A);
    assert.deepEqual(postedA, ['zA']);
    assert.strictEqual(loadVisitSeenQueue().length, 0);
  });

  it('même cible pour deux comptes : deux entrées distinctes, jamais fusionnées', () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'marker', target_id: 'm1', seen: true }, A);
    enqueueVisitSeenAction({ target_type: 'marker', target_id: 'm1', seen: false }, B);
    assert.strictEqual(loadVisitSeenQueue().length, 2);
    assert.strictEqual(visitSeenQueueFor(A)[0].seen, true);
    assert.strictEqual(visitSeenQueueFor(B)[0].seen, false);
    // Remplacement après succès en ligne : seule l'entrée du compte concerné bouge.
    replaceQueuedVisitSeenAction({ target_type: 'marker', target_id: 'm1', seen: true }, B);
    assert.strictEqual(visitSeenQueueFor(A)[0].seen, true);
    assert.strictEqual(visitSeenQueueFor(B)[0].seen, true);
    assert.strictEqual(visitSeenQueueFor(A).length, 1);
  });

  it('l’état optimiste de B n’affiche pas les « vu » hors ligne de A', () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'zA', seen: true }, A);
    const seenB = applyVisitSeenQueueToSet(new Set(), B);
    assert.strictEqual(seenB.has('zone:zA'), false);
    assert.strictEqual(applyVisitSeenQueueToSet(new Set(), A).has('zone:zA'), true);
  });

  it('visiteur anonyme puis élève : la file anonyme n’est pas rejouée sous le compte', async () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, 'anonymous');
    const posted = [];
    const result = await flushVisitSeenQueue(async (action) => posted.push(action), A);
    assert.deepEqual(posted, []);
    assert.strictEqual(result.remaining, 0);
    assert.strictEqual(visitSeenQueueFor('anonymous').length, 1);
  });

  it('propriétaire inconnu : rien n’est mis en file, rien n’est rejoué', async () => {
    resetStore();
    const queue = enqueueVisitSeenAction(
      { target_type: 'zone', target_id: 'z1', seen: true },
      null,
    );
    assert.deepEqual(queue, []);
    assert.strictEqual(loadVisitSeenQueue().length, 0);
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    const posted = [];
    await flushVisitSeenQueue(async (action) => posted.push(action), null);
    assert.deepEqual(posted, []);
    assert.strictEqual(loadVisitSeenQueue().length, 1);
  });

  it('session changée pendant le flush : on s’arrête, le reste attend son auteur', async () => {
    resetStore();
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, A);
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z2', seen: true }, A);
    let current = A;
    const posted = [];
    const result = await flushVisitSeenQueue(
      async (action) => {
        posted.push(action.target_id);
        current = B; // A se déconnecte, B se connecte pendant l'envoi
      },
      A,
      { isCurrentOwner: () => current === A },
    );
    assert.strictEqual(posted.length, 1);
    assert.strictEqual(result.synced, 1);
    assert.strictEqual(result.remaining, 1);
    assert.deepEqual(
      visitSeenQueueFor(A).map((item) => item.target_id),
      posted[0] === 'z1' ? ['z2'] : ['z1'],
    );
  });

  it('ancienne file sans propriétaire : abandonnée, jamais attribuée au compte connecté', async () => {
    resetStore();
    memoryStore[VISIT_SEEN_QUEUE_STORAGE_KEY] = JSON.stringify([
      { target_type: 'zone', target_id: 'legacy', seen: true, updated_at: 1 },
      { owner: A, target_type: 'zone', target_id: 'zA', seen: true, updated_at: 2 },
    ]);
    const posted = [];
    await flushVisitSeenQueue(async (action) => posted.push(action.target_id), B);
    assert.deepEqual(posted, []);
    assert.strictEqual(dropOwnerlessVisitSeenEntries(), 1);
    assert.deepEqual(
      JSON.parse(memoryStore[VISIT_SEEN_QUEUE_STORAGE_KEY]).map((item) => item.target_id),
      ['zA'],
    );
    assert.strictEqual(dropOwnerlessVisitSeenEntries(), 0);
  });
});
