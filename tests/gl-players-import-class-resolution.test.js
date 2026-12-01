'use strict';

// Lot 16 (audit G&L du 30/11, A12) : l'import de joueurs trouvait la classe par son seul nom,
// sans filtre — la dernière homonyme l'emportait, classes désactivées et classe de
// démonstration comprises, et la simulation ne disait pas quelle classe était retenue.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const { initSchema, execute, queryOne } = require('../database');
const { importPlayersFromRows } = require('../lib/gl/importPlayers');

const stamp = Date.now();

function row({ pseudo, classe }) {
  return {
    Prénom: 'Aurore',
    Nom: `Classe-${stamp}`,
    Email: '',
    Pseudo: pseudo,
    'Mot de passe': '',
    Classe: classe,
  };
}

async function insertClass(name, { isActive = 1, isDemo = 0 } = {}) {
  const res = await execute(
    `INSERT INTO gl_classes (name, school, created_by, is_active, is_demo, created_at, updated_at)
     VALUES (?, 'Ecole', NULL, ?, ?, NOW(), NOW())`,
    [name, isActive, isDemo],
  );
  return Number(res.insertId);
}

before(async () => {
  await initSchema();
});

test('A12 : deux classes actives homonymes → « Nom de classe ambigu », aucun joueur créé', async () => {
  const name = `6e Ambigue ${stamp}`;
  await insertClass(name);
  await insertClass(name);
  const pseudo = `ambigu${stamp}`.slice(0, 30);
  const report = await importPlayersFromRows([row({ pseudo, classe: name })]);
  assert.strictEqual(report.totals.created, 0);
  const err = report.errors.find((e) => e.field === 'className');
  assert.ok(err, JSON.stringify(report.errors));
  assert.strictEqual(err.error, 'Nom de classe ambigu (2 classes actives)');
  const player = await queryOne('SELECT id FROM gl_players WHERE pseudo = ?', [pseudo]);
  assert.ok(!player, 'aucun joueur ne doit être créé');
});

test('A12 : seule une classe désactivée ou de démonstration porte le nom → refus explicite', async () => {
  const inactive = `6e Ancienne ${stamp}`;
  const demo = `6e Demo ${stamp}`;
  await insertClass(inactive, { isActive: 0 });
  await insertClass(demo, { isDemo: 1 });
  const report = await importPlayersFromRows(
    [
      row({ pseudo: `inact${stamp}`.slice(0, 30), classe: inactive }),
      row({ pseudo: `demo${stamp}`.slice(0, 30), classe: demo }),
      row({ pseudo: `nulle${stamp}`.slice(0, 30), classe: `Inexistante ${stamp}` }),
    ],
    { dryRun: true },
  );
  const byRow = Object.fromEntries(
    report.errors.filter((e) => e.field === 'className').map((e) => [e.row, e.error]),
  );
  assert.strictEqual(byRow[2], 'Classe désactivée ou de démonstration');
  assert.strictEqual(byRow[3], 'Classe désactivée ou de démonstration');
  assert.strictEqual(byRow[4], 'Classe introuvable');
  assert.strictEqual(report.totals.valid, 0);
});

test('A12 : homonymes désactivée + démo + active → l’active est retenue, rapport avec classId (simulation comprise)', async () => {
  const name = `6e Retenue ${stamp}`;
  const activeId = await insertClass(name);
  // Créées APRÈS l'active : l'ancien code (dernière ligne l'emporte) les aurait choisies.
  await insertClass(name, { isActive: 0 });
  await insertClass(name, { isDemo: 1 });
  const pseudo = `retenu${stamp}`.slice(0, 30);
  const fileName = name.toUpperCase();

  const dry = await importPlayersFromRows([row({ pseudo, classe: fileName })], { dryRun: true });
  assert.deepStrictEqual(dry.errors, []);
  assert.strictEqual(dry.totals.valid, 1);
  assert.deepStrictEqual(dry.classes, [{ name: fileName, classId: activeId, className: name }]);

  const real = await importPlayersFromRows([row({ pseudo, classe: fileName })]);
  assert.strictEqual(real.totals.created, 1, JSON.stringify(real.errors));
  assert.deepStrictEqual(real.classes, [{ name: fileName, classId: activeId, className: name }]);
  assert.strictEqual(real.credentials[0].classId, activeId);
  const player = await queryOne('SELECT class_id FROM gl_players WHERE pseudo = ?', [pseudo]);
  assert.strictEqual(Number(player.class_id), activeId);
});
