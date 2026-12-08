'use strict';

/**
 * Relais (SL044) pendant que les tablettes jouent en parallèle.
 *
 * Le lancement d'un sort ouvre un instantané REPEATABLE READ (lecture des parts du pot)
 * avant d'exécuter l'effet. `loadTeams` renvoie cet instantané : sans lecture verrouillée,
 * un jet commité entre-temps reste invisible, et l'équipe est reposée sur la case du lanceur.
 *
 * Audit du 01/12/2026, S3 : le Relais n'emmène qu'une équipe **strictement derrière** le
 * lanceur. La cible se choisit sur les positions courantes, sous le verrou de l'effet : si
 * l'équipe en retard de l'instantané est passée devant, c'est la suivante qui vient, ou
 * personne (409 `SPELL_AUCUNE_CIBLE`, la transaction du lancement annule le débit).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { applySpellEffectTx } = require('../lib/glSpellEffectsApply');

let ctx;

async function poser(teamId, marker) {
  await db.execute(
    'UPDATE gl_teams SET position_marker_id = ?, position_x_pct = NULL, position_y_pct = NULL WHERE id = ?',
    [marker.id, teamId],
  );
}

async function caseDe(teamId) {
  const row = await db.queryOne('SELECT position_marker_id AS m FROM gl_teams WHERE id = ?', [
    teamId,
  ]);
  return ctx.markers.findIndex((m) => Number(m.id) === Number(row.m));
}

/**
 * Lance l'effet du Relais de `lanceur` après un instantané pris avant le jet de `retard`, qui
 * commite entre-temps son passage en case `caseApresJet`. Rend la promesse de l'effet réglée.
 */
async function relaisPendantUnJet({ lanceur, retard, caseApresJet }) {
  let ouvert;
  const instantanePris = new Promise((resolve) => {
    ouvert = resolve;
  });
  let deplacee;
  const jetCommite = new Promise((resolve) => {
    deplacee = resolve;
  });

  const effet = db.withTransaction(async (tx) => {
    // Même naissance d'instantané que `finalizeCastTx` (lecture simple avant l'effet).
    await tx.queryOne('SELECT id FROM gl_games WHERE id = ?', [ctx.game.id]);
    ouvert();
    await jetCommite;
    return applySpellEffectTx(tx, {
      gameId: ctx.game.id,
      draft: { id: 1, team_id: lanceur.id, partner_team_id: null },
      spell: {
        spellCode: 'SL044',
        nom: 'Relais',
        execution: 'auto',
        effetCourt: 'l’équipe la plus en retard rejoint la case du lanceur',
      },
      params: {},
      roundNumber: 0,
      settings: null,
      actor: { actorType: 'mj', actorId: '1' },
    });
  });

  try {
    await instantanePris;
    // La tablette de l'équipe en retard jette et commite : elle passe devant.
    await poser(retard.id, ctx.markers[caseApresJet]);
    deplacee();
    return await effet.then(
      (r) => ({ ok: true, r }),
      (err) => ({ ok: false, err }),
    );
  } finally {
    deplacee();
  }
}

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: `relais-${Date.now()}`, plateau: 2 });
});

test('S3 : lanceur en 4, l’équipe en retard jette jusqu’en 9, les autres en 6 et 7 → 409, personne ne bouge', async () => {
  const [gnomes, secondes, retard, autres] = ctx.teams;
  // 12 cases (0…11, la dernière est le camp). Dans l'instantané, une équipe est en 1 :
  // derrière le lanceur. Son jet commité la pose en 9 ; plus personne n'est derrière.
  await poser(gnomes.id, ctx.markers[4]);
  await poser(retard.id, ctx.markers[1]);
  await poser(secondes.id, ctx.markers[6]);
  await poser(autres.id, ctx.markers[7]);

  const res = await relaisPendantUnJet({ lanceur: gnomes, retard, caseApresJet: 9 });
  assert.equal(res.ok, false, `refus attendu : ${JSON.stringify(res.r)}`);
  assert.equal(res.err.code, 'SPELL_AUCUNE_CIBLE');
  assert.equal(res.err.status, 409);

  assert.equal(await caseDe(retard.id), 9, 'le jet déjà commis reste sur le plateau');
  assert.equal(await caseDe(secondes.id), 6, 'une équipe devant le lanceur ne recule pas');
  assert.equal(await caseDe(autres.id), 7);
  assert.equal(await caseDe(gnomes.id), 4);
});

test('S3 : lanceur en 8, une équipe passe de 1 à 9 après l’instantané, les autres en 6 et 7 → l’équipe en 6 rejoint 8', async () => {
  const [gnomes, secondes, retard, autres] = ctx.teams;
  await poser(gnomes.id, ctx.markers[8]);
  await poser(retard.id, ctx.markers[1]);
  await poser(secondes.id, ctx.markers[6]);
  await poser(autres.id, ctx.markers[7]);

  const res = await relaisPendantUnJet({ lanceur: gnomes, retard, caseApresJet: 9 });
  assert.equal(res.ok, true, res.err?.stack);
  assert.equal(res.r.result.targetTeamId, Number(secondes.id));

  assert.equal(await caseDe(retard.id), 9, 'le jet déjà commis reste sur le plateau');
  assert.equal(
    await caseDe(secondes.id),
    8,
    'le Relais emmène l’équipe qui est vraiment la plus en retard',
  );
  assert.equal(await caseDe(gnomes.id), 8);
  assert.equal(await caseDe(autres.id), 7);
});
