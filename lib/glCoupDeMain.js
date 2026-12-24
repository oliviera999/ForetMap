'use strict';

/**
 * « Tenir à deux » — le coup de main (`DEC-192`, règles § 4) : au tableau, après un « pas
 * encore » à une question de case, une équipe de l'autre peuple répond une fois ; juste, l'équipe
 * qui joue avance d'une case. Aucune gemme, aucun score, aucun badge, aucune sonde, pour personne.
 *
 * L'état vit dans `gl_game_tenir_effets` (`kind` `coup_de_main`, une ligne par question au plus) :
 * `team_id` = l'équipe qui joue, `source_team_id` = l'équipe qui aide (choisie par le prof), et
 * `payload_json` : `questionId` (la trace `question_case`), `markerId`, `questionCode`, `lettre`
 * (la réponse déjà essayée), `equipes`, `enonce` / `choix` (la question reposée), `issue`.
 *
 * Le retour attend : celui d'une erreur donne souvent la réponse. Tant que l'issue est vide, il
 * n'est ni dans la réponse, ni dans un évènement, ni dans la vue servie (`vueDuCoupDeMain`).
 *
 * Sorties : juste, « pas encore », « Non merci », et d'office changer d'équipe ou de phase
 * (`refuserEnAttenteTx`). Toutes les fonctions `…Tx` supposent le verrou du tour déjà pris.
 */

const { insertGameEvent } = require('./glGameEvents');
const { verrouillerTourTx } = require('./glVerrouTour');
const { resolveSurface, resolveTenirSettings, isTenirGame } = require('./glTenir');
const { loadAnyActiveQuestion, buildAnyPresentation } = require('./glQcmResolve');
const { buildCanonicalChoices } = require('./qcmChoices');
const { resoudreRetour } = require('./glRetourQcm');

const KIND_COUP_DE_MAIN = 'coup_de_main';

/** Ce que l'écran lit tant que le coup de main est proposé : le reste du retour attend. */
const RETOUR_EN_ATTENTE = 'Pas encore.';

/** Il faut au moins deux réponses à choisir une fois l'essai retiré : sinon ce n'est plus une question. */
const CHOIX_MINIMUM = 3;

const REFUS = Object.freeze({
  COUP_DE_MAIN_CLOS: 'Le coup de main est terminé.',
  COUP_DE_MAIN_EQUIPE: 'Cette équipe ne peut pas donner ce coup de main.',
  COUP_DE_MAIN_JETON: 'Reposez la question à l’équipe qui aide.',
});

function fail(code, status) {
  const err = new Error(code);
  err.status = status;
  return err;
}

function lirePayload(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw || '{}') || {};
  } catch (_) {
    return {};
  }
}

const estOuvert = (payload) => payload?.issue == null;

/**
 * Les équipes de l'autre peuple avec au moins un membre présent ce tour-ci (ni absent, ni en
 * retrait).
 * @returns {Promise<Array<{ id: number, name: string, type: string }>>}
 */
async function equipesQuiAident(db, { gameId, roundNumber, teamId }) {
  const rows = await db.queryAll(
    `SELECT DISTINCT t.id, t.name, t.type
       FROM gl_teams t
       INNER JOIN gl_teams joue ON joue.id = ? AND joue.game_id = t.game_id AND joue.type <> t.type
       INNER JOIN gl_team_members m ON m.game_id = t.game_id AND m.team_id = t.id
      WHERE t.game_id = ?
        AND NOT EXISTS (SELECT 1 FROM gl_game_round_absences a
                         WHERE a.game_id = t.game_id AND a.round_number = ? AND a.player_id = m.player_id)
        AND NOT EXISTS (SELECT 1 FROM gl_game_retraits r
                         WHERE r.game_id = t.game_id AND r.player_id = m.player_id AND r.sortie_at IS NULL)
      ORDER BY t.id ASC`,
    [teamId, gameId, roundNumber],
  );
  return rows.map((r) => ({ id: Number(r.id), name: String(r.name), type: String(r.type) }));
}

/** Le coup de main de l'équipe qui joue, encore ouvert ce tour-ci (ligne verrouillée), ou `null`. */
async function ouvertTx(tx, { gameId, roundNumber, teamId }) {
  const rows = await tx.queryAll(
    `SELECT id, team_id, source_team_id, payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
      ORDER BY id DESC FOR UPDATE`,
    [gameId, roundNumber, KIND_COUP_DE_MAIN, teamId],
  );
  for (const r of rows) {
    const payload = lirePayload(r.payload_json);
    if (!estOuvert(payload)) continue;
    return {
      id: Number(r.id),
      teamId: Number(r.team_id),
      aideId: r.source_team_id != null ? Number(r.source_team_id) : null,
      payload,
    };
  }
  return null;
}

/**
 * Après une réponse « pas encore » à une question de case : propose le coup de main, s'il y a
 * lieu. À appeler **avant** d'écrire l'évènement `pas_encore` (« la première réponse »).
 *
 * @param {object} tx
 * @param {object} p
 * @param {object} p.game ligne `gl_games` (surface, profil, surcharges)
 * @param {object} p.questionRow la question posée
 * @param {string|null} p.lettre la lettre de la réponse essayée
 * @returns {Promise<{ equipes: Array<object> }|null>} `null` : rien n'est proposé, le retour part
 */
async function proposerTx(tx, { game, settings, teamId, markerId, questionRow, lettre }) {
  const gameId = Number(game.id);
  const roundNumber = Number(game.current_round_number) || 0;
  const resolved = resolveTenirSettings(settings, game);
  if (!roundNumber || resolved.coup_de_main === false || resolved.questions_de_case === false) {
    return null;
  }
  if (resolveSurface(game, settings) !== 'tableau') return null;
  if (!lettre || buildCanonicalChoices(questionRow).length < CHOIX_MINIMUM) return null;
  const round = await tx.queryOne(
    'SELECT phase, equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1',
    [gameId, roundNumber],
  );
  if (round?.phase !== 'jeu' || Number(round.equipe_active_id) !== Number(teamId)) return null;
  await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE', [
    teamId,
    gameId,
  ]);
  // La question due, si aucune réponse ne l'a encore tentée et qu'aucun coup de main n'en est né.
  const due = await tx.queryOne(
    `SELECT q.id
       FROM gl_game_tenir_effets q
      WHERE q.game_id = ? AND q.round_number = ? AND q.kind = 'question_case' AND q.team_id = ?
        AND JSON_EXTRACT(COALESCE(q.payload_json, '{}'), '$.markerId') = ?
        AND JSON_EXTRACT(COALESCE(q.payload_json, '{}'), '$.issue') IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM gl_game_events e
           WHERE e.game_id = q.game_id AND e.team_id = q.team_id
             AND e.event_type = 'pas_encore' AND e.created_at >= q.created_at
             AND JSON_UNQUOTE(JSON_EXTRACT(COALESCE(e.payload_json, '{}'), '$.kind')) = 'case'
             AND CAST(JSON_EXTRACT(COALESCE(e.payload_json, '{}'), '$.markerId') AS UNSIGNED) = ?
        )
        AND NOT EXISTS (
          SELECT 1 FROM gl_game_tenir_effets c
           WHERE c.game_id = q.game_id AND c.round_number = q.round_number AND c.kind = ?
             AND CAST(JSON_EXTRACT(COALESCE(c.payload_json, '{}'), '$.questionId') AS UNSIGNED) = q.id
        )
      ORDER BY q.id DESC LIMIT 1 FOR UPDATE`,
    [gameId, roundNumber, teamId, Number(markerId), Number(markerId), KIND_COUP_DE_MAIN],
  );
  if (!due) return null;
  const equipes = await equipesQuiAident(tx, { gameId, roundNumber, teamId });
  if (!equipes.length) return null;
  await tx.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [
      gameId,
      roundNumber,
      KIND_COUP_DE_MAIN,
      teamId,
      JSON.stringify({
        questionId: Number(due.id),
        markerId: Number(markerId),
        questionCode: String(questionRow.question_code),
        lettre: String(lettre),
        equipes,
      }),
    ],
  );
  return { equipes };
}

/** Écrit l'issue : le coup de main ne se rouvre plus. */
async function solderTx(tx, id, issue) {
  await tx.execute(
    `UPDATE gl_game_tenir_effets
        SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.issue', ?)
      WHERE id = ?`,
    [issue, id],
  );
}

/** Le retour complet de la réponse essayée par l'équipe qui joue. */
async function retourRetenu(db, payload) {
  const row = await loadAnyActiveQuestion(db, payload.questionCode);
  return resoudreRetour(
    row,
    { correct: false, selectedLetter: payload.lettre },
    { tenir: true, contexte: 'case' },
  );
}

/**
 * « Non merci », dit ou d'office (changer d'équipe, de phase, reposer la question) : le retour
 * complet part enfin. Sans coup de main ouvert, rien n'est écrit.
 * @param {object} p `teamId` : l'équipe qui joue ; `null` : toutes celles du tour
 * @returns {Promise<Array<object>>} évènements à émettre après la transaction
 */
async function refuserEnAttenteTx(
  tx,
  { gameId, roundNumber, teamId = null, actorType = 'system', actorId = null },
) {
  if (!Number(roundNumber)) return [];
  let equipes = [teamId];
  if (teamId == null) {
    const rows = await tx.queryAll(
      'SELECT DISTINCT team_id FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? AND kind = ?',
      [gameId, roundNumber, KIND_COUP_DE_MAIN],
    );
    equipes = rows.map((r) => Number(r.team_id));
  }
  const events = [];
  for (const id of equipes) {
    const coup = await ouvertTx(tx, { gameId, roundNumber, teamId: id });
    if (!coup) continue;
    await solderTx(tx, coup.id, 'refuse');
    events.push(
      await insertGameEvent(tx, {
        gameId,
        teamId: coup.teamId,
        actorType,
        actorId,
        eventType: 'coup_de_main_refuse',
        payload: {
          roundNumber: Number(roundNumber),
          markerId: coup.payload.markerId,
          retour: await retourRetenu(tx, coup.payload),
        },
      }),
    );
  }
  return events;
}

/** Hors transaction (présentation d'une question) : « Non merci » d'office, s'il y a lieu. */
async function refuserSiProposer(db, { gameId, roundNumber, teamId, actorType, actorId }) {
  if (!Number(roundNumber)) return [];
  const row = await db.queryOne(
    `SELECT id FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.issue') IS NULL
      LIMIT 1`,
    [gameId, roundNumber, KIND_COUP_DE_MAIN, teamId],
  );
  if (!row) return [];
  return db.withTransaction(async (tx) => {
    await verrouillerTourTx(tx, gameId);
    return refuserEnAttenteTx(tx, { gameId, roundNumber, teamId, actorType, actorId });
  });
}

async function contexteTx(tx, { gameId, settings }) {
  await verrouillerTourTx(tx, gameId);
  const game = await tx.queryOne('SELECT * FROM gl_games WHERE id = ? LIMIT 1', [gameId]);
  if (!game) throw fail('GAME_NOT_FOUND', 404);
  if (String(game.status || '').toLowerCase() !== 'live') throw fail('GAME_NOT_LIVE', 409);
  if (!isTenirGame(settings, game)) throw fail('COUP_DE_MAIN_CLOS', 409);
  const roundNumber = Number(game.current_round_number) || 0;
  const round = roundNumber
    ? await tx.queryOne(
        'SELECT phase, equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1',
        [gameId, roundNumber],
      )
    : null;
  if (round?.phase !== 'jeu' || round.equipe_active_id == null)
    throw fail('COUP_DE_MAIN_CLOS', 409);
  const teamId = Number(round.equipe_active_id);
  await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE', [
    teamId,
    gameId,
  ]);
  const coup = await ouvertTx(tx, { gameId, roundNumber, teamId });
  if (!coup) throw fail('COUP_DE_MAIN_CLOS', 409);
  return { game, roundNumber, coup };
}

/** L'équipe demandée est-elle une de celles qui peuvent aider ? */
function equipeDuCoup(coup, aideId) {
  const equipe = (coup.payload.equipes || []).find((e) => Number(e.id) === Number(aideId));
  if (!equipe) throw fail('COUP_DE_MAIN_EQUIPE', 409);
  return equipe;
}

/**
 * Le prof choisit l'équipe qui aide : la même question lui est posée, sans la réponse déjà
 * essayée, avec un jeton signé pour elle et pour ce coup de main. Reposer à la même équipe
 * (écran rechargé) ou à une autre avant toute réponse : permis, le dernier choix vaut.
 */
async function poserTx(tx, { gameId, settings, aideId, actorType, actorId }) {
  const { roundNumber, coup } = await contexteTx(tx, { gameId, settings });
  const equipe = equipeDuCoup(coup, aideId);
  const row = await loadAnyActiveQuestion(tx, coup.payload.questionCode);
  if (!row) throw fail('COUP_DE_MAIN_CLOS', 409);
  const presentation = buildAnyPresentation(row, [], {
    game: {
      gameId,
      teamId: equipe.id,
      markerId: coup.payload.markerId,
      coupDeMain: coup.id,
    },
    sansLettre: coup.payload.lettre,
  });
  const enonce = String(presentation.question || '');
  const choix = (presentation.choices || []).map((c) => String(c?.text ?? ''));
  // La ligne est verrouillée (`ouvertTx`) : la charge se réécrit entière.
  await tx.execute(
    'UPDATE gl_game_tenir_effets SET source_team_id = ?, payload_json = ? WHERE id = ?',
    [equipe.id, JSON.stringify({ ...coup.payload, enonce, choix }), coup.id],
  );
  const event = await insertGameEvent(tx, {
    gameId,
    teamId: equipe.id,
    actorType,
    actorId,
    eventType: 'coup_de_main_pose',
    payload: { roundNumber, markerId: coup.payload.markerId, equipeId: coup.teamId },
  });
  return { equipe, presentation, events: [event] };
}

/**
 * L'équipe qui aide répond, une fois. Juste : la question est soldée et l'équipe qui joue avance
 * d'une case (la case se joue, sans question ni sonde). « Pas encore » : rien ne bouge.
 */
async function repondreTx(
  tx,
  { gameId, settings, aideId, verification, questionRow, consommer, actorType, actorId },
) {
  const { game, roundNumber, coup } = await contexteTx(tx, { gameId, settings });
  const equipe = equipeDuCoup(coup, aideId);
  const jeton = verification.game || {};
  if (
    Number(jeton.gameId) !== Number(gameId) ||
    Number(jeton.coupDeMain) !== coup.id ||
    Number(jeton.teamId) !== equipe.id ||
    coup.aideId !== equipe.id
  ) {
    throw fail('COUP_DE_MAIN_JETON', 409);
  }
  await consommer(tx);
  const correct = verification.correct === true;
  await solderTx(tx, coup.id, correct ? 'juste' : 'pas_encore');
  // Juste : le retour de la bonne réponse. « Pas encore » : celui qui attendait, dû à l'équipe qui
  // joue.
  const retour = correct
    ? resoudreRetour(questionRow, verification, { tenir: true, contexte: 'case' })
    : await retourRetenu(tx, coup.payload);
  const payload = {
    roundNumber,
    markerId: coup.payload.markerId,
    aideId: equipe.id,
    aideNom: equipe.name,
    correct,
    retour: retour || null,
  };
  if (correct) {
    const { prendreQuestionDeCaseTx, bonneReponseDeCaseTx } = require('./glTour');
    const rapporte = await prendreQuestionDeCaseTx(tx, {
      gameId,
      roundNumber,
      teamId: coup.teamId,
      markerId: coup.payload.markerId,
      actorKind: 'mj',
    });
    if (rapporte) {
      const bonus = await bonneReponseDeCaseTx(tx, {
        gameId: Number(game.id),
        teamId: coup.teamId,
        roundNumber,
        actorType,
        actorId,
        settings,
        cases: 1,
        sonde: false,
        evenement: { eventType: 'coup_de_main', payload },
      });
      if (bonus.applied)
        return { correct, retour, bonus, teamId: coup.teamId, events: bonus.events };
    }
  }
  const event = await insertGameEvent(tx, {
    gameId,
    teamId: coup.teamId,
    actorType,
    actorId,
    eventType: 'coup_de_main',
    payload: { ...payload, cases: 0 },
  });
  return { correct, retour, bonus: null, teamId: coup.teamId, events: [event] };
}

/** « Non merci » du prof : refus 409 quand il n'y a plus rien à refuser (double appui). */
async function refuserTx(tx, { gameId, settings, actorType, actorId }) {
  const { roundNumber, coup } = await contexteTx(tx, { gameId, settings });
  const events = await refuserEnAttenteTx(tx, {
    gameId,
    roundNumber,
    teamId: coup.teamId,
    actorType,
    actorId,
  });
  return { retour: events[0]?.payload?.retour || null, events };
}

/**
 * Ce que le tour sert du coup de main ouvert (`round.coupDeMain`) : les équipes qui peuvent
 * aider, et la question reposée. Jamais la réponse déjà essayée, ni son retour.
 */
function vueDuCoupDeMain(effets, { phase, equipeActiveId } = {}) {
  if (phase !== 'jeu' || equipeActiveId == null) return null;
  const e = (effets || []).findLast(
    (x) =>
      x.kind === KIND_COUP_DE_MAIN &&
      Number(x.teamId) === Number(equipeActiveId) &&
      estOuvert(x.payload),
  );
  if (!e) return null;
  const p = e.payload || {};
  return {
    teamId: Number(e.teamId),
    markerId: Number(p.markerId) || null,
    equipes: (p.equipes || []).map((t) => ({ id: Number(t.id), name: t.name, type: t.type })),
    aideId: e.sourceTeamId != null ? Number(e.sourceTeamId) : null,
    question:
      e.sourceTeamId != null && p.enonce
        ? { texte: String(p.enonce), choix: (p.choix || []).map(String) }
        : null,
  };
}

module.exports = {
  KIND_COUP_DE_MAIN,
  RETOUR_EN_ATTENTE,
  REFUS,
  equipesQuiAident,
  proposerTx,
  poserTx,
  repondreTx,
  refuserTx,
  refuserEnAttenteTx,
  refuserSiProposer,
  vueDuCoupDeMain,
};
