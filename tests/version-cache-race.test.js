'use strict';

// Audit du 20/12/2026, B5 (rapport E1 / E6) — course dans les caches versionnés.
//
// Les caches de droits (RBAC, périmètre de groupes, périmètre de cartes) et les caches de
// charge publique (plan, Visite, usage médiathèque) relevaient la version d'écriture AU
// MOMENT DU STOCKAGE, donc après l'`await` de la requête. Scénario : la lecture des rôles de X
// part à la version v ; un admin rétrograde X (commit, version v → v+1) pendant le SELECT ; la
// réponse ANCIENNE revient et est cachée sous v+1 → servie comme fraîche jusqu'à la prochaine
// écriture quelconque.
//
// Chaque test simule la course sans base : le chargeur (ou la fausse requête) incrémente la
// version avant de rendre l'ancienne valeur. Attendu : la valeur est rendue à l'appelant en
// cours (comme le ferait une requête non cachée) mais n'est PAS servie à l'appel suivant.

const test = require('node:test');
const assert = require('node:assert');

const { createWriteVersionCache } = require('../lib/shared/writeVersionCache');
const { createVersionedLookupCache } = require('../lib/shared/versionedLookupCache');
const {
  collectMediaLibraryUsage,
  createMediaLibraryUsageCache,
} = require('../lib/mediaLibraryUsage');

/**
 * Recharge `modules` avec un faux `database.js` (patron de tests/rbac-role-by-slug-cache.test.js).
 * @returns {{ load: (p: string) => any, restore: () => void }}
 */
function withFakeDb(fakeDb, modules) {
  const dbPath = require.resolve('../database');
  const modulePaths = modules.map((p) => require.resolve(p));
  const previousDb = require.cache[dbPath];
  const previousModules = modulePaths.map((p) => require.cache[p]);
  for (const p of modulePaths) delete require.cache[p];
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
  return {
    load: (p) => require(p),
    restore() {
      for (const p of modulePaths) delete require.cache[p];
      if (previousDb) require.cache[dbPath] = previousDb;
      else delete require.cache[dbPath];
      modulePaths.forEach((p, i) => {
        if (previousModules[i]) require.cache[p] = previousModules[i];
      });
    },
  };
}

// ── Socles partagés ────────────────────────────────────────────────────────────────────

test('writeVersionCache.getOrLoad — une écriture pendant le chargement empêche la mise en cache', async () => {
  let writes = 1;
  const cache = createWriteVersionCache({ writeVersion: () => writes });
  const stale = await cache.getOrLoad('foret', async () => {
    writes += 1; // écriture validée pendant la construction de la charge utile
    return { zones: ['ancienne'] };
  });
  assert.deepStrictEqual(stale, { zones: ['ancienne'] }, 'la requête en cours reçoit sa lecture');
  assert.strictEqual(cache.get('foret'), null, 'mais elle ne doit pas être resservie');

  let loads = 0;
  const fresh = await cache.getOrLoad('foret', async () => {
    loads += 1;
    return { zones: ['nouvelle'] };
  });
  assert.deepStrictEqual(fresh, { zones: ['nouvelle'] });
  assert.deepStrictEqual(cache.get('foret'), { zones: ['nouvelle'] }, 'sans course : cachée');
  await cache.getOrLoad('foret', async () => {
    loads += 1;
  });
  assert.strictEqual(loads, 1);
});

test('writeVersionCache.lookup — la version est relevée au lookup, pas au store', async () => {
  let writes = 4;
  const cache = createWriteVersionCache({ writeVersion: () => writes });
  const slot = cache.lookup('foret');
  assert.strictEqual(slot.value, null);
  await Promise.resolve();
  writes += 1;
  assert.strictEqual(slot.store({ zones: [1] }), false);
  assert.strictEqual(cache.get('foret'), null);

  const clean = cache.lookup('foret');
  assert.strictEqual(clean.store({ zones: [2] }), true);
  assert.deepStrictEqual(cache.get('foret'), { zones: [2] });
});

test('writeVersionCache — un chargement lent et périmé n’écrase pas une entrée plus fraîche', async () => {
  let writes = 1;
  const cache = createWriteVersionCache({ writeVersion: () => writes });
  const slow = cache.lookup('foret'); // lecture lancée à la version 1
  writes += 1;
  cache.lookup('foret').store({ zones: ['fraîche'] }); // lecture complète à la version 2
  assert.strictEqual(slow.store({ zones: ['périmée'] }), false);
  assert.deepStrictEqual(cache.get('foret'), { zones: ['fraîche'] });
});

test('versionedLookupCache.getOrLoad — course de version : valeur rendue, jamais resservie', async () => {
  let version = 10;
  const cache = createVersionedLookupCache({ version: () => version });
  let loads = 0;
  const first = await cache.getOrLoad('k', async () => {
    loads += 1;
    version += 1;
    return 'ancienne';
  });
  assert.strictEqual(first, 'ancienne');
  const second = await cache.getOrLoad('k', async () => {
    loads += 1;
    return 'nouvelle';
  });
  assert.strictEqual(second, 'nouvelle', 'la lecture antérieure à l’écriture ne doit pas servir');
  const third = await cache.getOrLoad('k', async () => {
    loads += 1;
    return 'inattendue';
  });
  assert.strictEqual(third, 'nouvelle');
  assert.strictEqual(loads, 2);
  // `undefined` (aucune ligne) reste une valeur cachable, comme avant.
  await cache.getOrLoad('vide', async () => undefined);
  assert.strictEqual(
    await cache.getOrLoad('vide', async () => 'requêté'),
    undefined,
    'une absence de ligne est servie depuis le cache',
  );
  assert.throws(() => createVersionedLookupCache({}), /version/);
});

// ── Cache RBAC (lib/rbac.js) ───────────────────────────────────────────────────────────

test('RBAC — une rétrogradation validée pendant le SELECT ne laisse pas les anciens droits en cache', async () => {
  const state = { rbacVersion: 1, primary: { id: 1, slug: 'admin', rank: 500 }, queries: 0 };
  const ctx = withFakeDb(
    {
      queryOne: async (sql) => {
        if (!/FROM user_roles/.test(String(sql))) throw new Error(`Requête inattendue : ${sql}`);
        state.queries += 1;
        const snapshot = state.primary; // lecture cohérente prise AVANT l'écriture
        if (state.queries === 1) {
          // Pendant le SELECT : l'admin rétrograde X, commit, version RBAC v → v+1.
          state.primary = { id: 9, slug: 'eleve_novice', rank: 100 };
          state.rbacVersion += 1;
        }
        return snapshot;
      },
      queryAll: async () => [],
      execute: async () => ({ insertId: 0 }),
      getRbacWriteVersion: () => state.rbacVersion,
    },
    ['../lib/rbac', '../lib/identity', '../lib/settings'],
  );
  try {
    const rbac = ctx.load('../lib/rbac');
    const during = await rbac.getPrimaryRoleForUser('teacher', 'x');
    assert.strictEqual(during.slug, 'admin', 'la requête concurrente voit l’état d’avant');
    const after = await rbac.getPrimaryRoleForUser('teacher', 'x');
    assert.strictEqual(after.slug, 'eleve_novice', 'la requête suivante voit la rétrogradation');
    assert.strictEqual(state.queries, 2);
    await rbac.getPrimaryRoleForUser('teacher', 'x');
    assert.strictEqual(state.queries, 2, 'sans écriture, le cache sert de nouveau');
  } finally {
    ctx.restore();
  }
});

test('RBAC — des permissions retirées pendant la lecture ne restent pas en cache', async () => {
  const state = { rbacVersion: 3, perms: [{ permission_key: 'teacher.access' }], queries: 0 };
  const ctx = withFakeDb(
    {
      queryOne: async () => null,
      queryAll: async (sql) => {
        if (!/FROM role_permissions/.test(String(sql))) return [];
        state.queries += 1;
        const snapshot = state.perms;
        if (state.queries === 1) {
          state.perms = [];
          state.rbacVersion += 1;
        }
        return snapshot;
      },
      execute: async () => ({ insertId: 0 }),
      getRbacWriteVersion: () => state.rbacVersion,
    },
    ['../lib/rbac', '../lib/identity', '../lib/settings'],
  );
  try {
    const rbac = ctx.load('../lib/rbac');
    assert.strictEqual((await rbac.getRolePermissions(7)).length, 1);
    assert.deepStrictEqual(await rbac.getRolePermissions(7), []);
  } finally {
    ctx.restore();
  }
});

// ── Périmètres de groupes et de cartes (lib/groupScope.js, lib/mapAccess.js) ─────────────

function scopeFakeDb(state) {
  return {
    queryOne: async () => null,
    queryAll: async (sql) => {
      const text = String(sql);
      if (/FROM group_members/.test(text)) {
        state.memberQueries += 1;
        const snapshot = state.groups.map((group_id) => ({ group_id }));
        if (state.memberQueries === 1) {
          // Pendant la lecture : le prof est retiré du groupe, commit, version v → v+1.
          state.groups = [];
          state.scopeVersion += 1;
        }
        return snapshot;
      }
      if (/FROM group_scopes/.test(text)) return [{ group_id: 'g1', map_id: 'foret' }];
      if (/FROM `groups`/.test(text)) return [{ id: 'g1', parent_group_id: null }];
      return [];
    },
    execute: async () => ({ insertId: 0 }),
    getGroupScopeWriteVersion: () => state.scopeVersion,
  };
}

test('groupScope — un retrait de groupe pendant la lecture ne laisse pas l’accès en cache', async () => {
  const state = { scopeVersion: 1, groups: ['g1'], memberQueries: 0 };
  const ctx = withFakeDb(scopeFakeDb(state), ['../lib/groupScope']);
  try {
    const groupScope = ctx.load('../lib/groupScope');
    const auth = { userId: 'prof-x' };
    assert.deepStrictEqual(
      await groupScope.getUserAccessibleGroupIds(auth, { includeDescendants: false }),
      ['g1'],
    );
    assert.deepStrictEqual(
      await groupScope.getUserAccessibleGroupIds(auth, { includeDescendants: false }),
      [],
      'la lecture antérieure au retrait ne doit pas être resservie',
    );
  } finally {
    ctx.restore();
  }
});

test('mapAccess — un retrait de groupe pendant la lecture ne laisse pas le périmètre en cache', async () => {
  const state = { scopeVersion: 1, groups: ['g1'], memberQueries: 0 };
  const ctx = withFakeDb(scopeFakeDb(state), ['../lib/groupScope', '../lib/mapAccess']);
  try {
    const mapAccess = ctx.load('../lib/mapAccess');
    assert.deepStrictEqual(await mapAccess.getGroupMapScopeForUser('prof-x'), ['foret']);
    assert.strictEqual(
      await mapAccess.getGroupMapScopeForUser('prof-x'),
      null,
      'hors de tout groupe, le périmètre n’est plus borné par g1',
    );
  } finally {
    ctx.restore();
  }
});

// ── Cache d'usage de la médiathèque (lib/mediaLibraryUsage.js) ─────────────────────────

test('médiathèque — une écriture pendant le scan d’usage empêche sa mise en cache', async () => {
  let writes = 1;
  let scans = 0;
  const cache = createMediaLibraryUsageCache({ writeVersion: () => writes });
  const queryAll = async (sql) => {
    if (/^SHOW COLUMNS/.test(sql)) return [{ Field: 'id' }, { Field: 'value_json' }];
    scans += 1;
    if (scans === 1) writes += 1; // un média est référencé pendant le scan
    return [];
  };
  await collectMediaLibraryUsage({ queryAll }, { app: 'foretmap', cache });
  const afterFirst = scans;
  await collectMediaLibraryUsage({ queryAll }, { app: 'foretmap', cache });
  assert.ok(scans > afterFirst, 'le scan antérieur à l’écriture ne doit pas être resservi');
  const afterSecond = scans;
  await collectMediaLibraryUsage({ queryAll }, { app: 'foretmap', cache });
  assert.strictEqual(scans, afterSecond, 'sans écriture, le cache sert de nouveau');
});
