'use strict';

/**
 * « Tenir à deux » v2 — exports CSV par classe (spec § 11) : en-têtes, une ligne par élève ×
 * séance, BOM + `;`, joueur → 403, aucune bourse ni classement. Fixtures anonymes.
 *
 * C17 (audit 30/11, décision du 1er décembre 2026) : une ligne d'avertissement précède l'en-tête
 * de l'export Team Spirit ; un élève absent au tour, ou en retrait pendant le tour (même
 * brièvement), n'a pas de ligne pour ce tour.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { TEAM_SPIRIT_WARNING } = require('../lib/glTenirExports');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await initSchema();
  // 8 joueurs sur 4 équipes : Gnomes A compte deux élèves (players[0] et players[4]).
  ctx = await createTenirGame({ stamp: Date.now(), playerCount: 8 });
  await execute(
    `INSERT INTO gl_game_team_spirit (game_id, round_number, team_id, cartes_gardees, cartes_json) VALUES (?, 1, ?, 5, '["Question","Écoute"]'), (?, 2, ?, 6, NULL)
     ON DUPLICATE KEY UPDATE cartes_gardees = VALUES(cartes_gardees)`,
    [ctx.game.id, ctx.teams[0].id, ctx.game.id, ctx.teams[0].id],
  );
  // Tour 1 clos il y a deux heures, tour 2 ouvert depuis une heure.
  await execute(
    `INSERT INTO gl_game_rounds (game_id, round_number, started_at, ended_at, phase)
     VALUES (?, 1, NOW() - INTERVAL 3 HOUR, NOW() - INTERVAL 2 HOUR, 'clos'),
            (?, 2, NOW() - INTERVAL 1 HOUR, NULL, 'jeu')
     ON DUPLICATE KEY UPDATE started_at = VALUES(started_at), ended_at = VALUES(ended_at)`,
    [ctx.game.id, ctx.game.id],
  );
  // players[0] absent au tour 1.
  await execute(
    'INSERT IGNORE INTO gl_game_round_absences (game_id, round_number, player_id) VALUES (?, 1, ?)',
    [ctx.game.id, ctx.players[0].id],
  );
  // players[4] en retrait dix minutes pendant le tour 2 (retrait bref, déjà levé).
  await execute(
    `INSERT INTO gl_game_retraits (game_id, player_id, entree_at, sortie_at)
     VALUES (?, ?, NOW() - INTERVAL 30 MINUTE, NOW() - INTERVAL 20 MINUTE)`,
    [ctx.game.id, ctx.players[4].id],
  );
  // Badges du moteur commun (migration 339) : un palier calculé et un badge décerné avec un mot.
  await execute(
    `INSERT IGNORE INTO gl_player_rewards (player_id, reward_key, source_type, source_ref, awarded_at)
     VALUES (?, 'chasse.pages.1', 'page_trouvee', 'cz-p1-01', NOW())`,
    [ctx.players[0].id],
  );
  await execute(
    `INSERT IGNORE INTO gl_player_rewards (player_id, reward_key, source_type, awarded_at, awarded_by_user_id, note)
     VALUES (?, 'manuel.esprit_equipe.1', 'manual', NOW(), ?, 'Merci pour ta place laissée.')`,
    [ctx.players[0].id, String(ctx.admin.id)],
  );
});

test('team-spirit.csv : BOM, séparateur ; en-têtes, une ligne par élève × séance, sans bourse', async () => {
  const res = await request(app)
    .get(`/api/gl/admin/classes/${ctx.cls.id}/exports/team-spirit.csv`)
    .set(auth(ctx.adminToken));
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers['content-type'], /text\/csv/);
  assert.ok(res.text.startsWith('﻿'));
  const lines = res.text.replace('﻿', '').trim().split('\r\n');
  assert.equal(lines[0], TEAM_SPIRIT_WARNING);
  assert.match(lines[0], /^Avertissement : la colonne « equipe » est l’équipe actuelle/);
  assert.equal(
    lines[1],
    'eleve;prenom;nom;partie;chapitre;tour;date;equipe;peuple;cartes_gardees;cartes_nommees',
  );
  // Gnomes A : 2 élèves × 2 séances, moins l'absent du tour 1 et le retrait du tour 2.
  const data = lines.slice(2);
  assert.equal(data.length, 2, res.text);
  const tour = (l) => l.split(';')[5];
  const tour1 = data.filter((l) => tour(l) === '1');
  const tour2 = data.filter((l) => tour(l) === '2');
  assert.equal(tour1.length, 1, res.text);
  assert.ok(tour1[0].startsWith(`${ctx.players[4].pseudo};`), 'tour 1 : seulement le second élève');
  assert.ok(tour1[0].includes(';gnomes;5;'));
  assert.ok(tour1[0].includes('Question, Écoute'));
  assert.equal(tour2.length, 1, res.text);
  assert.ok(
    tour2[0].startsWith(`${ctx.players[0].pseudo};`),
    'tour 2 : seulement le premier élève',
  );
  assert.doesNotMatch(res.text, /health|power|classement|cœur|gemme/i);
});

test('badges.csv : en-têtes et lignes (clé, titre, palier, date, mot) ; un joueur est refusé (403)', async () => {
  const res = await request(app)
    .get(`/api/gl/admin/classes/${ctx.cls.id}/exports/badges.csv`)
    .set(auth(ctx.adminToken));
  assert.equal(res.status, 200, res.text);
  const lines = res.text.replace('﻿', '').trim().split('\r\n');
  assert.equal(lines[0], 'eleve;prenom;nom;badge;libelle;palier;date;mot');
  assert.equal(lines.length, 3, res.text);
  assert.ok(lines.some((l) => l.includes('chasse.pages.1;Trouveuse / Trouveur;Fil;')));
  assert.ok(lines.some((l) => l.includes('manuel.esprit_equipe.1;Esprit d’équipe;;')));
  assert.ok(lines.some((l) => l.includes('Merci pour ta place laissée.')));
  assert.doesNotMatch(res.text, /classement|rang|total/i);
  const forbidden = await request(app)
    .get(`/api/gl/admin/classes/${ctx.cls.id}/exports/badges.csv`)
    .set(auth(ctx.players[0].token));
  assert.equal(forbidden.status, 403);
  const missing = await request(app)
    .get('/api/gl/admin/classes/999999/exports/badges.csv')
    .set(auth(ctx.adminToken));
  assert.equal(missing.status, 404);
});
