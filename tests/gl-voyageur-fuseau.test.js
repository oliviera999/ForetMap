'use strict';

/**
 * « Seconde chance » sous une base à l'heure locale (suite de l'audit du 20/12/2026).
 * `locked_until` est écrit en UTC par `lib/learningGatingCooldown.js` : comparé à `NOW()` sur un
 * serveur à UTC+1, un délai d'une heure semblait déjà passé. Aucune fiche n'était proposée, et
 * le délai ne se levait pas alors qu'il bloquait toujours l'élève.
 */

require('./helpers/setup');
const { remettreFuseauDuServeur, verifierHeureLocale } = require('./helpers/fuseauBase');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { invalidateModulesCache, invalidateGameplayCache } = require('../lib/glSettings');
const {
  getResourceCooldownState,
  registerResourceCooldown,
  touchWrongAttempts,
} = require('../lib/learningGatingCooldown');
const {
  assignPlayerToGameTeam,
  createGlAdmin,
  createGlChapterWithMarker,
  createGlClass,
  createGlGameWithTeams,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');

const DELAI_HEURES = 1;
const stamp = Date.now();
let classId = null;
let equipe = null;
let compteur = 0;
const reglagesTrouves = new Map();

/** Écrit un réglage G&L (JSON), ou l'efface si `json` est `null`. */
async function ecrireReglage(cle, json) {
  if (json == null) await db.execute('DELETE FROM gl_settings WHERE `key` = ?', [cle]);
  else {
    await db.execute(
      `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, ?, NOW())
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
      [cle, json],
    );
  }
  invalidateModulesCache();
  invalidateGameplayCache();
}

/** Pose un réglage en gardant la valeur trouvée, rétablie en fin de fichier. */
async function poserReglage(cle, valeur) {
  const row = await db.queryOne('SELECT value_json FROM gl_settings WHERE `key` = ?', [cle]);
  reglagesTrouves.set(cle, row?.value_json ?? null);
  await ecrireReglage(cle, JSON.stringify(valeur));
}

before(async () => {
  await db.initSchema();
  await verifierHeureLocale();
  await poserReglage('modules.voyageur_enabled', true);
  await poserReglage('gameplay.tenir_delai_fiche_secondes', DELAI_HEURES * 3600);
  const admin = await createGlAdmin({ email: `mj.voy.fuseau.${stamp}@example.com` });
  classId = (await createGlClass({ adminId: admin.id, name: `Classe voy fuseau ${stamp}` })).id;
  // Le sortilège ne se lance que pendant une traversée : une partie en pause suffit.
  const { chapter } = await createGlChapterWithMarker({
    slug: `voy-fuseau-${stamp}`,
    title: `Chapitre voy fuseau ${stamp}`,
  });
  const { game, teams } = await createGlGameWithTeams({
    classId,
    chapterId: chapter.id,
    createdBy: admin.id,
    status: 'paused',
    name: `Partie voy fuseau ${stamp}`,
    teams: [{ name: 'Les Ronces', type: 'unicorn', mascotId: 'gl-licorne-test' }],
  });
  equipe = { gameId: game.id, teamId: teams[0].id };
});

after(async () => {
  for (const [cle, json] of reglagesTrouves) await ecrireReglage(cle, json);
  await remettreFuseauDuServeur();
});

/** Un joueur par test : le sortilège ne sert qu'une fois par chapitre. */
async function nouveauJoueur() {
  compteur += 1;
  const pseudo = `voy-fuseau-${compteur}-${stamp}`;
  const { id } = await createGlPlayer({ classId, pseudo });
  await assignPlayerToGameTeam({ ...equipe, playerId: id });
  const { playerToken } = await signTokens({ playerId: id, playerPseudo: pseudo });
  return {
    reader: { reader_user_type: 'gl_player', reader_user_id: String(id) },
    token: playerToken,
  };
}

const fiche = (nom) => ({ product: 'gl', resourceType: 'species', resourceRef: `${nom}-${stamp}` });

/** Mauvaise réponse donnée il y a `minutes` : le délai est posé par le code de l'application. */
async function delaiPoseIlYA(joueur, nom, minutes) {
  await registerResourceCooldown(db, {
    ...fiche(nom),
    reader: joueur.reader,
    questionCode: 'Q1',
    retryHours: DELAI_HEURES,
    nowMs: Date.now() - minutes * 60_000,
  });
  return `species:${nom}-${stamp}`;
}

async function estBloque(joueur, nom) {
  const etat = await getResourceCooldownState(db, {
    ...fiche(nom),
    reader: joueur.reader,
    retryHours: DELAI_HEURES,
  });
  return etat.locked;
}

async function ciblesDe(joueur) {
  const res = await request(app)
    .get('/api/gl/voyageur/spells/seconde_chance/targets')
    .set('Authorization', `Bearer ${joueur.token}`)
    .expect(200);
  return res.body.items.map((item) => item.target);
}

const lancer = (joueur, target) =>
  request(app)
    .post('/api/gl/voyageur/spells/seconde_chance/cast')
    .set('Authorization', `Bearer ${joueur.token}`)
    .send({ target });

for (const minutes of [0, 55]) {
  test(`délai posé il y a ${minutes} min : fiche proposée, délai levé, base à UTC+1`, async () => {
    const joueur = await nouveauJoueur();
    const cible = await delaiPoseIlYA(joueur, `encours-${minutes}`, minutes);
    assert.equal(await estBloque(joueur, `encours-${minutes}`), true);
    assert.deepEqual(await ciblesDe(joueur), [cible]);

    const res = await lancer(joueur, cible).expect(200);
    assert.equal(res.body.spell.charged, false);
    assert.equal(await estBloque(joueur, `encours-${minutes}`), false);
    assert.deepEqual(await ciblesDe(joueur), []);
  });
}

test('délai déjà passé et simple comptage d’erreurs : jamais proposés, sortilège gardé', async () => {
  const joueur = await nouveauJoueur();
  const passe = await delaiPoseIlYA(joueur, 'passe', DELAI_HEURES * 60 + 1);
  await touchWrongAttempts(db, {
    ...fiche('comptage'),
    reader: joueur.reader,
    questionCode: 'Q1',
    attempts: 1,
  });
  const enCours = await delaiPoseIlYA(joueur, 'encours', 0);
  assert.deepEqual(await ciblesDe(joueur), [enCours]);

  for (const cible of [passe, `species:comptage-${stamp}`]) {
    const res = await lancer(joueur, cible).expect(404);
    assert.equal(res.body.code, 'TARGET_NOT_FOUND');
  }
  // Un refus ne consomme pas la charge : le sortilège sert encore sur le délai en cours.
  await lancer(joueur, enCours).expect(200);
});
