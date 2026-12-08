'use strict';

/**
 * Audit du 19/11/2026, S10 (confirmé le 30/11) — jeu classique : régler ou lancer le pot d'une
 * autre équipe.
 *
 * `assertActeurDuPot` ne contrôlait l'acteur qu'en « Tenir à deux ». En jeu classique, un élève
 * de l'équipe B qui connaît l'identifiant d'un pot de l'équipe A le réglait (mode
 * `coordinator`) et le lançait : il débitait les élèves de A. Désormais, hors « Tenir », un
 * compte non staff doit pouvoir choisir l'équipe du pot (`canSelectTeam`, portée du réglage
 * `gameplay.spell_cast_team_scope`), sinon 403 `TEAM_FORBIDDEN`. En portée `any_team`, rien ne
 * change. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { invalidateGameplayCache, invalidateModulesCache } = require('../lib/glSettings');
const { signAuthToken } = require('../middleware/requireTeacher');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const CLES = [
  'gameplay.vitality_enabled',
  'modules.spell_cast_enabled',
  'gameplay.spell_cast_contribution_mode',
  'gameplay.spell_cast_team_scope',
  'gameplay.spell_cast_mj_only',
  'gameplay.spell_cast_approval_mode',
];
let reglagesAvant = [];
let gameId;
let teamAId;
let teamBId;
let a1;
let a2;
let b1;

async function regler(teamScope) {
  const valeurs = {
    'gameplay.vitality_enabled': true,
    'modules.spell_cast_enabled': true,
    'gameplay.spell_cast_contribution_mode': 'coordinator',
    'gameplay.spell_cast_team_scope': teamScope,
    'gameplay.spell_cast_mj_only': false,
    'gameplay.spell_cast_approval_mode': 'auto',
  };
  for (const [key, value] of Object.entries(valeurs)) {
    await execute(
      `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, ?, NOW())
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
      [key, JSON.stringify(value)],
    );
  }
  invalidateGameplayCache();
  invalidateModulesCache();
}

const jetonJoueur = (player, teamId, classId) =>
  signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(player.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read', 'gl.action.request'],
    displayName: player.pseudo,
    classId,
    teamId,
    gameId,
  });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${gameId}${p}`;
const bourses = async () =>
  (
    await queryAll(
      `SELECT id, health_points, power_points FROM gl_players WHERE id IN (?, ?, ?) ORDER BY id ASC`,
      [a1.id, a2.id, b1.id],
    )
  ).map((r) => `${r.id}:${r.health_points}:${r.power_points}`);
const statutDu = async (draftId) =>
  String(
    (await queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [draftId])).status,
  );

/** Pot du sort à 2 gemmes, ouvert par un élève de A pour son équipe. */
async function potDeA() {
  await execute(
    "UPDATE gl_spell_cast_drafts SET status = 'cancelled' WHERE game_id = ? AND status = 'collecting'",
    [gameId],
  );
  const r = await request(app)
    .post(api('/spell-casts/drafts'))
    .set(auth(a1.token))
    .send({ spellCode: 'SCX01', teamId: teamAId });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.draft.id;
}
const reglerPot = (draftId, jeton) =>
  request(app)
    .put(api(`/spell-casts/drafts/${draftId}/contributions`))
    .set(auth(jeton))
    .send({
      contributions: [
        { playerId: a1.id, gems: 1, hearts: 0 },
        { playerId: a2.id, gems: 1, hearts: 0 },
      ],
    });
const lancer = (draftId, jeton) =>
  request(app)
    .post(api(`/spell-casts/drafts/${draftId}/launch`))
    .set(auth(jeton));

before(async () => {
  await initSchema();
  reglagesAvant = await queryAll(
    `SELECT \`key\`, value_json FROM gl_settings WHERE \`key\` IN (${CLES.map(() => '?').join(', ')})`,
    CLES,
  );
  await regler('own_team');
  const admin = await createGlAdmin({
    email: `s10.mj.${stamp}@ecole.local`,
    displayName: 'MJ S10',
  });
  const cls = await createGlClass({
    name: `Classe S10 ${stamp}`,
    school: 'Ecole Test',
    adminId: admin.id,
  });
  const { chapter } = await createGlChapterWithMarker({
    slug: `ch-s10-${stamp}`,
    title: 'Chapitre S10',
  });
  await execute(
    `INSERT INTO gl_spells (spell_code, category_slug, nom, emoji, cout_gemmes, cout_coeurs, effet_court, statut, created_at, updated_at)
     VALUES ('SCX01', 'vie', 'Sort S10', '💎', 2, 0, NULL, 'officiel', NOW(), NOW())
     ON DUPLICATE KEY UPDATE cout_gemmes = 2, cout_coeurs = 0, statut = 'officiel', updated_at = NOW()`,
  );
  await execute(
    `INSERT INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, 'SCX01', 0)
     ON DUPLICATE KEY UPDATE order_index = VALUES(order_index)`,
    [chapter.id],
  );
  const { game, teams } = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    createdBy: admin.id,
    status: 'live',
    name: `Partie S10 ${stamp}`,
    teams: [
      { name: 'Gnomes S10', type: 'gnome' },
      { name: 'Licornes S10', type: 'unicorn' },
    ],
  });
  gameId = Number(game.id);
  teamAId = Number(teams[0].id);
  teamBId = Number(teams[1].id);
  const joueur = async (suffixe, teamId) => {
    const p = await createGlPlayer({
      classId: cls.id,
      pseudo: `s10-${suffixe}-${stamp}`,
      healthPoints: 5,
      powerPoints: 5,
    });
    await assignPlayerToGameTeam({ gameId, teamId, playerId: p.id });
    return {
      id: Number(p.id),
      pseudo: p.pseudo,
      token: await jetonJoueur(p, teamId, cls.id),
    };
  };
  a1 = await joueur('a1', teamAId);
  a2 = await joueur('a2', teamAId);
  b1 = await joueur('b1', teamBId);
});

after(async () => {
  for (const r of reglagesAvant) {
    await execute('UPDATE gl_settings SET value_json = ? WHERE `key` = ?', [r.value_json, r.key]);
  }
  invalidateGameplayCache();
  invalidateModulesCache();
});

test('S10 : portée `own_team` — un élève de B ne règle ni ne lance le pot de A (403), bourses intactes', async () => {
  await regler('own_team');
  const draftId = await potDeA();
  const avant = await bourses();

  const reglage = await reglerPot(draftId, b1.token);
  assert.equal(reglage.status, 403, JSON.stringify(reglage.body));
  assert.equal(reglage.body.code, 'TEAM_FORBIDDEN');
  const parts = await queryAll(
    'SELECT player_id FROM gl_spell_cast_contributions WHERE draft_id = ? AND gems > 0',
    [draftId],
  );
  assert.deepEqual(parts, [], 'aucune part écrite');

  // L'élève de A règle son pot ; l'élève de B tente de le lancer.
  const parA = await reglerPot(draftId, a1.token);
  assert.equal(parA.status, 200, JSON.stringify(parA.body));
  const lancement = await lancer(draftId, b1.token);
  assert.equal(lancement.status, 403, JSON.stringify(lancement.body));
  assert.equal(lancement.body.code, 'TEAM_FORBIDDEN');
  assert.deepEqual(await bourses(), avant, 'personne n’est débité');
  assert.equal(await statutDu(draftId), 'collecting');

  // L'équipe du pot le lance toujours.
  const parSonEquipe = await lancer(draftId, a2.token);
  assert.equal(parSonEquipe.status, 200, JSON.stringify(parSonEquipe.body));
});

test('S10 : portée `any_team` — inchangé, l’élève de B règle et lance le pot de A (200)', async () => {
  await regler('any_team');
  try {
    const draftId = await potDeA();
    const reglage = await reglerPot(draftId, b1.token);
    assert.equal(reglage.status, 200, JSON.stringify(reglage.body));
    const lancement = await lancer(draftId, b1.token);
    assert.equal(lancement.status, 200, JSON.stringify(lancement.body));
    assert.equal(await statutDu(draftId), 'cast');
  } finally {
    await regler('own_team');
  }
});
