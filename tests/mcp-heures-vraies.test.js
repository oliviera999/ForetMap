'use strict';

/**
 * Dates rendues par le connecteur quand la base est à l'heure locale (UTC+1, comme en production) :
 * une colonne écrite par `NOW()` sort en vrai UTC, une charge écrite par Node ne bouge pas, et l'âge
 * d'une tâche planifiée n'est plus négatif (constat F5, `docs/AUDIT_MCP_GL_2026-12-29.md`).
 */

require('./helpers/setup');
const { remettreFuseauDuServeur, verifierHeureLocale } = require('./helpers/fuseauBase');
const test = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, queryOne, execute } = require('../database');
const { heuresVraies } = require('../lib/mcp/heuresVraies');
const { getCronStatus } = require('../lib/mcp/files/cron');

const JOB = 'mcp_test_fuseau';
const MINUTE = 60 * 1000;

test.before(async () => {
  await initSchema();
  await verifierHeureLocale();
});

test.after(async () => {
  await execute('DELETE FROM scheduled_job_runs WHERE job = ?', [JOB]);
  await remettreFuseauDuServeur();
});

test('NOW() relu puis remis à l’heure ; charge et textes intacts ; entrée non modifiée', async () => {
  const { maintenant } = await queryOne('SELECT NOW(3) AS maintenant');
  const decale = new Date(maintenant).getTime() - Date.now();
  assert.ok(decale > 55 * MINUTE, `la relecture brute avance d'une heure (${decale} ms)`);

  const brut = {
    items: [
      { createdAt: maintenant.toISOString(), jour: '2026-12-29', payload: { at: maintenant } },
    ],
    debut: maintenant,
    fin: null,
    titre: 'Tour 3',
  };
  const out = await heuresVraies({ queryOne }, brut);
  for (const iso of [out.items[0].createdAt, out.debut]) {
    assert.ok(Math.abs(new Date(iso).getTime() - Date.now()) < MINUTE, iso);
  }
  assert.equal(out.items[0].payload.at, maintenant, 'charge écrite par Node : déjà en UTC');
  assert.equal(out.items[0].jour, '2026-12-29');
  assert.equal(out.fin, null);
  assert.equal(out.titre, 'Tour 3');
  assert.equal(brut.debut, maintenant);
  assert.deepEqual(await heuresVraies({ queryOne }, { n: 1 }), { n: 1 });
  assert.equal(await heuresVraies({ queryOne }, null), null);
});

test('plus de deux cents dates : converties par lots', async () => {
  const dates = Array.from({ length: 450 }, (_, i) =>
    new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString(),
  );
  const out = await heuresVraies({ queryOne }, dates);
  out.forEach((iso, i) => assert.equal(Date.parse(dates[i]) - Date.parse(iso), 60 * MINUTE));
});

test('tâche planifiée lancée à l’instant : âge nul, pas négatif', async () => {
  await execute("INSERT INTO scheduled_job_runs (job, outcome) VALUES (?, 'success')", [JOB]);
  const { jobs } = await getCronStatus();
  const mien = jobs.find((j) => j.job === JOB);
  assert.ok(Math.abs(Date.parse(mien.last_at) - Date.now()) < MINUTE, mien.last_at);
});
