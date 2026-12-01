'use strict';

/**
 * Audit du 19/11/2026, S9 (confirmé le 30/11) — réglage `self_only` en « Tenir à deux ».
 *
 * `self_only` est le défaut du registre (`gameplay.spell_cast_contribution_mode`). En « Tenir »,
 * l'écran de l'élève renvoie le pot pré-rempli tel quel, une ligne par membre ; le contrôle du
 * jeu classique (`canEditPlayerContribution`) refusait alors toute ligne d'un camarade (403
 * `CONTRIBUTION_FORBIDDEN`) : un pot à plusieurs ne se réglait pas depuis le compte d'un élève.
 * En « Tenir », pour un compte non staff, la règle « bourse au propriétaire » remplace ce
 * contrôle : renvoyer le pot tel quel passe, alléger la part d'un camarade aussi, l'alourdir
 * reste refusé (403 `BOURSE_AU_PROPRIETAIRE`). Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');

const CLE = 'gameplay.spell_cast_contribution_mode';
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();
let avantReglage = null;

const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));
const partsDu = async (draftId) =>
  db.queryAll(
    'SELECT player_id, gems FROM gl_spell_cast_contributions WHERE draft_id = ? ORDER BY player_id ASC',
    [draftId],
  );

before(async () => {
  await db.initSchema();
  const row = await db.queryOne('SELECT value_json FROM gl_settings WHERE `key` = ? LIMIT 1', [
    CLE,
  ]);
  avantReglage = row ? JSON.parse(row.value_json) : 'coordinator';
});

after(async () => {
  await setGlSetting(CLE, avantReglage);
});

test('S9 : `self_only` en « Tenir » — le pot renvoyé tel quel passe (200), alourdir un camarade reste refusé', async () => {
  // Relais (SL044, 3 gemmes) : sort des gnomes, plateau 2 ; l'équipe 0 a trois membres.
  const c = await createTenirGame({
    stamp: (stamp += 1),
    plateau: 2,
    settings: { [CLE]: 'self_only' },
  });
  for (const p of c.players) await setPlayerBourses(p.id, 3, 3);
  await ouvrirTourEnJeu(request, app, c);
  // Le Relais ne fait venir qu'une équipe derrière le lanceur (audit du 01/12/2026, S3).
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    c.markers[4].id,
    c.teams[0].id,
  ]);
  const [eleve, camarade] = membres(c, 0);
  const pot = await request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(eleve.token))
    .send({ spellCode: 'SL044', teamId: c.teams[0].id });
  assert.equal(pot.status, 201, JSON.stringify(pot.body));
  const draftId = pot.body.draft.id;
  const preRempli = await partsDu(draftId);
  assert.ok(
    preRempli.filter((r) => Number(r.gems) > 0).length > 1,
    `pot à plusieurs : ${JSON.stringify(preRempli)}`,
  );

  // L'écran renvoie une ligne par membre, telle quelle.
  const lignes = membres(c, 0).map((m) => {
    const part = preRempli.find((r) => Number(r.player_id) === m.id);
    return { playerId: m.id, gems: part ? Number(part.gems) : 0, hearts: 0 };
  });
  const telQuel = await request(app)
    .put(api(c, `/spell-casts/drafts/${draftId}/contributions`))
    .set(auth(eleve.token))
    .send({ contributions: lignes });
  assert.equal(telQuel.status, 200, JSON.stringify(telQuel.body));
  assert.deepEqual(await partsDu(draftId), preRempli, 'rien ne change');

  // Alourdir la part d'un camarade : refusé, rien n'est écrit.
  const alourdi = lignes.map((l) => (l.playerId === camarade.id ? { ...l, gems: l.gems + 1 } : l));
  const refus = await request(app)
    .put(api(c, `/spell-casts/drafts/${draftId}/contributions`))
    .set(auth(eleve.token))
    .send({ contributions: alourdi });
  assert.equal(refus.status, 403, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'BOURSE_AU_PROPRIETAIRE');
  assert.deepEqual(await partsDu(draftId), preRempli);

  // Le pot à plusieurs se lance depuis le compte de l'élève.
  const lance = await request(app)
    .post(api(c, `/spell-casts/drafts/${draftId}/launch`))
    .set(auth(eleve.token));
  assert.equal(lance.status, 200, JSON.stringify(lance.body));
});
