'use strict';

// Une écriture RBAC pendant le SELECT ne doit pas figer l'ancienne valeur sous la
// nouvelle version : la révocation prendrait effet seulement à l'écriture suivante.
const test = require('node:test');
const assert = require('node:assert');

const RELOADED_MODULES = ['../lib/rbac', '../lib/identity', '../lib/settings'];

function loadRbacWithFakeDb() {
  const dbPath = require.resolve('../database');
  const modulePaths = RELOADED_MODULES.map((p) => require.resolve(p));
  const previousDb = require.cache[dbPath];
  const previousModules = modulePaths.map((p) => require.cache[p]);

  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });

  const state = {
    rbacVersion: 1,
    roleQueries: 0,
    delayNext: false,
    role: { id: 1, slug: 'admin', display_name: 'Admin', rank: 500 },
  };

  const fakeDb = {
    queryOne: async (sql) => {
      if (/FROM user_roles ur/.test(String(sql))) {
        state.roleQueries += 1;
        const snapshot = state.role;
        if (state.delayNext) {
          state.delayNext = false;
          await gate;
        }
        return snapshot;
      }
      throw new Error(`Requête inattendue : ${sql}`);
    },
    queryAll: async () => [],
    execute: async () => ({ insertId: 0 }),
    getRbacWriteVersion: () => state.rbacVersion,
  };

  for (const p of modulePaths) delete require.cache[p];
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
  const rbac = require('../lib/rbac');

  return {
    rbac,
    state,
    release,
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

test('getPrimaryRoleForUser — une rétrogradation pendant le SELECT n’est pas recachée', async () => {
  const ctx = loadRbacWithFakeDb();
  try {
    ctx.state.delayNext = true;
    const inflight = ctx.rbac.getPrimaryRoleForUser('teacher', '42');
    await new Promise((r) => setImmediate(r));
    ctx.state.rbacVersion += 1;
    ctx.state.role = { id: 9, slug: 'prof_classe', display_name: 'Prof de classe', rank: 350 };
    ctx.release();
    const first = await inflight;
    assert.strictEqual(first.slug, 'admin');

    const second = await ctx.rbac.getPrimaryRoleForUser('teacher', '42');
    assert.strictEqual(ctx.state.roleQueries, 2, 'le cache ne doit pas servir l’ancien rôle');
    assert.strictEqual(second.slug, 'prof_classe');
  } finally {
    ctx.restore();
  }
});
