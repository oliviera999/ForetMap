'use strict';

/**
 * « Tenir à deux » v2 — le chapardeur (spec § 13). Une fois par chapitre, en phase `souffle`
 * du tour tiré à la création de l'état (2–4) : une gemme de la bourse la plus pleine du groupe
 * part au nid. Personne ne sait qui (payload privé) ; l'élève voit une plume. La prochaine page
 * trouvée rend le nid au membre le moins riche de l'équipe découvreuse ; un nid encore posé au
 * Seuil revient à l'élève chapardé (`solderNidAuSeuilTx`, audit du 03/12, M26). Égalités : tirage au
 * sort (`randomInt`). Ensemble unifié (M1) : une seule monnaie — le chapardeur ne compte et ne
 * prend que des gemmes ; un nid resté en cœurs d'avant la conversion est rendu en gemme.
 *
 * Audit du 02/12/2026 (décision du 01/12) : les absents du tour (`gl_game_round_absences`) sont
 * exclus à la prise comme à la rendue ; le Retrait reste compté (patron `lecteursDuGainTx` de
 * `lib/glChasse.js`, pas `listPresentMembers`). La rendue passe `reserveTeamId` ; sans
 * bénéficiaire, la gemme va à la réserve de la caravane de l'équipe. Réglage `surplus_reserve`
 * coupé et aucun présent qui puisse la recevoir (tous absents, ou tous au plafond) : le nid reste
 * en place jusqu'à la prochaine page (choix du prof, § 13.4 point 4) — ou jusqu'au Seuil, qui le
 * rend à l'élève chapardé (audit du 03/12, M26, option A).
 */

const glRandom = require('./glRandom');
const { insertGameEvent } = require('./glGameEvents');
const { applyPlayerVitalityDelta, resolveVitalityCaps, clampVitality } = require('./glVitality');
const { parseJsonColumn, resolveTenirSettings, surplusReserveActif } = require('./glTenir');
const { creditReserveTx } = require('./glBourses');

/**
 * Absents du tour (`Set` d'identifiants ; vide hors tour). Require paresseux : `glTour` requiert
 * déjà ce module.
 */
async function absentsDuTour(tx, gameId, roundNumber) {
  const round = Number(roundNumber) || 0;
  if (!round) return new Set();
  const { loadAbsences } = require('./glTour');
  return new Set(await loadAbsences(tx, gameId, round));
}

function pickRandom(list, randomInt = glRandom.randomInt) {
  if (!list.length) return null;
  return list[list.length === 1 ? 0 : randomInt(0, list.length)];
}

async function chapardeurTx(
  tx,
  { gameId, roundNumber, resolved, actorId = null, randomInt = null },
) {
  if (!resolved?.chapardeur) return null;
  const draw = randomInt || glRandom.forGame(gameId).randomInt;
  const state = await tx.queryOne(
    'SELECT * FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1 FOR UPDATE',
    [gameId],
  );
  if (!state) return null;
  if (Number(state.chapardeur_round) !== Number(roundNumber)) return null;
  const done = await tx.queryOne(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'chapardeur' LIMIT 1",
    [gameId],
  );
  if (done) return null;
  const members = await tx.queryAll(
    `SELECT p.id, p.power_points FROM gl_team_members tm
       INNER JOIN gl_players p ON p.id = tm.player_id WHERE tm.game_id = ? ORDER BY p.id ASC`,
    [gameId],
  );
  // Les absents du tour ne sont pas visités ; une ou un membre en Retrait, si.
  const absents = await absentsDuTour(tx, gameId, roundNumber);
  const totals = members
    .filter((m) => !absents.has(Number(m.id)))
    .map((m) => ({ id: Number(m.id), power: clampVitality(m.power_points) }));
  if (!totals.length) return null;
  const maxTotal = Math.max(...totals.map((m) => m.power));
  if (maxTotal <= 0) return null;
  const richest = pickRandom(
    totals.filter((m) => m.power === maxTotal),
    draw,
  );
  const ressource = 'power';
  await applyPlayerVitalityDelta(tx, {
    playerId: richest.id,
    healthDelta: 0,
    powerDelta: -1,
    cause: 'chapardeur',
    gameId,
  });
  const nid = { playerId: richest.id, ressource, pris_at: new Date().toISOString() };
  await tx.execute(
    'UPDATE gl_game_tenir_state SET nid_json = ?, updated_at = NOW() WHERE game_id = ?',
    [JSON.stringify(nid), gameId],
  );
  await tx.execute(
    'UPDATE gl_game_rounds SET chapardeur_at = NOW() WHERE game_id = ? AND round_number = ?',
    [gameId, roundNumber],
  );
  const event = await insertGameEvent(tx, {
    gameId,
    actorType: 'system',
    actorId: actorId != null ? String(actorId) : null,
    eventType: 'chapardeur',
    // Jamais l'identité du chapardé : seul le numéro du tour est public.
    payload: {
      roundNumber,
      playerId: richest.id,
      ressource,
      private: true,
      publicKeys: ['roundNumber'],
    },
  });
  return { event, nid };
}

/**
 * Le nid revient au membre présent le moins riche de l'équipe découvreuse (égalité → tirage).
 * Les absents de `roundNumber` sont écartés (aucun tour : tous les membres). Sans bénéficiaire,
 * la gemme va à la réserve de la caravane de l'équipe — si le réglage `surplus_reserve` est
 * coupé, le nid reste en place (`null`), de même quand tous les présents sont au plafond. Un nid
 * resté en place jusqu'à la fin du chapitre est soldé au Seuil (`solderNidAuSeuilTx`).
 */
async function rendreNidTx(tx, { gameId, teamId, settings, roundNumber = null, randomInt = null }) {
  const draw = randomInt || glRandom.forGame(gameId).randomInt;
  const state = await tx.queryOne(
    'SELECT nid_json FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1 FOR UPDATE',
    [gameId],
  );
  const nid = parseJsonColumn(state?.nid_json, null);
  if (!nid || !nid.ressource) return null;
  const members = await tx.queryAll(
    `SELECT p.id, p.power_points FROM gl_team_members tm
       INNER JOIN gl_players p ON p.id = tm.player_id WHERE tm.game_id = ? AND tm.team_id = ? ORDER BY p.id ASC`,
    [gameId, teamId],
  );
  const absents = await absentsDuTour(tx, gameId, roundNumber);
  const totals = members
    .filter((m) => !absents.has(Number(m.id)))
    .map((m) => ({ id: Number(m.id), total: clampVitality(m.power_points) }));
  const game = await tx.queryOne(
    'SELECT tenir_profil, tenir_overrides_json FROM gl_games WHERE id = ? LIMIT 1',
    [gameId],
  );
  const reserveActive = surplusReserveActif(resolveTenirSettings(settings, game));
  const caps = resolveVitalityCaps(settings);
  const viderNid = () =>
    tx.execute(
      'UPDATE gl_game_tenir_state SET nid_json = NULL, updated_at = NOW() WHERE game_id = ?',
      [gameId],
    );

  if (!totals.length) {
    // Aucun bénéficiaire (tous absents, ou équipe vide) : réserve de la caravane, ou le nid reste.
    if (!reserveActive) return null;
    await creditReserveTx(tx, { gameId, teamId, dg: 1, cause: 'reserve_entree' });
    await viderNid();
    const event = await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType: 'system',
      eventType: 'nid_rendu',
      payload: {
        teamId: Number(teamId),
        playerId: null,
        reserve: true,
        private: true,
        publicKeys: ['teamId'],
      },
    });
    return { event, playerId: null, reserve: true };
  }

  const minTotal = Math.min(...totals.map((m) => m.total));
  // Réserve coupée et tous les présents au plafond : personne ne peut recevoir, le nid attend.
  if (!reserveActive && minTotal >= caps.maxPower) return null;
  const poorest = pickRandom(
    totals.filter((m) => m.total === minTotal),
    draw,
  );
  const applied = await applyPlayerVitalityDelta(tx, {
    playerId: poorest.id,
    healthDelta: 0,
    powerDelta: 1,
    caps,
    cause: 'nid',
    gameId,
    reserveTeamId: reserveActive ? Number(teamId) : null,
  });
  await viderNid();
  const versReserve = Boolean(applied?.reserve);
  const event = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: 'system',
    eventType: 'nid_rendu',
    payload: {
      teamId: Number(teamId),
      playerId: poorest.id,
      ...(versReserve ? { reserve: true } : {}),
      private: true,
      publicKeys: ['teamId'],
    },
  });
  return { event, playerId: poorest.id, ...(versReserve ? { reserve: true } : {}) };
}

/**
 * Audit du 03/12/2026, M26 (décision du prof : option A). Au Seuil, un nid encore posé revient à
 * l'élève chapardé : +1 gemme, plafond respecté et surplus éteint (`reserveTeamId: null`), quel
 * que soit le réglage de réserve. Au plafond, rien n'est écrit (pas de ligne `nid` à 0 au grand
 * livre) et l'évènement porte `eteint: true`. Élève absent de `gl_players` ou `playerId` nul :
 * aucune écriture de bourse (la clôture ne doit pas échouer). Le nid est vidé dans tous les cas ;
 * un ancien nid en cœurs est rendu en gemme, comme `rendreNidTx`. Évènement `nid_rendu` privé,
 * sans équipe, dont seul le motif `seuil` est public. Appelée par `cloreTenirPartieTx`.
 * @returns {Promise<Array>} les évènements écrits (vide si le nid était vide)
 */
async function solderNidAuSeuilTx(tx, { gameId, settings }) {
  const state = await tx.queryOne(
    'SELECT nid_json FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1 FOR UPDATE',
    [gameId],
  );
  const nid = parseJsonColumn(state?.nid_json, null);
  if (!nid) return [];
  const playerId = Number(nid.playerId) || null;
  const player = playerId
    ? await tx.queryOne('SELECT id, power_points FROM gl_players WHERE id = ? LIMIT 1', [playerId])
    : null;
  let eteint = false;
  if (player) {
    const caps = resolveVitalityCaps(settings);
    if (clampVitality(player.power_points) < caps.maxPower) {
      await applyPlayerVitalityDelta(tx, {
        playerId,
        healthDelta: 0,
        powerDelta: 1,
        caps,
        cause: 'nid',
        gameId,
        reserveTeamId: null,
      });
    } else {
      eteint = true;
    }
  }
  await tx.execute(
    'UPDATE gl_game_tenir_state SET nid_json = NULL, updated_at = NOW() WHERE game_id = ?',
    [gameId],
  );
  const event = await insertGameEvent(tx, {
    gameId,
    teamId: null,
    actorType: 'system',
    eventType: 'nid_rendu',
    payload: {
      playerId,
      motif: 'seuil',
      ...(eteint ? { eteint: true } : {}),
      private: true,
      publicKeys: ['motif'],
    },
  });
  return [event];
}

module.exports = { chapardeurTx, rendreNidTx, solderNidAuSeuilTx, pickRandom };
