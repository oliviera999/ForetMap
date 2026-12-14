'use strict';

/**
 * Migration 409 : la page « Le point d'eau tari » (ep-I-03) perd « monstre », « bête à terrasser »
 * et « le Souffle n'est pas méchant » (garde-fou 1). Le test pose l'ancienne page, rejoue le
 * fichier, vérifie la correction, l'idempotence et le respect d'une retouche, puis rend la page
 * telle qu'il l'a trouvée.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryOne, pool, splitSqlStatements } = require('../database');

const MIGRATIONS = path.join(__dirname, '..', 'migrations');
const MIGRATION = fs.readdirSync(MIGRATIONS).find((f) => /^409_.*\.sql$/.test(f));
const CODE = 'ep-I-03';

const SUITE =
  "\n\nPuis j'ai appris ceci, qui m'a ôté le sommeil : l'un des plus grands empoisonnements de toute l'histoire du monde, ce furent de petites lumières dans la mer.";
const ANCIEN = {
  texte:
    "On voudrait un coupable. Une bête à terrasser, une faute à montrer du doigt. J'ai cru longtemps que le Souffle était un monstre tapi quelque part au bout du monde, et qu'il suffirait d'aller jusqu'à lui." +
    SUITE,
  incipit: 'On voudrait un coupable. Une bête à terrasser, une faute à montrer du doigt.',
  idee_cle: "Le Souffle n'est pas un monstre méchant : le problème, c'est qu'il va trop vite.",
  contexte: "La jungle. Le point d'eau s'est tari sans raison.",
  texte_accessible:
    "Sélène cherchait un coupable, un monstre. Elle comprend que le Souffle n'est pas méchant. Le vrai problème, c'est qu'il va trop vite pour qu'on puisse réparer.",
};
const NOUVEAU = {
  texte:
    "On voudrait un coupable. Une seule cause, une faute à montrer du doigt. J'ai cru longtemps que le Souffle partait d'un seul endroit, quelque part au bout du monde, et qu'il suffirait d'aller jusque-là." +
    SUITE,
  incipit: 'On voudrait un coupable. Une seule cause, une faute à montrer du doigt.',
  idee_cle: "Le monde a toujours changé : le problème du Souffle, c'est qu'il va trop vite.",
  contexte: "La jungle. Le point d'eau s'est tari sans raison visible.",
  texte_accessible:
    "Sélène cherchait un coupable, une seule cause. Elle apprend qu'il y a très longtemps, de tout petits êtres de la mer ont rempli l'air d'oxygène. Ce gaz était un poison pour beaucoup de microbes de l'époque. Le monde a toujours changé. Le vrai problème du Souffle, c'est qu'il va trop vite pour qu'on puisse réparer.",
};
const CHAMPS = Object.keys(ANCIEN);

let sauvegarde = null;
let creee = false;

async function executer() {
  assert.ok(MIGRATION, 'migrations/409_*.sql attendue');
  const sql = fs.readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8');
  let total = 0;
  for (const stmt of splitSqlStatements(sql)) {
    const [res] = await pool.query(stmt);
    total += Number(res?.changedRows || 0);
  }
  return total;
}

const page = () =>
  queryOne(`SELECT ${CHAMPS.join(', ')} FROM gl_lore_feuillets WHERE feuillet_code = ?`, [CODE]);

async function poser(valeurs) {
  await pool.query(
    `UPDATE gl_lore_feuillets SET ${CHAMPS.map((c) => `${c} = ?`).join(', ')} WHERE feuillet_code = ?`,
    [...CHAMPS.map((c) => valeurs[c]), CODE],
  );
}

before(async () => {
  await initSchema();
  sauvegarde = await page();
  if (!sauvegarde) {
    // Un test antérieur de la suite peut avoir vidé le carnet : on pose une page minimale.
    await pool.query(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, statut)
       VALUES (?, 'feuillet', 'Le point d''eau tari', 'actif')`,
      [CODE],
    );
    creee = true;
  }
});

after(async () => {
  if (creee) {
    await pool.query('DELETE FROM gl_lore_feuillets WHERE feuillet_code = ?', [CODE]);
  } else if (sauvegarde) {
    await poser(sauvegarde);
  }
});

test('migration 409 : la page ne dit plus « monstre » ni « bête à terrasser »', async () => {
  await poser(ANCIEN);
  const changees = await executer();
  assert.equal(changees, 5);
  const apres = await page();
  for (const c of CHAMPS) assert.equal(apres[c], NOUVEAU[c], c);
  for (const c of CHAMPS) {
    assert.doesNotMatch(apres[c], /monstre|bête à terrasser|méchant|sans raison\./iu, c);
  }
});

test('migration 409 : idempotente', async () => {
  await poser(ANCIEN);
  await executer();
  assert.equal(await executer(), 0);
});

test('migration 409 : une retouche faite à la main est respectée', async () => {
  const retouche = { ...ANCIEN, idee_cle: 'Une idée clé réécrite par le prof.' };
  await poser(retouche);
  await executer();
  const apres = await page();
  assert.equal(apres.idee_cle, 'Une idée clé réécrite par le prof.');
  assert.equal(apres.incipit, NOUVEAU.incipit);
});
