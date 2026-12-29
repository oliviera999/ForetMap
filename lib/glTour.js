'use strict';

/**
 * « Tenir à deux » v2 — moteur du tour (spec § 3-4, § 11).
 *
 * Un tour est un objet serveur à phases `ouverture → jeu → souffle → clos`, ouvert et fermé par
 * le prof. L'ordre des équipes est figé à l'ouverture : inverse du plateau (la plus en retard
 * d'abord, égalité → identifiant croissant). Ordre des verrous d'un geste : la partie (en
 * lecture partagée), la ligne du tour, puis l'équipe et le reste (`lib/glVerrouTour.js`).
 */

const glRandom = require('./glRandom');
const { verrouillerTourTx } = require('./glVerrouTour');
const { insertGameEvent } = require('./glGameEvents');
const { applyTeamMoveTx, claimTeamRoundAction } = require('./gl/gamesRuntime');
const {
  sortMarkersByPath,
  teamPathIndex,
  resolveBoardPathStartIndex,
  targetMarkerAfterDice,
  targetMarkerAfterPathSteps,
} = require('./shared/glBoardPathCore');
const { MARKER_SELECT, formatMarkerRow, isQuestionMarker } = require('./glMarkerRow');
const {
  applyMarkerVitalityEffects,
  buildMarkerEffectEventPayload,
} = require('./glMarkerVitalityEffects');
const { applyMarkerEffectAutoMoveTx } = require('./glMarkerEffectAutoMove');
const { formatMarkerEffectSummary } = require('./glMarkerEffects');
const { resolveMarkerEventConfig } = require('./glMarkerEventConfig');
const { rollServerDice, DICE_SIDES } = require('./glDiceRoll');
const { loadBiomesForChapterIds } = require('./glChapterBiomes');
const { httpError } = require('./shared/httpError');
const {
  resolveTenirSettings,
  resolveSurface,
  resolveDesMode,
  resolveVoileBonus,
  loadOrCreateTenirState,
  parseJsonColumn,
  resolveTenirPermissions,
  surplusReserveActif,
} = require('./glTenir');
const { moduleOuvert } = require('./shared/glTenirEscalierCore');

const PHASES = ['ouverture', 'jeu', 'souffle', 'clos'];

const fail = (message, status) => httpError(status, message);

// ---------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------

/** Un tour encore ouvert après ce nombre d'heures est signalé au prof (`round.resteOuvert`). */
const HEURES_TOUR_RESTE_OUVERT = 12;

/**
 * Ligne d'un tour, avec deux colonnes calculées **par la base** (`NOW()` contre `started_at`,
 * jamais une date JS contre une colonne écrite par `NOW()`) : `reste_ouvert` (1 si le tour n'est
 * pas clos et a commencé il y a plus de 12 h) et `ouvert_le` (jour d'ouverture, `AAAA-MM-JJ`).
 */
async function loadRoundRow(db, gameId, roundNumber) {
  return db.queryOne(
    `SELECT r.*,
            (COALESCE(r.phase, 'ouverture') <> 'clos'
              AND r.started_at < NOW() - INTERVAL ? HOUR) AS reste_ouvert,
            DATE_FORMAT(r.started_at, '%Y-%m-%d') AS ouvert_le
       FROM gl_game_rounds r WHERE r.game_id = ? AND r.round_number = ? LIMIT 1`,
    [HEURES_TOUR_RESTE_OUVERT, gameId, roundNumber],
  );
}

async function loadAbsences(db, gameId, roundNumber) {
  const rows = await db.queryAll(
    'SELECT player_id FROM gl_game_round_absences WHERE game_id = ? AND round_number = ?',
    [gameId, roundNumber],
  );
  return rows.map((r) => Number(r.player_id));
}

async function listEffets(db, gameId, roundNumber, kind = null) {
  const rows = kind
    ? await db.queryAll(
        'SELECT * FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? AND kind = ? ORDER BY id ASC',
        [gameId, roundNumber, kind],
      )
    : await db.queryAll(
        'SELECT * FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? ORDER BY id ASC',
        [gameId, roundNumber],
      );
  return rows.map((r) => ({
    id: Number(r.id),
    kind: String(r.kind),
    teamId: r.team_id != null ? Number(r.team_id) : null,
    sourceTeamId: r.source_team_id != null ? Number(r.source_team_id) : null,
    payload: parseJsonColumn(r.payload_json, {}),
  }));
}

/** Fenêtre de fouille (surface hybride) : dernier effet `fenetre_fouille` pour l'équipe ou pour tous. */
function isFouilleFenetreOuverte(effets, teamId) {
  let open = false;
  for (const e of effets) {
    if (e.kind !== 'fenetre_fouille') continue;
    if (e.teamId == null || Number(e.teamId) === Number(teamId)) open = e.payload?.ouverte === true;
  }
  return open;
}

async function listDesEnAttente(db, gameId, roundNumber) {
  const rows = await db.queryAll(
    `SELECT id, team_id, beneficiaire_team_id, mode, faces_json, total, motif, statut, saisie_par_type, created_at
       FROM gl_game_des_saisies WHERE game_id = ? AND round_number = ? AND statut = 'en_attente' ORDER BY id ASC`,
    [gameId, roundNumber],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    teamId: Number(r.team_id),
    mode: String(r.mode),
    faces: parseJsonColumn(r.faces_json, []),
    total: Number(r.total) || 0,
    createdAt: r.created_at,
  }));
}

/** Effets du tour qu'aucun écran ne reçoit (voir `loadRoundView`). */
const EFFETS_INTERNES = new Set(['coup_de_main', 'olu_bourse_pleine']);

/** Vue du tour courant servie dans `tenir.round` (jamais la correction d'Olu avant correction). */
async function loadRoundView(db, gameId, roundNumber) {
  const row = await loadRoundRow(db, gameId, roundNumber);
  if (!row)
    return { number: roundNumber, phase: null, ordre: [], equipeActiveId: null, ventTeamId: null };
  const effets = await listEffets(db, gameId, roundNumber);
  const oluErreur = parseJsonColumn(row.olu_erreur_json, null);
  let questionsEnAttente = effets
    .filter((e) => e.kind === KIND_QUESTION_CASE && e.payload?.issue == null)
    .map((e) => ({ teamId: e.teamId, markerId: Number(e.payload?.markerId) || null }));
  // Audit du 02/12, M23 : réglage `tenir_questions_de_case` coupé → aucune question n'est due,
  // pas même une trace écrite avant la coupure (personne ne pourrait la présenter : 409).
  if (questionsEnAttente.length) {
    const game = await loadGameRow(db, gameId);
    const { getGameplaySettings } = require('./glSettings');
    const settings = await getGameplaySettings();
    if (!questionsDeCaseActives(resolveTenirSettings(settings, game))) questionsEnAttente = [];
  }
  return {
    number: Number(row.round_number),
    phase: row.phase || 'ouverture',
    // Tour resté ouvert depuis plus de 12 h (la veille, souvent) : la console propose de le
    // clore. Rien d'automatique. `ouvertLe` : jour d'ouverture, tel que la base le lit.
    resteOuvert: Number(row.reste_ouvert) === 1,
    ouvertLe: row.ouvert_le ? String(row.ouvert_le) : null,
    ordre: parseJsonColumn(row.ordre_json, []),
    equipeActiveId: row.equipe_active_id != null ? Number(row.equipe_active_id) : null,
    ventTeamId: row.vent_team_id != null ? Number(row.vent_team_id) : null,
    souffle: parseJsonColumn(row.souffle_json, null),
    passeur: parseJsonColumn(row.passeur_json, null),
    oluErreur: oluErreur
      ? {
          id: oluErreur.id,
          texte: oluErreur.texte,
          ...(row.olu_corrige_team_id != null || row.phase === 'clos'
            ? { correction: oluErreur.correction }
            : {}),
        }
      : null,
    oluCorrigeTeamId: row.olu_corrige_team_id != null ? Number(row.olu_corrige_team_id) : null,
    operateurs: parseJsonColumn(row.operateurs_json, {}),
    // Dernier jet (ou avance libre) du tour : `{ teamId, beneficiaryTeamId, eventId, mode }`,
    // fenêtre « après le jet » de Progression et Relance (C1, C2).
    dernierJet: dernierJetDuTour(lireDerniersJets(row.dernier_jet_json)),
    // Lot 2 : un jet par équipe ; `gesteSuivant` ferme la fenêtre « après le jet » de l'équipe
    // dès qu'elle fait autre chose (hybride et tablette).
    derniersJets: lireDerniersJets(row.dernier_jet_json),
    absences: await loadAbsences(db, gameId, roundNumber),
    // Deux traces internes n'y figurent pas : le coup de main garde la réponse déjà essayée, et
    // « bourses pleines » dirait les gemmes d'une équipe à toutes les autres (bourses privées).
    effets: effets
      .filter((e) => !EFFETS_INTERNES.has(e.kind))
      .map((e) => ({
        kind: e.kind,
        teamId: e.teamId,
        sourceTeamId: e.sourceTeamId,
        payload: e.payload,
      })),
    fenetresFouille: Object.fromEntries(
      [
        ...new Set(
          effets.filter((e) => e.kind === 'fenetre_fouille').map((e) => String(e.teamId ?? 'tous')),
        ),
      ].map((k) => [k, isFouilleFenetreOuverte(effets, k === 'tous' ? null : Number(k))]),
    ),
    desEnAttente: await listDesEnAttente(db, gameId, roundNumber),
    // Lot 2 : questions de case dues à une arrivée de ce tour et pas encore résolues — une
    // équipe déplacée entre-temps garde la sienne (« Répondre » sur l'écran d'équipe). Vide si
    // le réglage des questions de case est coupé (M23).
    questionsEnAttente,
    // Coup de main (`DEC-192`) : proposé à la suite d'un « pas encore », encore sans issue.
    coupDeMain: questionsEnAttente.length
      ? require('./glCoupDeMain').vueDuCoupDeMain(effets, {
          phase: row.phase,
          equipeActiveId: row.equipe_active_id,
        })
      : null,
    // Relance : jets dont la case d'arrivée s'affiche sans s'être appliquée
    // (`lib/glArriveeSuspendue.js`) — l'écran d'équipe propose « Garder ce jet » ou Relance.
    arriveesEnSuspens: effets
      .filter((e) => e.kind === 'arrivee_suspendue' && e.payload?.issue == null)
      .map((e) => {
        const p = e.payload || {};
        return {
          teamId: e.teamId,
          markerId: p.markerId != null ? Number(p.markerId) : null,
          fromMarkerId: p.fromMarkerId != null ? Number(p.fromMarkerId) : null,
          index: p.index != null ? Number(p.index) : null,
          total: Number(p.total) || 0,
          faces: Array.isArray(p.faces) ? p.faces : [],
          ...(p.preview || {}),
        };
      }),
    startedAt: row.started_at || null,
    endedAt: row.ended_at || null,
    phaseChangedAt: row.phase_changed_at || null,
    // État brut du sablier de phase (`lib/glSablier.js › buildSablierView` en fait la vue).
    sablierEtat: parseJsonColumn(row.sablier_json, null),
  };
}

// ---------------------------------------------------------------------
// Helpers de plateau
// ---------------------------------------------------------------------

async function loadPathMarkers(db, chapterId) {
  const rows = await db.queryAll(
    `SELECT ${MARKER_SELECT} FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC`,
    [chapterId],
  );
  return sortMarkersByPath(rows.map(formatMarkerRow));
}

async function loadTeams(db, gameId) {
  return db.queryAll(
    `SELECT id, game_id, name, type, mascot_id, position_marker_id, last_dice_round_number,
            last_move_round_number, un_de_prochain_tour, un_de_round
       FROM gl_teams WHERE game_id = ? ORDER BY id ASC`,
    [gameId],
  );
}

function campIndex(markers) {
  return markers.length ? markers.length - 1 : 0;
}

function isAtCamp(team, markers) {
  const idx = teamPathIndex(team, markers);
  return idx != null && idx >= campIndex(markers);
}

/** Ordre inverse du plateau : index croissant (retard d'abord ; sans position = 0), égalité → id. */
function ordreInverseDuPlateau(teams, markers) {
  return [...teams]
    .map((t) => ({ id: Number(t.id), idx: teamPathIndex(t, markers) ?? 0 }))
    .sort((a, b) => a.idx - b.idx || a.id - b.id)
    .map((t) => t.id);
}

/** L'équipe la plus en retard (hors camp), ou `null`. */
function equipeLaPlusEnRetard(teams, markers, excludeTeamId = null) {
  const candidates = teams
    .filter((t) => Number(t.id) !== Number(excludeTeamId) && !isAtCamp(t, markers))
    .map((t) => ({ team: t, idx: teamPathIndex(t, markers) ?? 0 }))
    .sort((a, b) => a.idx - b.idx || Number(a.team.id) - Number(b.team.id));
  return candidates.length ? candidates[0].team : null;
}

async function loadGameRow(db, gameId) {
  return db.queryOne(
    `SELECT g.id, g.class_id, g.chapter_id, g.status, g.current_round_number, g.tenir_profil,
            g.tenir_overrides_json, g.tenir_surface, g.board_movement_mode, g.board_path_start_index,
            ch.plateau_number
       FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id WHERE g.id = ? LIMIT 1`,
    [gameId],
  );
}

// ---------------------------------------------------------------------
// Ouverture / phases
// ---------------------------------------------------------------------

/**
 * Erreurs du jour déjà dites dans la partie, dans l'ordre des tours (`olu_erreur_json`).
 * Sans partie (appel isolé), aucun historique.
 */
async function erreursDejaDites(db, gameId) {
  if (!gameId) return [];
  const rows = await db.queryAll(
    `SELECT round_number, olu_erreur_json FROM gl_game_rounds
      WHERE game_id = ? AND olu_erreur_json IS NOT NULL ORDER BY round_number ASC`,
    [gameId],
  );
  return rows
    .map((r) => parseJsonColumn(r.olu_erreur_json, null))
    .filter((e) => e && e.id != null)
    .map((e) => String(e.id));
}

/**
 * Erreur volontaire d'Olu : tirée parmi les lignes du plateau de la partie (`plateaux_json`),
 * repli sur les lignes « tous », puis sur toutes — les élèves doivent pouvoir la corriger avec ce
 * qu'ils ont vu (au chapitre 1, Olu se trompait sur la toundra, le renne et le hérisson).
 *
 * Tirage **sans remise dans la partie** (décision 18 du 23/11) : une erreur déjà dite ne revient
 * pas tant que le pool n'est pas épuisé ; le pool épuisé, un nouveau cycle repart du pool
 * complet, sans redire celle du tour précédent. Le nombre de tirages aléatoires consommés ne
 * change pas (un seul dès que le pool a deux lignes) : les séquences du banc restent comparables.
 */
async function tirerErreurDuJour(db, plateau = null, gameId = null) {
  const rows = await db.queryAll(
    "SELECT id, texte, correction, plateaux_json FROM gl_tenir_olu_lignes WHERE moment = 'erreur' AND actif = 1",
  );
  if (!rows.length) return null;
  const plateauNum = Number(plateau) || null;
  const plateauxOf = (row) => parseJsonColumn(row.plateaux_json, null);
  const duPlateau = plateauNum
    ? rows.filter((r) => {
        const list = plateauxOf(r);
        return Array.isArray(list) && list.map(Number).includes(plateauNum);
      })
    : [];
  const tous = rows.filter((r) => !Array.isArray(plateauxOf(r)));
  const pool = duPlateau.length ? duPlateau : tous.length ? tous : rows;
  const idsDuPool = new Set(pool.map((r) => String(r.id)));
  // Cycle en cours : les erreurs du pool dites depuis le dernier épuisement.
  const vues = new Set();
  let derniere = null;
  for (const id of await erreursDejaDites(db, gameId)) {
    if (!idsDuPool.has(id)) continue;
    vues.add(id);
    derniere = id;
    if (vues.size >= idsDuPool.size) vues.clear();
  }
  let restantes = pool.filter((r) => !vues.has(String(r.id)));
  if (restantes.length === pool.length && pool.length > 1 && derniere != null) {
    restantes = pool.filter((r) => String(r.id) !== derniere);
  }
  const pick =
    pool.length > 1
      ? restantes[Math.floor(glRandom.random({ gameId }) * restantes.length)]
      : pool[0];
  return {
    id: String(pick.id),
    texte: String(pick.texte),
    correction: pick.correction ? String(pick.correction) : null,
  };
}

/**
 * Ouvre un nouveau tour : ordre inverse du plateau, vent de la caravane (dès le tour 2, si une
 * seule équipe est dernière), cartes → cases du bilan précédent, erreur du jour d'Olu.
 */
async function ouvrirTourTx(tx, { gameId, actorId, settings }) {
  // Verrou de la ligne de partie pour sérialiser deux ouvertures concurrentes (double clic).
  // Il est pris AVANT toute lecture : en REPEATABLE READ, l'instantané de la transaction naît à
  // la première lecture simple ; posé après, le verrou attendait bien la première ouverture,
  // mais la seconde repartait de l'ancien numéro de tour et réinitialisait le tour suivant
  // (journal en double, erreur d'Olu retirée). Doit rester la première requête de la transaction.
  await tx.queryOne('SELECT id FROM gl_games WHERE id = ? LIMIT 1 FOR UPDATE', [gameId]);
  const game = await loadGameRow(tx, gameId);
  if (!game) throw fail('GAME_NOT_FOUND', 404);
  if (String(game.status) !== 'live') throw fail('GAME_NOT_LIVE', 409);
  const resolved = resolveTenirSettings(settings, game);
  const previous = Number(game.current_round_number) || 0;
  // S4 (audit du 01/12) : la clôture du tour précédent borne les sorts « à honorer » rendus à
  // l'ouverture — un sort lancé en veillée (après cette clôture) vaut toute la séance qui s'ouvre.
  // Au tour 1, aucune clôture ne précède : rien n'est rendu (`null`). Un tour clos sans date
  // de clôture (données anciennes) : aucune borne, comme avant (`undefined`).
  let castAvant = null;
  if (previous > 0) {
    const prevRow = await loadRoundRow(tx, gameId, previous);
    if (prevRow && prevRow.phase !== 'clos') throw fail('TOUR_PRECEDENT_OUVERT', 409);
    castAvant = prevRow?.ended_at || undefined;
  }
  const next = previous + 1;
  const markers = await loadPathMarkers(tx, game.chapter_id);
  let teams = await loadTeams(tx, gameId);
  if (!teams.length) throw fail('NO_TEAMS', 400);
  // Filet : une arrivée restée en suspens (Relance non lancée) s'applique avant le nouveau tour.
  const confirmees = await require('./glArriveeSuspendue').confirmerArriveesTx(tx, {
    gameId,
    settings,
  });
  const events = [...confirmees.events];
  if (confirmees.events.length) teams = await loadTeams(tx, gameId);
  // Garde-fou 11 (lot 2) : rien n'attend d'une séance à l'autre. Les demandes du tour précédent
  // se ferment, et un sort du prof resté sans effet est rendu à son équipe.
  events.push(
    ...(await solderAttentesDeSeanceTx(tx, {
      gameId,
      motif: 'seance_suivante',
      seance: next,
      castAvant,
    })),
  );
  // « Un seul dé » (M3) ne dure qu'un tour : posé au tour N, il vaut pour le tour N + 1. Une
  // équipe qui n'a pas lancé au tour N + 1 (absence, sablier, avance libre du prof) ne le traîne
  // pas au tour d'après — Olu dit « Ça ne dure qu'un tour ».
  await tx.execute(
    `UPDATE gl_teams SET un_de_prochain_tour = 0, un_de_round = NULL
      WHERE game_id = ? AND un_de_prochain_tour = 1 AND un_de_round IS NOT NULL AND un_de_round < ?`,
    [gameId, next - 1],
  );

  // L'ordre est figé AVANT le vent : la dernière joue en premier de toute façon (spec § 4).
  const ordre = ordreInverseDuPlateau(teams, markers);

  // Vent de la caravane : dès le tour 2, si une seule équipe est dernière.
  let ventTeamId = null;
  let ventAuCamp = false;
  if (resolved.vent && next >= 2 && markers.length) {
    const ranked = teams
      .filter((t) => !isAtCamp(t, markers))
      .map((t) => ({ team: t, idx: teamPathIndex(t, markers) ?? 0 }))
      .sort((a, b) => a.idx - b.idx);
    if (ranked.length >= 2 && ranked[0].idx < ranked[1].idx) {
      const last = ranked[0].team;
      const cases = Number(resolved.vent_cases) || 3;
      const target = targetMarkerAfterPathSteps(
        markers,
        last,
        cases,
        resolveBoardPathStartIndex(game),
      );
      if (target?.marker) {
        await applyTeamMoveTx(tx, { gameId, teamId: last.id, markerId: target.marker.id });
        ventTeamId = Number(last.id);
        events.push(
          await insertGameEvent(tx, {
            gameId,
            teamId: last.id,
            actorType: 'system',
            eventType: 'vent_caravane',
            payload: { roundNumber: next, cases, markerId: target.marker.id },
          }),
        );
        // M6 (audit du 01/12) : le vent qui pose l'équipe au camp compte comme une arrivée
        // (« un seul dé » effacé, Avant-garde). Hors du camp, la case ne joue pas.
        if (Number(target.marker.id) === Number(markers[campIndex(markers)]?.id)) {
          const camp = await arriveeAuCampTx(tx, {
            gameId,
            teamId: Number(last.id),
            marker: target.marker,
            // J27 (audit du 02/12) : le tour n'est pas encore écrit dans `gl_games`.
            roundNumber: next,
          });
          events.push(...camp.events);
          ventAuCamp = true;
        }
        teams = await loadTeams(tx, gameId);
      }
    }
  }

  const surface = resolveSurface(game, settings);
  const equipeActiveId = surface === 'tableau' ? ordre[0] || null : null;
  const oluErreur = resolved.olu_erreur_du_jour
    ? await tirerErreurDuJour(tx, Number(game.plateau_number) || null, gameId)
    : null;

  await tx.execute(
    'UPDATE gl_games SET current_round_number = ?, current_round_started_at = NOW(), current_team_id = ?, updated_at = NOW() WHERE id = ?',
    [next, equipeActiveId, gameId],
  );
  await tx.execute(
    `INSERT INTO gl_game_rounds (game_id, round_number, started_by, started_at, phase, ordre_json, equipe_active_id, vent_team_id, olu_erreur_json, phase_changed_at)
     VALUES (?, ?, ?, NOW(), 'ouverture', ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE started_by = VALUES(started_by), started_at = NOW(), ended_at = NULL, phase = 'ouverture',
       ordre_json = VALUES(ordre_json), equipe_active_id = VALUES(equipe_active_id), vent_team_id = VALUES(vent_team_id),
       olu_erreur_json = VALUES(olu_erreur_json), phase_changed_at = NOW()`,
    [
      gameId,
      next,
      String(actorId),
      JSON.stringify(ordre),
      equipeActiveId,
      // `vent_team_id` dit « posée par le vent, la case ne joue pas » (ligne de la tablette et de
      // la projection) : faux au camp, où l'arrivée joue (M6). Le vent reste au journal.
      ventAuCamp ? null : ventTeamId,
      oluErreur ? JSON.stringify(oluErreur) : null,
    ],
  );
  // Chronométrage des phases (migration 346) : le tour démarre en `ouverture`.
  await require('./glRoundPhases').demarrerTourTx(tx, { gameId, roundNumber: next });
  // Présences (M14) : tout le monde est là par défaut — rien à confirmer, aucune demande.
  await loadOrCreateTenirState(tx, gameId);
  // Les rôles du jour (lot roles-1, DEC-159) : distribués à l'ouverture, entre les présents
  // (tout le monde, par défaut) ; refaits si les absences changent pendant l'ouverture. Conseillés :
  // aucun geste ne les lit.
  await require('./glRolesDuJour').calculerRolesDuJourTx(tx, { gameId, roundNumber: next });
  // Le prologue (chantier « pages », DEC-167) : sa première page arrive avec le premier tour.
  await require('./glPrologue').prologueALOuvertureTx(tx, { game, roundNumber: next });
  // Le récit en planches (lot recit-1, DEC-170) : « Ouverture » au premier tour, « En route » au
  // tour 3 (au premier monde, avec le voile). La projection les joue ; rien n'attend.
  await require('./glRecit').recitALOuvertureTx(tx, { game, resolved, roundNumber: next });
  // Escalier du chapitre 1 (M8) : à l'ouverture de la séance 3, la page témoin — une zone
  // endormie pâlit d'office, pour que les Gnomes vivent la réparation sans danger.
  const temoin = await require('./glEscalier').poserPageTemoinTx(tx, {
    gameId,
    roundNumber: next,
    resolved,
  });
  if (temoin) events.push(temoin.event);
  const opened = await insertGameEvent(tx, {
    gameId,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: 'tour_ouvert',
    payload: {
      roundNumber: next,
      ordre,
      equipeActiveId,
      ventTeamId,
      ...(ventAuCamp ? { ventAuCamp: true } : {}),
      surface,
    },
  });
  // Compat : `round_start` reste lu par le replay et les écrans classiques.
  await insertGameEvent(tx, {
    gameId,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: 'round_start',
    payload: { roundNumber: next },
  });
  if (oluErreur) {
    events.push(
      await insertGameEvent(tx, {
        gameId,
        actorType: 'system',
        eventType: 'olu_erreur',
        payload: { roundNumber: next, id: oluErreur.id, texte: oluErreur.texte },
      }),
    );
  }
  return {
    roundNumber: next,
    ordre,
    equipeActiveId,
    ventTeamId,
    surface,
    events: [opened, ...events],
  };
}

/**
 * Sortie automatique des attentes d'une séance (ouverture du tour suivant, Seuil) : les demandes
 * liées au jeu se ferment, les sorts du prof non appliqués sont rendus. Les propositions à
 * relire (plumes, chimères) et les défis à juger gardent leur ligne jusqu'au Seuil (`tout`).
 *
 * S4 (audit du 01/12, décision B) — `castAvant`, à l'ouverture d'un tour :
 * - une date (clôture du tour précédent) : seuls les sorts lancés jusqu'à cette clôture sont
 *   rendus ; un sort lancé en veillée garde sa ligne et sa demande pour la séance qui s'ouvre ;
 * - `null` : aucun sort n'est rendu (tour 1 : aucune clôture ne précède) ;
 * - absent (Seuil, données anciennes) : tous les sorts en attente sont rendus.
 * @returns {Promise<Array>} évènements `spell_rembourse` à émettre
 */
async function solderAttentesDeSeanceTx(
  tx,
  { gameId, motif, tout = false, seance = null, castAvant = undefined },
) {
  const demandes = require('./glDemandes');
  const borne = castAvant !== undefined;
  let events = [];
  try {
    events =
      borne && castAvant === null
        ? []
        : await require('./glSpellCast').rendreSortsEnAttenteTx(tx, {
            gameId,
            motif,
            ...(borne ? { castAvant } : {}),
          });
    // Filet : une Relance payée dont le dé n'a jamais été rejoué (camp levé en pleine phase
    // « jeu ») est rendue elle aussi. Au souffle, c'est déjà fait (`changerPhaseTx`).
    events.push(...(await rendreRelancesNonRejoueesTx(tx, { gameId })));
    // M23 : un Mentorat que le prof n'a pas écouté repasse en « pas encore » (à retenter sans
    // repayer) — ceux des séances passées à l'ouverture d'un tour, tous au camp.
    await require('./glLettreMentorat').reporterMentoratsTx(tx, {
      gameId,
      avantSeance: tout ? null : seance,
    });
    // Avec une borne, les demandes des sorts rendus sont déjà fermées par
    // `rendreSortsEnAttenteTx` : celles des sorts gardés (veillée) restent dans la file du prof.
    // Seules les demandes de sort orphelines (brouillon déjà rendu, honoré ou disparu) se ferment.
    await demandes.annulerDemandesTx(tx, {
      gameId,
      kinds: tout
        ? null
        : borne
          ? [...demandes.KINDS_DE_LA_PHASE_JEU]
          : [...demandes.KINDS_DE_LA_PHASE_JEU, 'sort_a_appliquer', 'nommer'],
    });
    if (borne && !tout) await annulerDemandesDeSortOrphelinesTx(tx, gameId);
    // Une Lettre en relecture dont la partie est close rejoint la file de la séance qui s'ouvre.
    if (!tout) await require('./glLettreMentorat').rattacherLettresTx(tx, { gameId });
  } catch (err) {
    if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
  }
  return events;
}

/**
 * Ferme les demandes « sort à honorer » / « Nommer » en attente dont le brouillon n'attend plus
 * (rendu, honoré, introuvable). Un sort gardé pour la séance (lancé en veillée) garde la sienne.
 */
async function annulerDemandesDeSortOrphelinesTx(tx, gameId) {
  const enAttente = await tx.queryAll(
    `SELECT id, ref_id FROM gl_game_demandes
      WHERE game_id = ? AND statut = 'en_attente' AND kind IN ('sort_a_appliquer', 'nommer')`,
    [gameId],
  );
  if (!enAttente.length) return;
  const gardes = new Set(
    (
      await tx.queryAll(
        `SELECT id FROM gl_spell_cast_drafts
          WHERE game_id = ? AND status = 'cast' AND effect_applied_at IS NULL`,
        [gameId],
      )
    ).map((r) => String(r.id)),
  );
  const orphelines = enAttente.filter((d) => !gardes.has(String(d.ref_id))).map((d) => d.id);
  if (!orphelines.length) return;
  await tx.execute(
    `UPDATE gl_game_demandes SET statut = 'annulee', resolved_at = NOW()
      WHERE id IN (${orphelines.map(() => '?').join(', ')}) AND statut = 'en_attente'`,
    orphelines,
  );
}

/**
 * Page de route du Passeur : `ordre` = tour modulo la longueur, sans reprendre une page déjà lue.
 * C'est le texte de Sélène qui se lit (DEC-172) ; le résumé ne sert que s'il manque.
 */
async function pageDeRouteForRound(db, plateau, roundNumber, dejaLues = []) {
  const pages = await db.queryAll(
    'SELECT plateau, ordre, feuillet_code, titre, biome_slug, avertissement FROM gl_tenir_passeur_pages WHERE plateau = ? AND actif = 1 ORDER BY ordre ASC',
    [plateau],
  );
  if (!pages.length) return null;
  const lues = new Set((dejaLues || []).map(String));
  const start = (Math.max(1, roundNumber) - 1) % pages.length;
  for (let k = 0; k < pages.length; k += 1) {
    const page = pages[(start + k) % pages.length];
    if (lues.has(String(page.feuillet_code))) continue;
    const feuillet = await db.queryOne(
      'SELECT titre, texte, texte_accessible, signature FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
      [page.feuillet_code],
    );
    return {
      feuilletCode: String(page.feuillet_code),
      // Une page `avertissement` nomme l'oiseau dans son titre : affichée sans titre.
      titre: page.avertissement ? null : page.titre || feuillet?.titre || null,
      texte: feuillet?.texte || feuillet?.texte_accessible || '',
      // Elle signe son texte, pas le résumé.
      signature: (feuillet?.texte && feuillet.signature) || null,
      biomeSlug: page.biome_slug || null,
      ordre: Number(page.ordre),
    };
  }
  return null;
}

async function pagesDeRouteDejaLues(db, gameId) {
  const rows = await db.queryAll(
    'SELECT passeur_json FROM gl_game_rounds WHERE game_id = ? AND passeur_json IS NOT NULL',
    [gameId],
  );
  return rows.map((r) => parseJsonColumn(r.passeur_json, {})?.feuilletCode).filter(Boolean);
}

/**
 * Passe à la phase suivante (dans l'ordre, prof seul). `souffle` : dé gris (1d6 serveur ou
 * face saisie + bonus du plateau) ou « le voile dort », mot du Passeur, chapardeur, avance du
 * voile (étape 3, `lib/glVoile.js` si présent). `clos` : ferme le tour (correction d'Olu si
 * personne n'a corrigé).
 */
async function changerPhaseTx(
  tx,
  { gameId, phase, actorId, settings, faces = null, dort = false },
) {
  if (!PHASES.includes(phase) || phase === 'ouverture') throw fail('PHASE_INVALIDE', 400);
  // La clôture écrit la ligne de la partie : elle la prend en exclusif d'emblée.
  await verrouillerTourTx(tx, gameId, { exclusif: phase === 'clos' });
  const game = await loadGameRow(tx, gameId);
  if (!game) throw fail('GAME_NOT_FOUND', 404);
  const roundNumber = Number(game.current_round_number) || 0;
  if (!roundNumber) throw fail('AUCUN_TOUR', 409);
  const row = await tx.queryOne(
    'SELECT * FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1 FOR UPDATE',
    [gameId, roundNumber],
  );
  if (!row) throw fail('AUCUN_TOUR', 409);
  const current = String(row.phase || 'ouverture');
  if (PHASES.indexOf(phase) !== PHASES.indexOf(current) + 1) throw fail('PHASE_ORDRE', 409);
  const resolved = resolveTenirSettings(settings, game);
  // Fin de la phase « jeu » : les arrivées restées en suspens (Relance non lancée) s'appliquent.
  const confirmees = await require('./glArriveeSuspendue').confirmerArriveesTx(tx, {
    gameId,
    settings,
  });
  // Coup de main encore proposé à la sortie du jeu : cela vaut « Non merci » (`DEC-192`).
  const events =
    current === 'jeu'
      ? await require('./glCoupDeMain').refuserEnAttenteTx(tx, { gameId, roundNumber })
      : [];
  const updates = { phase };
  // Colonnes horodatées par l'horloge de MySQL (`= NOW()`), jamais par un `new Date()` JS : la
  // durée d'un tour compare `ended_at` à `started_at`, écrit par `NOW()` à l'ouverture : une
  // seule horloge pour les deux (partie 16, décision 18 du 23/11).
  const horodatees = [];
  let souffle = null;
  let passeur = null;
  let escalierMonteAvant = false;
  // Sablier de phase : il démarre à l'entrée en phase `jeu` (état servi à tous les écrans).
  if (phase === 'jeu') updates.sablier_json = require('./glSablier').etatAuDebutDuJeu();

  if (phase === 'souffle') {
    const plateau = Number(game.plateau_number) || 1;
    if (resolved.voile && !dort) {
      const bonus = resolveVoileBonus(resolved, plateau);
      let face;
      if (Array.isArray(faces) && faces.length) {
        face = Number(faces[0]);
        if (!Number.isInteger(face) || face < 1 || face > DICE_SIDES)
          throw fail('FACE_INVALIDE', 400);
      } else {
        face = rollServerDice(1, glRandom.forGame(gameId).randomInt).total;
      }
      souffle = { faces: [face], bonus, total: face + bonus, dort: false };
    } else {
      // `ferme` : le voile n'est pas encore ouvert par l'escalier du chapitre 1 (M8). Il n'a
      // pas « dormi » : la classe ne l'a pas encore rencontré, on n'en dit rien.
      souffle = {
        faces: [],
        bonus: 0,
        total: 0,
        dort: true,
        ...(moduleOuvert(resolved, 'voile') ? {} : { ferme: true }),
      };
    }
    updates.souffle_json = JSON.stringify(souffle);
    const dejaLues = await pagesDeRouteDejaLues(tx, gameId);
    passeur = await pageDeRouteForRound(tx, plateau, roundNumber, dejaLues);
    updates.passeur_json = passeur ? JSON.stringify(passeur) : null;
    // La page lue à toute la caravane entre dans tous les carnets, absents compris (DEC-176) :
    // reçue, pas trouvée — ni gemme, ni Lumière, ni regard, ni badge.
    if (passeur) {
      await require('./glLoreFeuillets').recevoirPage(tx, {
        gameId,
        feuilletCode: passeur.feuilletCode,
        source: 'passeur',
        statut: 'read',
      });
    }
    // Cordée offerte (lot 2) : si l'une des deux équipes encordées n'a pas jeté, le sort est
    // rendu et la protection contre le voile tombe — AVANT l'avance du voile.
    events.push(
      ...(await require('./glSpellCast').rembourserCordeesIncompletesTx(tx, {
        gameId,
        roundNumber,
      })),
    );
    // Relance payée et jamais rejouée (la phase « jeu » s'est fermée avant le second jet) : le
    // sort est rendu, comme la Cordée qui ne s'est pas faite.
    events.push(...(await rendreRelancesNonRejoueesTx(tx, { gameId, roundNumber, settings })));
    if (souffle.ferme) {
      // Rien à écrire : ni dé gris, ni « le voile dort ».
    } else if (souffle.dort) {
      events.push(
        await insertGameEvent(tx, {
          gameId,
          actorType: 'mj',
          actorId: String(actorId),
          eventType: 'voile_dort',
          payload: { roundNumber },
        }),
      );
    } else {
      try {
        const { advanceVoileTx } = require('./glVoile');
        const voileEvents = await advanceVoileTx(tx, {
          gameId,
          roundNumber,
          total: souffle.total,
          bonus: souffle.bonus,
          faces: souffle.faces,
          settings,
          resolved,
          game,
          actorId,
        });
        events.push(...(voileEvents || []));
      } catch (err) {
        if (err?.code !== 'MODULE_NOT_FOUND') throw err;
        events.push(
          await insertGameEvent(tx, {
            gameId,
            actorType: 'mj',
            actorId: String(actorId),
            eventType: 'voile_avance',
            payload: { roundNumber, ...souffle },
          }),
        );
      }
    }
    try {
      const { chapardeurTx } = require('./glChapardeur');
      const chap = await chapardeurTx(tx, { gameId, roundNumber, resolved, actorId });
      if (chap?.event) {
        events.push(chap.event);
        horodatees.push('chapardeur_at');
      }
    } catch (err) {
      if (err?.code !== 'MODULE_NOT_FOUND') throw err;
    }
  }

  if (phase === 'clos') {
    horodatees.push('ended_at');
    const olu = parseJsonColumn(row.olu_erreur_json, null);
    if (olu && row.olu_corrige_team_id == null && olu.correction) {
      events.push(
        await insertGameEvent(tx, {
          gameId,
          actorType: 'system',
          eventType: 'olu_corrige',
          payload: { roundNumber, id: olu.id, correction: olu.correction, teamId: null },
        }),
      );
    }
    await tx.execute(
      'UPDATE gl_games SET current_team_id = NULL, updated_at = NOW() WHERE id = ?',
      [gameId],
    );
    // M14 : un Retrait ne dure pas d'une séance à l'autre — il se lève à la clôture du tour.
    // Conduite, hors économie : aucune bourse touchée, aucune identité dans l'évènement.
    try {
      const leves = await tx.execute(
        'UPDATE gl_game_retraits SET sortie_at = NOW() WHERE game_id = ? AND sortie_at IS NULL',
        [gameId],
      );
      const count = Number(leves?.affectedRows) || 0;
      if (count > 0) {
        events.push(
          await insertGameEvent(tx, {
            gameId,
            actorType: 'system',
            eventType: 'retrait',
            payload: { entree: false, tous: true, count, roundNumber },
          }),
        );
      }
    } catch (err) {
      if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
    }
    // Garde-fou 11 : un sort du tour que le prof n'a pas appliqué (Nommer…) est rendu à son
    // équipe à la clôture. Un sort d'activité garde sa ligne : il s'applique après le tour.
    try {
      const spellCast = require('./glSpellCast');
      events.push(
        ...(await spellCast.rendreSortsEnAttenteTx(tx, {
          gameId,
          motif: 'cloture_tour',
          fenetres: spellCast.FENETRES_DU_TOUR,
        })),
      );
    } catch (err) {
      if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
    }
    // Escalier du chapitre 1 (M8) : une séance de plus, une marche de plus — une par jour au
    // plus (`avancerTx` ne monte rien si la dernière montée a moins de 12 h). Ce qui s'ouvre
    // (tenir, le voile, le Marché…) l'est dès la veillée qui suit.
    escalierMonteAvant = require('./glEscalier').vueEscalier(resolved)?.monte === true;
    const marche = await require('./glEscalier').avancerTx(tx, {
      gameId,
      motif: 'tour_clos',
      roundNumber,
    });
    if (marche) events.push(...marche.events);
  }

  const sets = [
    ...Object.keys(updates).map((k) => `${k} = ?`),
    ...horodatees.map((k) => `${k} = NOW()`),
  ];
  await tx.execute(
    `UPDATE gl_game_rounds SET ${sets.join(', ')}, phase_changed_at = NOW() WHERE game_id = ? AND round_number = ?`,
    [...Object.values(updates), gameId, roundNumber],
  );
  // Le prologue (DEC-167) : la ou les pages de la prochaine séance entrent dans tous les carnets,
  // la veille de s'en servir. Après l'écriture de la clôture : la séance se compte sur les tours
  // clos quand la partie ne monte pas l'escalier.
  if (phase === 'clos') {
    const equipes = await loadTeams(tx, gameId);
    const cases = await loadPathMarkers(tx, game.chapter_id);
    const auCamp =
      cases.length > 0 && equipes.length > 0 && equipes.every((t) => isAtCamp(t, cases));
    await require('./glPrologue').prologueALaClotureTx(tx, {
      game,
      settings,
      monteAvant: escalierMonteAvant,
      auCamp,
    });
    // Le récit en planches : toutes les équipes au camp, le moment du camp s'ouvre.
    if (auCamp) await require('./glRecit').recitAuCampTx(tx, { game, resolved });
  }
  // Chronométrage : la phase quittée se ferme, la suivante s'ouvre (`clos` ne fait que fermer).
  await require('./glRoundPhases').changerPhaseTx(tx, { gameId, roundNumber, phase });
  // Garde-fou 11 : les demandes au prof qui n'ont de sens que pendant le jeu (dés à valider,
  // jets en suspens) se ferment seules à la sortie de la phase.
  if (phase === 'souffle' || phase === 'clos') {
    const demandes = require('./glDemandes');
    await demandes.annulerDemandesTx(tx, { gameId, kinds: demandes.KINDS_DE_LA_PHASE_JEU });
    // … et la saisie de dés que le prof n'a pas validée ne reste pas « en attente » : hors de
    // la phase jeu, elle ne peut plus s'appliquer.
    await tx.execute(
      `UPDATE gl_game_des_saisies SET statut = 'refusee'
        WHERE game_id = ? AND round_number = ? AND statut = 'en_attente'`,
      [gameId, roundNumber],
    );
  }
  const phaseEvent = await insertGameEvent(tx, {
    gameId,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: phase === 'clos' ? 'tour_clos' : 'tour_phase',
    payload: {
      roundNumber,
      phase,
      from: current,
      ...(souffle ? { souffle } : {}),
      ...(passeur ? { passeur: { feuilletCode: passeur.feuilletCode, titre: passeur.titre } } : {}),
    },
  });
  return {
    roundNumber,
    phase,
    souffle,
    passeur,
    events: [...confirmees.events, phaseEvent, ...events],
  };
}

/**
 * Surface tableau : équipe suivante dans l'ordre figé. L'ordre ne boucle pas (décision 18 du
 * 23/11) : après la dernière équipe, refus `FIN_DE_L_ORDRE` (« Toutes les équipes ont joué. »)
 * AVANT toute écriture — l'arrivée en suspens de la dernière équipe s'applique au passage au voile.
 *
 * `equipeAttendue` (facultatif, audit du 30/11, J13) : l'équipe active vue par l'écran ; si elle
 * a déjà changé, refus `EQUIPE_CHANGEE` sous le verrou du tour, avant toute écriture.
 *
 * Question due (lot ecrans-4) : tant qu'une question de case de l'équipe active n'a reçu
 * **aucune réponse** ce tour-ci et n'a pas été passée, la main ne passe pas. Le contrôle suit la
 * confirmation des arrivées en suspens (audit du 30/11, M16 : la question naît à la
 * confirmation) ; la fonction renvoie alors `{ refus: 'QUESTION_DUE', events }` sans lever
 * d'erreur, pour que la confirmation soit validée — la route répond 409. Sans arrivée en
 * suspens, rien n'est écrit. Une réponse donnée, juste ou non, lève le refus : une bonne réponse solde la
 * question ; un « pas encore » la laisse due (l'équipe peut réessayer) mais ne retient plus la
 * classe — aucun état d'attente sans sortie. « Passer la question » (`POST …/qcm/answer`,
 * `passer: true`) la solde sans effet.
 *
 * `passer` : le prof passe la main avant que l'équipe ait fini ; l'évènement `turn_change` en
 * garde la trace (`passe`, `passeTeamId`, et le motif, vu du prof seul). Le refus `QUESTION_DUE`
 * vaut aussi pour lui.
 */
async function equipeSuivanteTx(
  tx,
  { gameId, actorId, settings = null, passer = false, motif = null, equipeAttendue = null },
) {
  await verrouillerTourTx(tx, gameId, { exclusif: true });
  const game = await loadGameRow(tx, gameId);
  const roundNumber = Number(game?.current_round_number) || 0;
  const row = await tx.queryOne(
    'SELECT * FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1 FOR UPDATE',
    [gameId, roundNumber],
  );
  if (!row) throw fail('AUCUN_TOUR', 409);
  // Audit du 30/11, J13 : l'écran dit quelle équipe il voit active ; si la main a déjà passé
  // (double appui, deux postes), refus sous le verrou du tour, avant toute écriture. Absent :
  // comportement d'avant (écran ancien).
  if (equipeAttendue != null && Number(equipeAttendue) !== Number(row.equipe_active_id)) {
    throw fail('EQUIPE_CHANGEE', 409);
  }
  const ordre = parseJsonColumn(row.ordre_json, []);
  if (!ordre.length) throw fail('NO_TEAMS', 400);
  const idx = ordre.findIndex((id) => Number(id) === Number(row.equipe_active_id));
  if (idx === ordre.length - 1) throw fail('FIN_DE_L_ORDRE', 409);
  const cedante = idx >= 0 ? Number(ordre[idx]) : null;
  // L'équipe qui cède la main garde son jet : son arrivée en suspens s'applique — AVANT le
  // contrôle de la question due (audit du 30/11, M16) : la question d'une case question naît à
  // cette confirmation.
  const confirmees = settings
    ? await require('./glArriveeSuspendue').confirmerArriveesTx(tx, { gameId, settings })
    : { events: [] };
  // M13 : réglage coupé → aucune question ne retient la main, pas même une trace écrite avant
  // que le prof coupe le réglage.
  if (cedante != null && questionsDeCaseActives(resolveTenirSettings(settings, game))) {
    // Question de case due, sans aucune réponse depuis qu'elle est due (les dates se comparent
    // dans la base : les deux colonnes sont écrites par `NOW()`).
    const due = await tx.queryOne(
      `SELECT q.id
         FROM gl_game_tenir_effets q
        WHERE q.game_id = ? AND q.round_number = ? AND q.kind = ? AND q.team_id = ?
          AND JSON_EXTRACT(COALESCE(q.payload_json, '{}'), '$.issue') IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM gl_game_events e
             WHERE e.game_id = q.game_id AND e.team_id = q.team_id
               AND e.event_type = 'pas_encore' AND e.created_at >= q.created_at
               AND JSON_UNQUOTE(JSON_EXTRACT(COALESCE(e.payload_json, '{}'), '$.kind')) = 'case'
               AND CAST(JSON_EXTRACT(COALESCE(e.payload_json, '{}'), '$.markerId') AS UNSIGNED) =
                   CAST(JSON_EXTRACT(COALESCE(q.payload_json, '{}'), '$.markerId') AS UNSIGNED)
          )
        LIMIT 1`,
      [gameId, roundNumber, KIND_QUESTION_CASE, cedante],
    );
    // Pas d'erreur ici : elle annulerait la confirmation. La route valide la transaction,
    // émet les évènements, puis répond 409 `QUESTION_DUE` ; la main ne passe pas.
    if (due) return { refus: 'QUESTION_DUE', events: confirmees.events };
  }
  // Changer d'équipe vaut « Non merci » pour un coup de main encore proposé (`DEC-192`).
  const refuses =
    cedante != null
      ? await require('./glCoupDeMain').refuserEnAttenteTx(tx, {
          gameId,
          roundNumber,
          teamId: cedante,
        })
      : [];
  // Aucune équipe active (ou équipe hors de l'ordre) : la main va à la première.
  const next = Number(ordre[idx + 1]);
  await tx.execute(
    'UPDATE gl_game_rounds SET equipe_active_id = ? WHERE game_id = ? AND round_number = ?',
    [next, gameId, roundNumber],
  );
  await tx.execute('UPDATE gl_games SET current_team_id = ?, updated_at = NOW() WHERE id = ?', [
    next,
    gameId,
  ]);
  // « Passer » : la trace reste dans le journal ; le motif, facultatif, n'est lu que du prof.
  const motifDit = passer
    ? String(motif || '')
        .trim()
        .slice(0, 200)
    : '';
  const evt = await insertGameEvent(tx, {
    gameId,
    teamId: next,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: 'turn_change',
    payload: {
      teamId: next,
      roundNumber,
      ...(passer ? { passe: true, passeTeamId: cedante } : {}),
      ...(motifDit
        ? {
            motif: motifDit,
            private: true,
            publicKeys: ['teamId', 'roundNumber', 'passe', 'passeTeamId'],
          }
        : {}),
    },
  });
  return { equipeActiveId: next, event: evt, events: [...confirmees.events, ...refuses, evt] };
}

/**
 * Au tableau, une équipe a toujours la main pendant un tour ouvert (retour d'un prof, 12/2026).
 * `ouvrirTourTx` la pose quand le tour s'ouvre au tableau ; un tour ouvert sur les tablettes puis
 * passé au tableau en pleine séance (« Tout au tableau », surface changée par le profil de la
 * partie) restait sans équipe active : la console grisait les dés de toutes les équipes et ne
 * proposait aucune « Équipe suivante » (garde-fou 11 : aucun état d'attente sans sortie).
 *
 * Sans tour ouvert (aucun, ou clos), rien n'est écrit. Une équipe active déjà dans l'ordre est
 * gardée (rendre la main puis revenir au tableau ne la réécrit pas). Sinon la main va à la
 * première équipe de l'ordre, comme à l'ouverture d'un tour au tableau : le prof passe ensuite
 * d'équipe en équipe avec « Équipe suivante ». Aucun évènement propre : l'appelant le dit (le
 * changement de surface porte `equipeActiveId`).
 *
 * @returns {Promise<{ equipeActiveId: number|null, posee: boolean }>}
 */
async function assurerEquipeActiveTx(tx, { gameId }) {
  const game = await loadGameRow(tx, gameId);
  const roundNumber = Number(game?.current_round_number) || 0;
  if (!roundNumber) return { equipeActiveId: null, posee: false };
  const row = await tx.queryOne(
    'SELECT phase, ordre_json, equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1 FOR UPDATE',
    [gameId, roundNumber],
  );
  if (!row || String(row.phase || '') === 'clos') return { equipeActiveId: null, posee: false };
  const ordre = parseJsonColumn(row.ordre_json, []).map(Number);
  if (!ordre.length) return { equipeActiveId: null, posee: false };
  const actuelle = row.equipe_active_id != null ? Number(row.equipe_active_id) : null;
  if (actuelle != null && ordre.includes(actuelle)) {
    return { equipeActiveId: actuelle, posee: false };
  }
  const premiere = ordre[0];
  await tx.execute(
    'UPDATE gl_game_rounds SET equipe_active_id = ? WHERE game_id = ? AND round_number = ?',
    [premiere, gameId, roundNumber],
  );
  await tx.execute('UPDATE gl_games SET current_team_id = ?, updated_at = NOW() WHERE id = ?', [
    premiere,
    gameId,
  ]);
  return { equipeActiveId: premiere, posee: true };
}

async function setAbsencesTx(tx, { gameId, roundNumber, playerIds, actorId }) {
  const ids = [
    ...new Set((playerIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0)),
  ];
  await tx.execute('DELETE FROM gl_game_round_absences WHERE game_id = ? AND round_number = ?', [
    gameId,
    roundNumber,
  ]);
  for (const pid of ids) {
    await tx.execute(
      'INSERT IGNORE INTO gl_game_round_absences (game_id, round_number, player_id) VALUES (?, ?, ?)',
      [gameId, roundNumber, pid],
    );
  }
  // Le prof a fait l'appel : la présence de toutes les équipes est confirmée (lot 2).
  await require('./glPresences').confirmerToutesParLeProfTx(tx, { gameId, roundNumber, actorId });
  // Pendant l'ouverture, les rôles du jour se redistribuent entre les présents (lot roles-1).
  await require('./glRolesDuJour').recalculerSiOuvertureTx(tx, { gameId, roundNumber });
  const evt = await insertGameEvent(tx, {
    gameId,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: 'absences',
    // Identités des absents : prof seul (payload privé) ; le nombre reste public.
    payload: {
      roundNumber,
      playerIds: ids,
      count: ids.length,
      private: true,
      publicKeys: ['roundNumber', 'count'],
    },
  });
  return { playerIds: ids, event: evt };
}

// Noms historiques (`operateurs_json`, rôle 'operateur') : désignent l'élève qui fouille, l'Éclaireuse ou l'Éclaireur depuis le 24/11.
async function setOperateurTx(tx, { gameId, roundNumber, teamId, playerId, role }) {
  await verrouillerTourTx(tx, gameId);
  const row = await tx.queryOne(
    'SELECT operateurs_json FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1 FOR UPDATE',
    [gameId, roundNumber],
  );
  if (!row) throw fail('AUCUN_TOUR', 409);
  const current = parseJsonColumn(row.operateurs_json, {}) || {};
  if (playerId == null) delete current[String(teamId)];
  else current[String(teamId)] = { playerId: Number(playerId), role: String(role || 'operateur') };
  await tx.execute(
    'UPDATE gl_game_rounds SET operateurs_json = ? WHERE game_id = ? AND round_number = ?',
    [JSON.stringify(current), gameId, roundNumber],
  );
  return current;
}

async function setFouilleFenetreTx(tx, { gameId, roundNumber, teamId, ouverte, actorId }) {
  await tx.execute(
    'INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
    [
      gameId,
      roundNumber,
      'fenetre_fouille',
      teamId ?? null,
      JSON.stringify({ ouverte: ouverte === true }),
    ],
  );
  return insertGameEvent(tx, {
    gameId,
    teamId: teamId ?? null,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: 'fouille_fenetre',
    payload: { roundNumber, teamId: teamId ?? null, ouverte: ouverte === true },
  });
}

// ---------------------------------------------------------------------
// Permissions d'action
// ---------------------------------------------------------------------

/**
 * Rejoue les permissions par surface côté serveur pour un geste d'équipe.
 * @throws 409 `TENIR_PHASE` hors phase `jeu`, 403 `TENIR_PERMISSION` sinon.
 */
function assertActionOuverte({
  round,
  surface,
  teamId,
  actorKind,
  geste,
  fouilleFenetreOuverte = false,
  enRetrait = false,
  resolved = null,
}) {
  if (actorKind === 'mj') return;
  if (!round || round.phase !== 'jeu') throw fail('TENIR_PHASE', 409);
  if (
    surface === 'tableau' &&
    round.equipeActiveId != null &&
    Number(round.equipeActiveId) !== Number(teamId)
  ) {
    throw fail('TENIR_EQUIPE_INACTIVE', 403);
  }
  const perms = resolveTenirPermissions({
    surface,
    phase: round.phase,
    actorKind,
    isMember: true,
    isActiveTeam: round.equipeActiveId != null && Number(round.equipeActiveId) === Number(teamId),
    fouilleFenetreOuverte,
    enRetrait,
    settings: resolved || {},
  });
  if (!perms[geste]) throw fail('TENIR_PERMISSION', 403);
}

// ---------------------------------------------------------------------
// Arrivée sur une case (effets, péripétie, camp)
// ---------------------------------------------------------------------

async function tirerPeripetie(tx, { gameId, chapterId, plateau }) {
  const biomes = await loadBiomesForChapterIds(tx, [Number(chapterId)]);
  const slugs = (biomes.get(Number(chapterId)) || []).map((b) => b.slug);
  const used = await tx.queryAll(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'peripetie'",
    [gameId],
  );
  const usedIds = new Set(used.map((r) => parseJsonColumn(r.payload_json, {})?.id).filter(Boolean));
  const rows = await tx.queryAll(
    `SELECT id, biome_slug, texte, passable FROM gl_tenir_peripeties
      WHERE actif = 1 AND (plateau = ? ${slugs.length ? `OR biome_slug IN (${slugs.map(() => '?').join(', ')})` : ''})`,
    [plateau, ...slugs],
  );
  if (!rows.length) return null;
  let pool = rows.filter((r) => !usedIds.has(String(r.id)));
  if (!pool.length) pool = rows;
  const pick = glRandom.pick(pool, { gameId });
  return {
    id: String(pick.id),
    texte: String(pick.texte),
    biomeSlug: pick.biome_slug,
    passable: Number(pick.passable) === 1,
  };
}

/**
 * Une case tire-t-elle une péripétie ? Les cases `event` sans texte (règle d'origine) et, depuis
 * le 7 novembre 2026 (C5, réglage `tenir_peripeties_cases_neutres`), les cases `behavior` sans
 * bloc `effects` dont la tonalité est `negatif` ou `neutre` (Averse tropicale, Troupe de
 * chimpanzés, Lion à l'affût, Chant des cigales, Brame du cerf, Brouillard atlantique, Lemming
 * en pleine explosion). « Défi d'équipe » n'en reçoit pas. Aucun des quatre plateaux réels n'a de
 * case `event` sans texte : sans C5, les 32 péripéties ne sortaient jamais.
 */
function caseTirePeripetie(marker, resolved) {
  const type = String(marker?.event_type || '');
  if (type === 'event' && !String(marker?.description || '').trim()) return true;
  if (type !== 'behavior' || resolved?.peripeties_cases_neutres === false) return false;
  if (/d[ée]fi/i.test(String(marker?.label || ''))) return false;
  const cfg = resolveMarkerEventConfig(marker);
  if (cfg?.effects && Object.keys(cfg.effects).length) return false;
  const tonalite = String(cfg?.eventMeta?.tonalite || '')
    .trim()
    .toLowerCase();
  return tonalite === 'negatif' || tonalite === 'neutre';
}

/**
 * Applique l'arrivée d'une équipe sur `marker` : effets de vitalité (Trame = +1 ressource du
 * peuple, Souffle = plateau), déplacement automatique, péripétie (case événement sans texte),
 * première arrivée au camp (honneur de l'Avant-garde réservé).
 */
async function applyArrivalTx(
  tx,
  {
    gameId,
    teamId,
    marker,
    game,
    settings,
    resolved,
    actorType,
    actorId,
    markers,
    fromMarkerId = null,
    sansQuestion = false,
  },
) {
  const events = [];
  // Défi de case (lot 2, § 7) : l'équipe reçoit un défi à préparer ; le tour continue sans
  // attendre. En mode `passage`, les cases Défi franchies depuis `fromMarkerId` comptent aussi.
  events.push(
    ...(await require('./glDefisCase').recevoirDefisTx(tx, {
      gameId,
      teamId,
      game,
      resolved,
      markers,
      marker,
      fromMarkerId,
      roundNumber: Number(game?.current_round_number) || 0,
    })),
  );
  const team = await tx.queryOne(
    'SELECT id, type, name, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
    [teamId, gameId],
  );
  // Jamais deux questions de suite (décision 37, 24/11/2026) : la case où pose le bonus d'une
  // bonne réponse ne pose pas la sienne (`sansQuestion`). Une seule question par arrivée de jet.
  // M13 (audit du 01/12) : réglage `questions_de_case` coupé → la case question est une case
  // ordinaire : ni question, ni trace, rien qui retienne la main.
  const questionsActives = questionsDeCaseActives(resolved);
  const question = isQuestionMarker(marker) && sansQuestion !== true && questionsActives;
  const summary = {
    markerId: Number(marker.id),
    label: marker.label,
    eventType: marker.event_type,
    question,
  };
  // Lot 2 : la question d'une case est due à l'ARRIVÉE du tour, pas à la position — une équipe
  // qu'une Bourrasque ou un Relais déplace avant sa réponse garde sa question.
  if (question) {
    await noterQuestionDeCaseTx(tx, {
      gameId,
      roundNumber: Number(game?.current_round_number) || 0,
      teamId,
      markerId: Number(marker.id),
    });
  } else if (isQuestionMarker(marker) && questionsActives) {
    await noterCaseSansQuestionTx(tx, {
      gameId,
      roundNumber: Number(game?.current_round_number) || 0,
      teamId,
      markerId: Number(marker.id),
    });
  }
  if (!isQuestionMarker(marker)) {
    const { resolveTenirMarkerContext, consumeSentier } = require('./glTourArrivalHelpers');
    const ctx = await resolveTenirMarkerContext(tx, gameId, teamId);
    const vitality = await applyMarkerVitalityEffects(tx, {
      gameId,
      teamId,
      marker,
      teamType: team.type,
      settings,
      skipIfAlreadyApplied: true,
      tenir: true,
      sentierActif: ctx.sentierActif,
      casesPositives: resolved?.cases_positives,
      reserveTeamId: surplusReserveActif(resolved) ? Number(teamId) : null,
    });
    if (vitality?.sentier) await consumeSentier(tx, gameId, teamId);
    // Ensemble unifié (M3) : case Souffle (Sentier exclu) → au tour suivant, l'équipe ne lance
    // qu'un dé. Un oui / non par équipe : deux cases Souffle avant le tour suivant ne se cumulent
    // pas. Ni recul, ni tour passé, ni ressource retirée.
    if (vitality?.unDe && !vitality?.sentier) {
      events.push(
        ...(await poserUnDeTx(tx, {
          gameId,
          teamId,
          roundNumber: Number(game?.current_round_number) || 0,
          marker,
        })),
      );
      summary.unDe = true;
    }
    // Vérité des cases : le texte servi aux écrans est celui de l'effet appliqué.
    summary.effectSummary = formatMarkerEffectSummary(marker, team.type, {
      tenir: true,
      sentierActif: ctx.sentierActif,
      casesPositives: resolved?.cases_positives,
      peripetie: Boolean(resolved?.peripeties && caseTirePeripetie(marker, resolved)),
    });
    // M19 (audit du 01/12) : une équipe sans membre n'a rien reçu ; écrire un `marker_effect`
    // (à deltas nuls, texte faux) marquerait la case « déjà appliquée » pour elle, et un membre
    // arrivé ensuite n'en toucherait jamais rien. Ni marque, ni résumé de vitalité.
    const equipeVide = vitality?.reason === 'TEAM_EMPTY';
    if (!equipeVide && (vitality?.applied || vitality?.resolvedEffect || vitality?.unDe)) {
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType,
          actorId,
          eventType: 'marker_effect',
          payload: {
            ...buildMarkerEffectEventPayload({
              marker,
              resolved: vitality.resolvedEffect,
              healthDelta: vitality.healthDelta,
              powerDelta: vitality.powerDelta,
              moveDelta: vitality.moveDelta,
              passTurn: vitality.passTurn,
              unDe: vitality.unDe === true,
              reason: marker.label,
              vitalityTarget: vitality.vitalityTarget,
              vitalityPlayerIds: vitality.vitalityPlayerIds,
              autoMoveApplied:
                Boolean(vitality.moveDelta) && settings?.markerEffectAutoMoveEnabled === true,
            }),
            tonalite: vitality.tonalite || null,
            sentier: vitality.sentier === true,
            effectSummary: summary.effectSummary || null,
          },
        }),
      );
      summary.vitality = {
        applied: vitality.applied === true,
        healthDelta: vitality.healthDelta,
        powerDelta: vitality.powerDelta,
        moveDelta: vitality.moveDelta,
        tonalite: vitality.tonalite || null,
        sentier: vitality.sentier === true,
        unDe: vitality.unDe === true && vitality.sentier !== true,
      };
    }
    if (vitality?.moveDelta && !vitality.sentier) {
      const autoMove = await applyMarkerEffectAutoMoveTx(tx, {
        gameId,
        teamId,
        team,
        game,
        chapterMarkers: markers,
        moveDelta: vitality.moveDelta,
        settings,
        actorType,
        actorId,
        originMarkerId: marker.id,
        roundNumber: null,
      });
      if (autoMove?.moveEvent) events.push(autoMove.moveEvent);
      summary.autoMove = autoMove?.applied ? { markerId: autoMove.targetMarkerId ?? null } : null;
    }
    if (resolved?.peripeties && caseTirePeripetie(marker, resolved)) {
      const peripetie = await tirerPeripetie(tx, {
        gameId,
        chapterId: game.chapter_id,
        plateau: Number(game.plateau_number) || 1,
      });
      if (peripetie) {
        events.push(
          await insertGameEvent(tx, {
            gameId,
            teamId,
            actorType: 'system',
            eventType: 'peripetie',
            payload: {
              ...peripetie,
              markerId: Number(marker.id),
              // La description de la case reste affichée au-dessus de la péripétie (C5).
              markerLabel: marker.label || null,
              markerDescription: String(marker.description || '').trim() || null,
            },
          }),
        );
        summary.peripetie = peripetie;
      }
    }
  }
  const finalIdx = markers.length - 1;
  const markerIdx = markers.findIndex((m) => Number(m.id) === Number(marker.id));
  const campMarker = markers.length ? markers[finalIdx] : null;
  // M25 (audit du 03/12, décision : oui, comme S27) : une case qui avance l'équipe jusqu'au camp
  // vaut arrivée. Le déplacement écrit `skipDestinationEffects` : la case du camp ne se joue pas,
  // seule l'arrivée compte (« un seul dé » effacé, Avant-garde, `arrivee_camp`), après l'effet de
  // la case d'origine.
  const poseeAuCampParLaCase =
    campMarker != null &&
    markerIdx !== finalIdx &&
    summary.autoMove?.markerId != null &&
    Number(summary.autoMove.markerId) === Number(campMarker.id);
  if (campMarker && (markerIdx === finalIdx || poseeAuCampParLaCase)) {
    const camp = await arriveeAuCampTx(tx, {
      gameId,
      teamId,
      marker: campMarker,
      roundNumber: Number(game?.current_round_number) || null,
    });
    events.push(...camp.events);
    if (camp.premiere) summary.premiereArrivee = true;
    summary.camp = true;
  }
  return { summary, events };
}

/**
 * Arrivée d'une équipe au camp (dernière case du chemin) : l'état « un seul dé » s'efface (M3),
 * la première arrivée de la partie est notée (Avant-garde) et l'évènement `arrivee_camp` est
 * écrit. Appelée par `applyArrivalTx` (jet, bonus, sort qui joue la case) et par `ouvrirTourTx`
 * quand le vent de la caravane pose l'équipe au camp (M6, audit du 01/12 : le vent qui pose au
 * camp compte comme une arrivée). Le payload porte le tour de l'arrivée (`roundNumber`, audit du
 * 02/12, J27) : passé par l'appelant, sinon `current_round_number` lu dans la transaction.
 * @returns {Promise<{ premiere: boolean, events: Array }>}
 */
async function arriveeAuCampTx(tx, { gameId, teamId, marker, roundNumber = null }) {
  let tour = Number(roundNumber) || null;
  if (!tour) {
    const row = await tx.queryOne(
      'SELECT current_round_number FROM gl_games WHERE id = ? LIMIT 1',
      [gameId],
    );
    tour = Number(row?.current_round_number) || null;
  }
  await effacerUnDeTx(tx, { gameId, teamId });
  const state = await loadOrCreateTenirState(tx, gameId);
  let premiere = false;
  if (state.premiereArriveeTeamId == null) {
    const result = await tx.execute(
      'UPDATE gl_game_tenir_state SET premiere_arrivee_team_id = ?, updated_at = NOW() WHERE game_id = ? AND premiere_arrivee_team_id IS NULL',
      [teamId, gameId],
    );
    premiere = Number(result?.affectedRows ?? 1) > 0;
  }
  const event = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: 'system',
    eventType: 'arrivee_camp',
    payload: { premiere, markerId: Number(marker.id), roundNumber: tour },
  });
  return { premiere, events: [event] };
}

// ---------------------------------------------------------------------
// Lancer (serveur / physique / libre), bénéficiaire, saisies en attente
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// Question de case due à l'arrivée du tour (lot 2)
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// Case Souffle : un seul dé au tour suivant (ensemble unifié, M3)
// ---------------------------------------------------------------------

/**
 * Pose l'état « un seul dé au prochain tour » sur l'équipe (oui / non : ne se cumule pas). Le
 * tour de pose est gardé : le premier lancer d'un tour **suivant** le consomme ; la relance
 * gagnée par une question juste, dans le même tour, se joue encore à deux dés.
 * @returns {Promise<Array>} évènements à émettre
 */
async function poserUnDeTx(tx, { gameId, teamId, roundNumber, marker }) {
  const deja = await tx.queryOne(
    'SELECT un_de_prochain_tour FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
    [teamId, gameId],
  );
  // Déjà posé : rien ne change, pas même le tour de pose. Le réécrire repoussait le dé unique
  // d'un tour (une case présentée deux fois, une seconde case Souffle avant le lancer).
  if (Number(deja?.un_de_prochain_tour) === 1) return [];
  await tx.execute(
    `UPDATE gl_teams SET un_de_prochain_tour = 1, un_de_round = ?, updated_at = NOW()
      WHERE id = ? AND game_id = ?`,
    [Number(roundNumber) || 0, teamId, gameId],
  );
  return [
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType: 'system',
      eventType: 'un_de_pose',
      payload: {
        markerId: Number(marker?.id) || null,
        markerLabel: marker?.label || null,
        roundNumber: Number(roundNumber) || 0,
      },
    }),
  ];
}

/** Efface l'état « un seul dé » (arrivée au camp, clôture de la partie). */
async function effacerUnDeTx(tx, { gameId, teamId = null }) {
  if (teamId != null) {
    await tx.execute(
      'UPDATE gl_teams SET un_de_prochain_tour = 0, un_de_round = NULL WHERE id = ? AND game_id = ?',
      [teamId, gameId],
    );
    return;
  }
  await tx.execute(
    'UPDATE gl_teams SET un_de_prochain_tour = 0, un_de_round = NULL WHERE game_id = ?',
    [gameId],
  );
}

/** L'équipe joue-t-elle à un dé au prochain lancer de `roundNumber` ? (posé à un tour antérieur) */
function unDeEnAttente(team, roundNumber) {
  return (
    Number(team?.un_de_prochain_tour) === 1 &&
    Number(team?.un_de_round ?? 0) < (Number(roundNumber) || 0)
  );
}

/**
 * Nombre de dés du prochain lancer de l'équipe : 1 si l'état « un seul dé » attend ce tour, ou
 * si une Relance (sort) relance le seul dé déjà joué ce tour ; sinon `desCount`.
 */
async function desPourJet(db, { gameId, teamId, roundNumber, desCount }) {
  const n = Math.max(1, Number(desCount) || 2);
  const team = await db.queryOne(
    'SELECT un_de_prochain_tour, un_de_round, un_de_joue_round FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
    [teamId, gameId],
  );
  if (!team) return n;
  if (unDeEnAttente(team, roundNumber)) return 1;
  if (Number(team.un_de_joue_round) === Number(roundNumber) && Number(roundNumber) > 0) {
    const relance = await db.queryOne(
      `SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? AND team_id = ? AND kind = 'relance'
          AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.consomme') IS NULL LIMIT 1`,
      [gameId, roundNumber, teamId],
    );
    if (relance) return 1;
  }
  return n;
}

const KIND_QUESTION_CASE = 'question_case';

/** Note qu'une question de case attend l'équipe (une par équipe, repère et tour). */
/**
 * Le mécanisme des questions de case est-il actif (réglage `gameplay.tenir_questions_de_case`,
 * résolu pour la partie) ? Coupé, une case question est une case ordinaire (M13, audit du
 * 01/12) : aucune trace à l'arrivée, aucune question présentée, rien qui retienne la main.
 * @param {object|null} resolved réglages résolus (`resolveTenirSettings`)
 */
function questionsDeCaseActives(resolved) {
  return resolved?.questions_de_case !== false;
}

async function noterQuestionDeCaseTx(tx, { gameId, roundNumber, teamId, markerId }) {
  if (!Number(roundNumber)) return;
  const deja = await tx.queryOne(
    `SELECT id FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.issue') IS NULL
      LIMIT 1`,
    [gameId, roundNumber, KIND_QUESTION_CASE, teamId, Number(markerId)],
  );
  if (deja) return;
  await tx.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [
      gameId,
      roundNumber,
      KIND_QUESTION_CASE,
      teamId,
      JSON.stringify({ markerId: Number(markerId) }),
    ],
  );
}

/** Issue d'une case question où l'équipe est posée par le bonus d'une bonne réponse. */
const ISSUE_SANS_QUESTION = 'bonus';

/**
 * L'équipe est posée sur une case question par le bonus d'une bonne réponse : la case ne pose
 * pas sa question ce tour (jamais deux questions de suite). La trace est écrite soldée : rien
 * n'attend l'équipe, et `prendreQuestionDeCaseTx` ne fait rien rapporter à ce repère ce tour.
 */
async function noterCaseSansQuestionTx(tx, { gameId, roundNumber, teamId, markerId }) {
  if (!Number(roundNumber)) return;
  await tx.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [
      gameId,
      roundNumber,
      KIND_QUESTION_CASE,
      teamId,
      JSON.stringify({ markerId: Number(markerId), issue: ISSUE_SANS_QUESTION }),
    ],
  );
}

/**
 * Ce repère ne pose-t-il aucune question à l'équipe ce tour ? Vrai quand le bonus d'une bonne
 * réponse l'y a posée et qu'aucun jet ne l'y a ramenée depuis (aucune question due).
 * @returns {Promise<boolean>}
 */
async function caseSansQuestion(db, { gameId, roundNumber, teamId, markerId }) {
  if (!Number(roundNumber)) return false;
  const rows = await db.queryAll(
    `SELECT payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?`,
    [gameId, roundNumber, KIND_QUESTION_CASE, teamId, Number(markerId)],
  );
  const issues = rows.map((r) => parseJsonColumn(r.payload_json, {})?.issue ?? null);
  return issues.includes(ISSUE_SANS_QUESTION) && !issues.includes(null);
}

/** Une question de ce repère attend-elle encore l'équipe ce tour ? */
async function questionDeCaseDue(db, { gameId, roundNumber, teamId, markerId }) {
  if (!Number(roundNumber)) return false;
  const row = await db.queryOne(
    `SELECT id FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.issue') IS NULL
      LIMIT 1`,
    [gameId, roundNumber, KIND_QUESTION_CASE, teamId, Number(markerId)],
  );
  return !!row;
}

/**
 * Bonne réponse à la question d'un repère : rapporte-t-elle encore sa case ? Une question ne
 * rapporte qu'une fois par équipe, repère et arrivée du tour, quel que soit le nombre de jetons
 * de présentation en circulation (le prof et un élève qui la présentent chacun, deux appareils).
 *
 * Sous verrou d'équipe, lectures verrouillées (l'instantané REPEATABLE READ de la transaction
 * est déjà ouvert) :
 * - une question **due** (arrivée du tour) : elle est soldée, elle rapporte ;
 * - une question de ce repère déjà soldée ce tour, aucune due : elle ne rapporte plus ;
 * - aucune trace ce tour (présentation à distance du prof) : elle rapporte **pour le prof
 *   seulement**, et la trace est écrite soldée — un second jeton ne rapporte plus. Pour un élève
 *   ou une tablette (`actorKind` autre que `mj`), elle ne rapporte rien et rien n'est écrit :
 *   une case question ne se joue qu'après un jet (M12, audit du 01/12).
 *
 * Hors tour (`roundNumber` nul), rien n'est noté : comportement d'origine.
 * @param {object} p
 * @param {'mj'|'player'|string} p.actorKind qui répond (`mj` : le prof ; sinon élève, tablette)
 * @returns {Promise<boolean>}
 */
async function prendreQuestionDeCaseTx(tx, { gameId, roundNumber, teamId, markerId, actorKind }) {
  if (!Number(roundNumber)) return true;
  await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE', [
    teamId,
    gameId,
  ]);
  const rows = await tx.queryAll(
    `SELECT id, payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?
      ORDER BY id ASC FOR UPDATE`,
    [gameId, roundNumber, KIND_QUESTION_CASE, teamId, Number(markerId)],
  );
  const dues = rows.filter((r) => parseJsonColumn(r.payload_json, {})?.issue == null);
  if (dues.length) {
    await solderQuestionDeCaseTx(tx, { gameId, roundNumber, teamId, markerId });
    return true;
  }
  if (rows.length) return false;
  if (actorKind !== 'mj') return false;
  await tx.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [
      gameId,
      roundNumber,
      KIND_QUESTION_CASE,
      teamId,
      JSON.stringify({ markerId: Number(markerId), issue: 'repondue' }),
    ],
  );
  return true;
}

/**
 * Ce que lit un élève quand la question d'une case lui est refusée (présentation ou réponse) :
 * une phrase qui dit quoi faire, jamais un reproche.
 */
const REFUS_REPONDRE = Object.freeze({
  TENIR_PHASE: 'La question d’une case se joue pendant le temps de jeu du tour.',
  TENIR_EQUIPE_INACTIVE: 'Ce n’est pas encore le tour de votre équipe.',
  TENIR_PERMISSION: 'Ici, c’est le prof qui présente la question. Demandez-lui.',
  // Case question atteinte par le bonus d'une bonne réponse : jamais deux questions de suite.
  CASE_SANS_QUESTION: 'Cette case ne pose pas de question ce tour-ci.',
  // M12 (audit du 01/12) : aucune question due par un jet de ce tour (vent, sort, pose à la main,
  // réglage coupé) — même phrase, aucun texte nouveau.
  QUESTION_NON_DUE: 'Cette case ne pose pas de question ce tour-ci.',
});

/**
 * Droit « répondre » rejoué pour la question d'une case (présentation et réponse) : phase
 * `jeu`, surface, équipe active au tableau — mêmes refus que les autres gestes du tour
 * (`assertActionOuverte`). Le prof n'est jamais retenu.
 * @throws 409 `TENIR_PHASE`, 403 `TENIR_EQUIPE_INACTIVE` / `TENIR_PERMISSION`
 */
async function assertRepondreOuvert(db, { gameId, settings, teamId, actorKind, enRetrait }) {
  if (actorKind === 'mj') return;
  const game = await loadGameRow(db, gameId);
  const roundNumber = Number(game?.current_round_number) || 0;
  const round = roundNumber ? await loadRoundView(db, gameId, roundNumber) : null;
  assertActionOuverte({
    round,
    surface: resolveSurface(game, settings),
    teamId,
    actorKind,
    geste: 'repondre',
    enRetrait: enRetrait === true,
    resolved: resolveTenirSettings(settings, game),
  });
}

/**
 * L'équipe a-t-elle été posée sur ce repère **sans que la case se joue** ? Progression « sans
 * appliquer la case », Bourrasque, Relais, vent de la caravane, retour d'une Relance : le moteur
 * déplace la mascotte et ne joue pas l'arrêt. Présenter la case (`present-arrival`) ne doit
 * alors rien appliquer — le texte seul. Lu dans le dernier déplacement journalisé de l'équipe ;
 * une équipe posée autrement (à la main par le prof) n'est pas concernée.
 * @returns {Promise<boolean>}
 */
async function poseeSansJouerLaCase(db, { gameId, teamId, markerId }) {
  const rows = await db.queryAll(
    `SELECT event_type, payload_json FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type IN ('move', 'vent_caravane', 'spell_effect')
      ORDER BY id DESC LIMIT 30`,
    [gameId, teamId],
  );
  for (const row of rows) {
    const p = parseJsonColumn(row.payload_json, {}) || {};
    const type = String(row.event_type);
    // Seule la Progression pose sa lanceuse par un `spell_effect` ; les autres effets de sort
    // (et la Bourrasque, le Relais, qui écrivent un `move` pour l'équipe déplacée) passent.
    if (type === 'spell_effect' && p.type !== 'move_delta') continue;
    if (p.markerId == null) continue;
    if (Number(p.markerId) !== Number(markerId)) return false;
    if (type === 'move') return p.skipDestinationEffects === true || p.spell != null;
    return true;
  }
  return false;
}

/**
 * Relance payée et jamais rejouée : le jet a été annulé, le dé réarmé, et la phase « jeu »
 * s'est fermée avant le second jet. Le sort est rendu à l'équipe (remboursement exact,
 * évènement `spell_rembourse`), sur le modèle de la Cordée qui ne s'est pas faite, et le jet
 * annulé est réappliqué (`rejouerJetAnnuleTx`) : aucun nouveau jet n'est tiré. Sans
 * `roundNumber` : tous les tours, sans réappliquer.
 * @returns {Promise<Array>} évènements à émettre
 */
/**
 * Relance rendue : le jet qu'elle avait annulé est réappliqué. La mascotte retourne sur la case
 * de ce jet et la case se joue (`arrivee_gardee`, `motif: 'relance_rendue'`), comme si l'équipe
 * avait gardé son jet.
 * @returns {Promise<Array>} évènements à émettre
 */
async function rejouerJetAnnuleTx(tx, { gameId, roundNumber, teamId, settings }) {
  const rows = await tx.queryAll(
    `SELECT id, payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND team_id = ? AND kind = 'arrivee_suspendue'
      ORDER BY id DESC FOR UPDATE`,
    [gameId, roundNumber, teamId],
  );
  const row = rows.find((r) => parseJsonColumn(r.payload_json, {})?.issue === 'annulee');
  const entry = row ? parseJsonColumn(row.payload_json, {}) : null;
  if (!entry || entry.fromMarkerId == null) return [];
  const team = await tx.queryOne(
    'SELECT id, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
    [teamId, gameId],
  );
  // L'équipe a été déplacée depuis (Bourrasque, Relais d'une autre équipe) : le jet annulé ne
  // part plus de la même case, il n'est pas rejoué.
  if (!team || Number(team.position_marker_id) !== Number(entry.fromMarkerId)) return [];
  const game = await loadGameRow(tx, gameId);
  const markers = await loadPathMarkers(tx, game.chapter_id);
  const index = markers.findIndex((m) => Number(m.id) === Number(entry.markerId));
  if (index < 0) return [];
  const marker = markers[index];
  const resolved = resolveTenirSettings(settings, game);
  await applyTeamMoveTx(tx, { gameId, teamId, markerId: marker.id, roundNumber });
  await tx.execute(
    `UPDATE gl_game_tenir_effets
        SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.issue', 'appliquee', '$.relanceRendue', 1)
      WHERE id = ?`,
    [row.id],
  );
  const events = [
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType: 'system',
      eventType: 'move',
      payload: {
        markerId: Number(marker.id),
        markerLabel: marker.label || null,
        index,
        xp: Number(marker.x_pct),
        yp: Number(marker.y_pct),
        fromDice: true,
        relanceRendue: true,
      },
    }),
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType: 'system',
      eventType: 'arrivee_gardee',
      payload: {
        markerId: Number(marker.id),
        markerLabel: marker.label || null,
        index,
        motif: 'relance_rendue',
        roundNumber,
      },
    }),
  ];
  const arrival = await applyArrivalTx(tx, {
    gameId,
    teamId,
    marker,
    game,
    settings,
    resolved,
    actorType: 'system',
    actorId: null,
    markers,
    fromMarkerId: entry.fromMarkerId,
  });
  events.push(...arrival.events);
  return events;
}

async function rendreRelancesNonRejoueesTx(tx, { gameId, roundNumber = null, settings = null }) {
  // Même ordre de verrous que le jet (`appliquerJetTx` : l'équipe, puis sa Relance) et que la
  // Cordée rendue : toutes les équipes, par id croissant, avant les lignes d'effet.
  await tx.queryAll('SELECT id FROM gl_teams WHERE game_id = ? ORDER BY id ASC FOR UPDATE', [
    gameId,
  ]);
  const tour = Number(roundNumber) > 0 ? Number(roundNumber) : null;
  const rows = await tx.queryAll(
    `SELECT id, team_id, payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND kind = 'relance' ${tour ? 'AND round_number = ?' : ''}
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.consomme') IS NULL
      ORDER BY id ASC FOR UPDATE`,
    tour ? [gameId, tour] : [gameId],
  );
  const events = [];
  for (const row of rows) {
    const draftId = Number(parseJsonColumn(row.payload_json, {})?.draftId) || null;
    if (!draftId) continue;
    // Le dé n'est plus réarmé : la Relance ne se jouera pas (ni « un seul dé » rejoué pour elle).
    const pris = await tx.execute(
      `UPDATE gl_game_tenir_effets
          SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.consomme', 1, '$.rendue', 1)
        WHERE id = ? AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.consomme') IS NULL`,
      [row.id],
    );
    if (!(Number(pris?.affectedRows) > 0)) continue;
    let rendu;
    try {
      rendu = await require('./glSpellCast').rembourserCastTx(tx, { gameId, draftId });
    } catch (err) {
      // Déjà rendu (refus du prof, double passage) : rien de plus à faire.
      if (err?.message === 'DRAFT_NOT_CAST' || err?.message === 'DRAFT_NOT_FOUND') continue;
      throw err;
    }
    const spellRow = await tx.queryOne('SELECT nom FROM gl_spells WHERE spell_code = ? LIMIT 1', [
      rendu.spellCode,
    ]);
    events.push(
      await insertGameEvent(tx, {
        gameId,
        teamId: rendu.teamId,
        actorType: 'system',
        eventType: 'spell_rembourse',
        payload: {
          draftId,
          spellCode: rendu.spellCode,
          spellName: spellRow?.nom ? String(spellRow.nom) : null,
          motif: 'relance',
          ...(tour ? { roundNumber: tour } : {}),
        },
      }),
    );
    // Décision du 19 novembre 2026 : le jet que la Relance avait annulé est réappliqué —
    // l'équipe retrouve la case de son premier jet, qui se joue. Au souffle seulement (avec les
    // réglages) ; le filet du camp et de la séance suivante ne fait que rendre le sort.
    if (tour && settings) {
      events.push(
        ...(await rejouerJetAnnuleTx(tx, {
          gameId,
          roundNumber: tour,
          teamId: Number(row.team_id),
          settings,
        })),
      );
    }
  }
  return events;
}

/** Bonne réponse : la question de ce repère n'attend plus l'équipe. */
async function solderQuestionDeCaseTx(tx, { gameId, roundNumber, teamId, markerId }) {
  if (!Number(roundNumber)) return;
  await tx.execute(
    `UPDATE gl_game_tenir_effets
        SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.issue', 'repondue')
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.issue') IS NULL`,
    [gameId, roundNumber, KIND_QUESTION_CASE, teamId, Number(markerId)],
  );
}

/**
 * Mémorise le dernier jet (ou avance libre) du tour dans `gl_game_rounds.dernier_jet_json`
 * (C1, C2 : Progression et Relance ne se lancent que si le dernier jet du tour est celui de
 * l'équipe). Tolère l'absence de tour (avance libre hors tour) et de colonne (base en retard).
 */
async function enregistrerDernierJetTx(
  tx,
  { gameId, roundNumber, teamId, beneficiaryTeamId, eventId, mode },
) {
  if (!Number(roundNumber)) return;
  // Lot 2 : un jet par équipe (`{ [teamId]: { … , gesteSuivant } }`). Fusion atomique : deux
  // équipes qui jettent en même temps ne s'écrasent pas. Une valeur à l'ancien format
  // (`{ teamId, … }`, un seul jet pour toute la partie) est remplacée.
  const entree = {
    [String(Number(teamId))]: {
      beneficiaryTeamId: Number(beneficiaryTeamId),
      eventId: eventId != null ? Number(eventId) : null,
      mode: String(mode || 'serveur'),
      at: new Date().toISOString(),
      gesteSuivant: false,
    },
  };
  try {
    await tx.execute(
      `UPDATE gl_game_rounds
          SET dernier_jet_json = JSON_MERGE_PATCH(
                CASE WHEN dernier_jet_json IS NULL
                       OR JSON_EXTRACT(dernier_jet_json, '$.teamId') IS NOT NULL
                     THEN '{}' ELSE dernier_jet_json END,
                ?)
        WHERE game_id = ? AND round_number = ?`,
      [JSON.stringify(entree), gameId, roundNumber],
    );
  } catch (err) {
    if (err?.errno !== 1054 && err?.code !== 'ER_BAD_FIELD_ERROR') throw err;
  }
}

/**
 * Jets du tour par équipe, lus de `dernier_jet_json` (ancien format `{ teamId, … }` compris).
 * @returns {Record<string, { beneficiaryTeamId, eventId, mode, at, gesteSuivant }>}
 */
function lireDerniersJets(raw) {
  const v = parseJsonColumn(raw, null);
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  if (v.teamId != null) {
    return {
      [String(Number(v.teamId))]: {
        beneficiaryTeamId: v.beneficiaryTeamId != null ? Number(v.beneficiaryTeamId) : null,
        eventId: v.eventId != null ? Number(v.eventId) : null,
        mode: String(v.mode || 'serveur'),
        at: v.at || null,
        gesteSuivant: false,
      },
    };
  }
  const out = {};
  for (const [teamId, jet] of Object.entries(v)) {
    if (!jet || typeof jet !== 'object' || !(Number(teamId) > 0)) continue;
    out[String(Number(teamId))] = { ...jet, gesteSuivant: !!jet.gesteSuivant };
  }
  return out;
}

/** Jet le plus récent du tour, à l'ancienne forme `{ teamId, beneficiaryTeamId, eventId, mode, at }`. */
function dernierJetDuTour(jets) {
  let dernier = null;
  for (const [teamId, jet] of Object.entries(jets || {})) {
    const cle = [String(jet.at || ''), Number(jet.eventId) || 0];
    if (
      !dernier ||
      cle[0] > dernier.cle[0] ||
      (cle[0] === dernier.cle[0] && cle[1] > dernier.cle[1])
    ) {
      dernier = { cle, teamId: Number(teamId), jet };
    }
  }
  if (!dernier) return null;
  const { gesteSuivant, ...rest } = dernier.jet; // eslint-disable-line no-unused-vars
  return { teamId: dernier.teamId, ...rest };
}

/**
 * L'équipe vient de faire un autre geste que son jet (fouille, réponse, lecture, sort) : sa
 * fenêtre « après le jet » se ferme (lot 2, hybride et tablette). Sans jet ce tour : rien.
 */
async function marquerGesteSuivantTx(tx, { gameId, roundNumber, teamId }) {
  const id = Number(teamId);
  if (!Number(roundNumber) || !(id > 0)) return;
  try {
    await tx.execute(
      `UPDATE gl_game_rounds
          SET dernier_jet_json = JSON_SET(dernier_jet_json, '$."${id}".gesteSuivant', 1)
        WHERE game_id = ? AND round_number = ?
          AND JSON_EXTRACT(dernier_jet_json, '$."${id}"') IS NOT NULL`,
      [gameId, roundNumber],
    );
  } catch (err) {
    if (err?.errno !== 1054 && err?.code !== 'ER_BAD_FIELD_ERROR') throw err;
  }
}

/** Vrai si une Relance (sort) a réarmé le dé de l'équipe ce tour. */
async function consumeRelanceTx(tx, gameId, roundNumber, teamId) {
  const row = await tx.queryOne(
    `SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? AND team_id = ? AND kind = 'relance'
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.consomme') IS NULL ORDER BY id DESC LIMIT 1`,
    [gameId, roundNumber, teamId],
  );
  if (!row) return false;
  // Garde atomique : la lecture ci-dessus est un instantané (REPEATABLE READ) ; un jet
  // concurrent a pu consommer la même Relance et commiter entre-temps. L'UPDATE, lui, lit la
  // version courante : seule la transaction qui la consomme vraiment obtient `true`.
  const res = await tx.execute(
    `UPDATE gl_game_tenir_effets SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.consomme', 1)
      WHERE id = ? AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.consomme') IS NULL`,
    [row.id],
  );
  return Number(res?.affectedRows) > 0;
}

/**
 * Cordée active pour `teamId` ce tour : enregistre son jet ; si le partenaire a déjà jeté, le
 * meilleur des deux s'applique (l'équipe en cours prend `best`, le partenaire rattrape).
 * @returns {Promise<null|{ partnerTeamId, best, partnerCatchUp }>}
 */
async function resolveCordeeTx(tx, { gameId, roundNumber, teamId, steps }) {
  const row = await tx.queryOne(
    `SELECT id, team_id, source_team_id, payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = 'cordee' AND (team_id = ? OR source_team_id = ?)
      ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [gameId, roundNumber, teamId, teamId],
  );
  if (!row) return null;
  const payload = parseJsonColumn(row.payload_json, {}) || {};
  const jets = payload.jets && typeof payload.jets === 'object' ? payload.jets : {};
  const partnerTeamId =
    Number(row.team_id) === Number(teamId) ? Number(row.source_team_id) : Number(row.team_id);
  const partnerSteps = Number(jets[String(partnerTeamId)]) || 0;
  const best = Math.max(steps, partnerSteps);
  jets[String(teamId)] = steps;
  await tx.execute('UPDATE gl_game_tenir_effets SET payload_json = ? WHERE id = ?', [
    JSON.stringify({ ...payload, jets }),
    row.id,
  ]);
  return {
    partnerTeamId,
    best,
    partnerCatchUp: partnerSteps > 0 && steps > partnerSteps ? steps - partnerSteps : 0,
  };
}

/** Équipes qu'un jet de `teamId` peut déplacer : elle-même, sa bénéficiaire, sa cordée. */
async function equipesConcerneesParLeJet(tx, { gameId, roundNumber, teamId, markers }) {
  const ids = new Set([Number(teamId)]);
  const teams = await loadTeams(tx, gameId);
  const team = teams.find((t) => Number(t.id) === Number(teamId));
  if (team && isAtCamp(team, markers)) {
    const late = equipeLaPlusEnRetard(teams, markers, teamId);
    if (late) ids.add(Number(late.id));
  }
  const cordee = await tx.queryOne(
    `SELECT team_id, source_team_id FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = 'cordee' AND (team_id = ? OR source_team_id = ?)
      ORDER BY id DESC LIMIT 1`,
    [gameId, Number(roundNumber) || 0, teamId, teamId],
  );
  if (cordee) {
    ids.add(Number(cordee.team_id));
    ids.add(Number(cordee.source_team_id));
  }
  return [...ids].filter((n) => n > 0);
}

/**
 * Lot 2 (hybride, tablette) : l'équipe fait un autre geste que son jet — fouille, réponse,
 * lecture, sort. Sa case en suspens s'applique (elle garde son jet) et sa fenêtre « après le
 * jet » se ferme. Au tableau, rien ne change.
 * @returns {Promise<Array>} évènements à émettre
 */
async function gesteDEquipeTx(
  tx,
  { gameId, roundNumber, teamId, settings, actorType = 'team', actorId = null },
) {
  if (!Number(roundNumber) || !(Number(teamId) > 0)) return [];
  await verrouillerTourTx(tx, gameId);
  const game = await loadGameRow(tx, gameId);
  if (!game || resolveSurface(game, settings) === 'tableau') return [];
  const confirmees = await require('./glArriveeSuspendue').confirmerArriveesTx(tx, {
    gameId,
    settings,
    teamId: Number(teamId),
    actorType,
    actorId,
    motif: 'geste',
  });
  await marquerGesteSuivantTx(tx, { gameId, roundNumber, teamId });
  return confirmees.events;
}

/**
 * Applique un jet (ou une avance libre) à son bénéficiaire : l'équipe elle-même, ou — si elle est
 * au camp — l'équipe la plus en retard. Déplacement + effets d'arrivée, événements
 * `dice_roll` (ou `avance_libre`) et `move`. Verrou PAR ÉQUIPE (`FOR UPDATE` sur gl_teams).
 *
 * Relance (9 novembre 2026) : si l'équipe peut encore lancer Relance, la case d'arrivée est
 * **mise en suspens** (affichée, pas appliquée) — cf. `lib/glArriveeSuspendue.js`. Un jet
 * applique d'abord les arrivées restées en suspens dans la partie (« avant qu'une autre équipe
 * ne joue »).
 */
async function appliquerJetTx(
  tx,
  {
    gameId,
    roundNumber,
    teamId,
    mode,
    faces,
    total,
    motif = null,
    saisieId = null,
    actorType,
    actorId,
    settings,
    skipClaim = false,
  },
) {
  await verrouillerTourTx(tx, gameId);
  const game = await loadGameRow(tx, gameId);
  if (!game) throw fail('GAME_NOT_FOUND', 404);
  const resolved = resolveTenirSettings(settings, game);
  const markers = await loadPathMarkers(tx, game.chapter_id);
  if (!markers.length) throw fail('NO_PATH', 409);
  const suspension = require('./glArriveeSuspendue');
  const events = [];
  // Une arrivée laissée en suspens (Relance non lancée) s'applique avant tout nouveau jet. Au
  // tableau : celles de toute la partie (« avant qu'une autre équipe ne joue »). En hybride et
  // sur tablette (lot 2), les équipes jouent en parallèle : seulement celles des équipes que ce
  // jet concerne — l'équipe qui jette, celle qu'il fait avancer, sa partenaire de Cordée.
  const confirmees = await suspension.confirmerArriveesTx(tx, {
    gameId,
    settings,
    teamIds:
      resolveSurface(game, settings) === 'tableau'
        ? null
        : await equipesConcerneesParLeJet(tx, { gameId, roundNumber, teamId, markers }),
  });
  events.push(...confirmees.events);
  // La lecture verrouillée (FOR UPDATE) renvoie la version COURANTE de la ligne, alors que
  // `loadTeams` lit l'instantané de la transaction (REPEATABLE READ), pris avant que le verrou
  // n'attende un éventuel jet concurrent : la position et l'état du dé viennent donc de la
  // ligne verrouillée, sinon un déplacement commité entre-temps serait écrasé.
  const lockedTeam = await tx.queryOne(
    `SELECT id, position_marker_id, last_dice_round_number, last_move_round_number
       FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE`,
    [teamId, gameId],
  );
  const teams = (await loadTeams(tx, gameId)).map((t) =>
    lockedTeam && Number(t.id) === Number(teamId) ? { ...t, ...lockedTeam } : t,
  );
  const team = teams.find((t) => Number(t.id) === Number(teamId));
  if (!team) throw fail('TEAM_NOT_FOUND', 404);

  let beneficiary = team;
  if (isAtCamp(team, markers)) {
    const late = equipeLaPlusEnRetard(teams, markers, teamId);
    if (!late) throw fail('TOUTES_AU_CAMP', 409);
    const lockedLate = await tx.queryOne(
      `SELECT id, position_marker_id, last_dice_round_number, last_move_round_number
         FROM gl_teams WHERE id = ? LIMIT 1 FOR UPDATE`,
      [late.id],
    );
    beneficiary = lockedLate ? { ...late, ...lockedLate } : late;
  }
  let unDeJoue = false;
  if (!skipClaim && mode !== 'libre') {
    const relance = await consumeRelanceTx(tx, gameId, roundNumber, teamId);
    const claimed = await claimTeamRoundAction(tx, {
      gameId,
      teamId,
      roundNumber,
      action: 'dice',
    });
    // Sans Relance, un second jet dans le tour est refusé ; avec, le dé réarmé est reconsommé
    // (l'équipe compte alors comme ayant jeté : fenêtres « avant / après le jet »).
    if (!claimed && !relance) throw fail('DICE_ALREADY_ROLLED', 409);
    // M3 : premier lancer d'un tour qui suit une case Souffle → un seul dé (l'état se consomme) ;
    // une Relance (sort) relance ce seul dé.
    const etat = await tx.queryOne(
      'SELECT un_de_prochain_tour, un_de_round, un_de_joue_round FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
      [teamId, gameId],
    );
    const round = Number(roundNumber) || 0;
    if (unDeEnAttente(etat, round)) {
      unDeJoue = true;
      await tx.execute(
        `UPDATE gl_teams SET un_de_prochain_tour = 0, un_de_round = NULL, un_de_joue_round = ?,
                updated_at = NOW() WHERE id = ?`,
        [round, teamId],
      );
    } else if (relance && Number(etat?.un_de_joue_round) === round) {
      unDeJoue = true;
    } else if (Number(etat?.un_de_joue_round) === round) {
      await tx.execute('UPDATE gl_teams SET un_de_joue_round = NULL WHERE id = ?', [teamId]);
    }
    if (unDeJoue && Array.isArray(faces) && faces.length > 1) {
      // Saisie à deux faces reçue alors qu'un seul dé est dû : seule la première compte.
      faces = [Number(faces[0])];
      total = Number(faces[0]);
    }
  }
  let steps = Math.max(1, Number(total) || 1);
  // Cordée (pacte, spec § 10) : les deux équipes avancent du meilleur de leurs deux jets.
  let cordee = null;
  if (mode !== 'libre') {
    cordee = await resolveCordeeTx(tx, { gameId, roundNumber, teamId, steps });
    if (cordee && cordee.best > steps) steps = cordee.best;
  }
  const target = targetMarkerAfterDice(
    markers,
    beneficiary,
    steps,
    resolveBoardPathStartIndex(game),
  );
  if (!target?.marker) throw fail('NO_PATH', 409);
  const beneficiaryTeamId = Number(beneficiary.id);
  const depart = await tx.queryOne(
    'SELECT position_marker_id, position_x_pct, position_y_pct FROM gl_teams WHERE id = ? LIMIT 1',
    [beneficiaryTeamId],
  );
  const jetEvent = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType,
    actorId,
    eventType: mode === 'libre' ? 'avance_libre' : 'dice_roll',
    payload:
      mode === 'libre'
        ? {
            cases: steps,
            motif,
            beneficiaryTeamId,
            roundNumber,
            private: true,
            publicKeys: ['cases', 'beneficiaryTeamId', 'roundNumber'],
          }
        : {
            mode,
            faces,
            values: faces,
            total: steps,
            beneficiaryTeamId,
            saisieId,
            roundNumber,
            serverRoll: mode === 'serveur',
            ...(unDeJoue ? { unDe: true } : {}),
          },
  });
  events.push(jetEvent);
  if (unDeJoue) {
    events.push(
      await insertGameEvent(tx, {
        gameId,
        teamId,
        actorType: 'system',
        eventType: 'un_de_joue',
        payload: { roundNumber, total: steps },
      }),
    );
  }
  await applyTeamMoveTx(tx, {
    gameId,
    teamId: beneficiaryTeamId,
    markerId: target.marker.id,
    roundNumber: mode === 'libre' ? null : roundNumber,
  });
  await enregistrerDernierJetTx(tx, {
    gameId,
    roundNumber,
    teamId: Number(teamId),
    beneficiaryTeamId,
    eventId: Number(jetEvent?.id) || null,
    mode,
  });
  events.push(
    await insertGameEvent(tx, {
      gameId,
      teamId: beneficiaryTeamId,
      actorType,
      actorId,
      eventType: 'move',
      payload: {
        markerId: Number(target.marker.id),
        markerLabel: target.marker.label || null,
        index: target.index,
        xp: Number(target.marker.x_pct),
        yp: Number(target.marker.y_pct),
        fromDice: true,
      },
    }),
  );
  // Relance encore possible : la case s'affiche sans s'appliquer (jet de l'équipe pour elle-même,
  // hors avance libre et hors Cordée, dont le meilleur des deux jets est déjà un choix). Un jet
  // qui atteint le camp n'est jamais « nul » : il s'applique aussitôt (première arrivée sans
  // ambiguïté entre deux équipes en attente).
  const versLeCamp = Number(target.marker.id) === Number(markers[markers.length - 1]?.id);
  const relance =
    mode !== 'libre' && !cordee && !versLeCamp && beneficiaryTeamId === Number(teamId)
      ? await suspension.relanceDisponibleTx(tx, {
          gameId,
          game,
          teamId: beneficiaryTeamId,
          roundNumber,
          settings,
        })
      : null;
  let arrival;
  if (relance) {
    arrival = await suspension.suspendreArriveeTx(tx, {
      gameId,
      roundNumber,
      teamId: beneficiaryTeamId,
      marker: target.marker,
      index: target.index,
      from: {
        markerId: depart?.position_marker_id ?? null,
        x: depart?.position_x_pct ?? null,
        y: depart?.position_y_pct ?? null,
      },
      total: steps,
      faces,
      mode,
      saisieId,
      resolved,
      markers,
      relance,
      caseTirePeripetie,
      actorType,
      actorId,
    });
  } else {
    arrival = await applyArrivalTx(tx, {
      gameId,
      teamId: beneficiaryTeamId,
      marker: target.marker,
      game,
      settings,
      resolved,
      actorType,
      actorId,
      markers,
      fromMarkerId: depart?.position_marker_id ?? null,
    });
  }
  events.push(...arrival.events);
  // Cordée : le partenaire déjà passé rattrape la différence (sans jet supplémentaire).
  if (cordee && cordee.partnerCatchUp > 0) {
    // Position courante (lecture verrouillée) : le partenaire a pu jeter et commiter depuis
    // l'instantané de `loadTeams`.
    const partner = await tx.queryOne(
      `SELECT id, position_marker_id, last_dice_round_number, last_move_round_number
         FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE`,
      [cordee.partnerTeamId, gameId],
    );
    if (partner && !isAtCamp(partner, markers)) {
      const dest = targetMarkerAfterDice(
        markers,
        partner,
        cordee.partnerCatchUp,
        resolveBoardPathStartIndex(game),
      );
      if (dest?.marker) {
        await applyTeamMoveTx(tx, { gameId, teamId: partner.id, markerId: dest.marker.id });
        events.push(
          await insertGameEvent(tx, {
            gameId,
            teamId: Number(partner.id),
            actorType,
            actorId,
            eventType: 'move',
            payload: {
              markerId: Number(dest.marker.id),
              markerLabel: dest.marker.label || null,
              index: dest.index,
              xp: Number(dest.marker.x_pct),
              yp: Number(dest.marker.y_pct),
              cordee: true,
            },
          }),
        );
        const partnerArrival = await applyArrivalTx(tx, {
          gameId,
          teamId: Number(partner.id),
          marker: dest.marker,
          game,
          settings,
          resolved,
          actorType,
          actorId,
          markers,
        });
        events.push(...partnerArrival.events);
      }
    }
  }
  if (saisieId) {
    await tx.execute(
      "UPDATE gl_game_des_saisies SET statut = 'appliquee', appliquee_at = NOW(), beneficiaire_team_id = ? WHERE id = ?",
      [beneficiaryTeamId, saisieId],
    );
  }
  return {
    beneficiaryTeamId,
    target: { markerId: Number(target.marker.id), index: target.index },
    total: steps,
    arrival: arrival.summary,
    events,
  };
}

/** Saisie physique en attente de validation du prof (surface tablette). */
async function creerSaisieTx(tx, { gameId, roundNumber, teamId, faces, actorId }) {
  const total = faces.reduce((s, f) => s + Number(f), 0);
  const insert = await tx.execute(
    `INSERT INTO gl_game_des_saisies (game_id, round_number, team_id, mode, faces_json, total, statut, saisie_par_type, saisie_par_id, created_at)
     VALUES (?, ?, ?, 'physique', ?, ?, 'en_attente', 'player', ?, NOW())`,
    [gameId, roundNumber, teamId, JSON.stringify(faces), total, String(actorId)],
  );
  const evt = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: 'team',
    actorId: String(actorId),
    eventType: 'des_saisie_attente',
    payload: { saisieId: Number(insert.insertId), faces, total, roundNumber },
  });
  // File unique du prof (lot 2) : une ligne « dés à valider ».
  await require('./glDemandes').creerDemandeTx(tx, {
    gameId,
    roundNumber,
    teamId,
    kind: 'des_a_valider',
    refId: Number(insert.insertId),
    payload: { faces, total },
  });
  return { saisieId: Number(insert.insertId), total, event: evt };
}

async function validerSaisieTx(tx, { gameId, saisieId, actorId, settings, decision }) {
  await verrouillerTourTx(tx, gameId);
  const row = await tx.queryOne(
    'SELECT * FROM gl_game_des_saisies WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
    [saisieId, gameId],
  );
  if (!row) throw fail('SAISIE_NOT_FOUND', 404);
  if (String(row.statut) !== 'en_attente') throw fail('SAISIE_NOT_PENDING', 409);
  await require('./glDemandes').resoudreDemandeTx(tx, {
    gameId,
    kind: 'des_a_valider',
    refId: Number(saisieId),
  });
  if (decision === 'refuser') {
    await tx.execute(
      "UPDATE gl_game_des_saisies SET statut = 'refusee', validee_par_id = ? WHERE id = ?",
      [String(actorId), saisieId],
    );
    const evt = await insertGameEvent(tx, {
      gameId,
      teamId: Number(row.team_id),
      actorType: 'mj',
      actorId: String(actorId),
      eventType: 'des_saisie_refusee',
      payload: { saisieId },
    });
    return { refused: true, events: [evt] };
  }
  await tx.execute('UPDATE gl_game_des_saisies SET validee_par_id = ? WHERE id = ?', [
    String(actorId),
    saisieId,
  ]);
  const faces = parseJsonColumn(row.faces_json, []);
  return appliquerJetTx(tx, {
    gameId,
    roundNumber: Number(row.round_number),
    teamId: Number(row.team_id),
    mode: 'physique',
    faces,
    total: Number(row.total),
    saisieId,
    actorType: 'mj',
    actorId: String(actorId),
    settings,
  });
}

// ---------------------------------------------------------------------
// Question de case (règles § 4) : juste → une case de plus, trois sous le voile, et une sonde
// ---------------------------------------------------------------------

/** Cases gagnées par une bonne réponse à une question de case. */
const CASES_BONNE_REPONSE = 1;
/** Sous le voile, le savoir aide d'abord ceux qui sont derrière. */
const CASES_BONNE_REPONSE_SOUS_VOILE = 3;

/**
 * Bonne réponse à une question de case (décisions 17 et 37, 24/11/2026) :
 * - l'équipe avance d'**une case**, de **trois si elle est sous le voile** au moment de la
 *   réponse (`glChasse.isSousVoile`, le voile que montre la projection) ; au camp, on s'arrête
 *   au camp. Le dé n'est **plus réarmé** : le savoir sert à jouer, il ne paie pas en mouvement ;
 * - la case d'arrivée du bonus s'applique, **sauf une case question** (jamais deux questions
 *   de suite : une seule question par arrivée de jet) ;
 * - elle reçoit **une sonde** (`gl_game_tenir_effets.kind = 'sonde'`, pour l'équipe et le
 *   tour) : sondes restantes = effets `sonde` du tour − empreintes de sonde du tour
 *   (`glChasse.sondesRestantes`). Aucun stock : rien n'en reste à la clôture du tour.
 *
 * L'évènement garde son nom, `relance_bonus`, avec `cases` (1 ou 3), `sousVoile`, `relance:
 * false` et, sous le voile, `sortDuVoile`. L'effet `relance_case` n'est plus jamais écrit ;
 * `tenir_relances_max_par_tour` reste au registre des réglages, sans usage ici.
 *
 * Coup de main (`DEC-192`, `lib/glCoupDeMain.js`) : `cases` impose le nombre de cases (1, même
 * sous le voile), `sonde: false` n'écrit aucune sonde, `evenement` remplace `relance_bonus`.
 * @returns {Promise<{ applied: boolean, bonus?: { cases: number, sousVoile: boolean,
 *   relance: false }, sondesRestantes?: number, target?: object, arrival?: object,
 *   events: Array }>}
 */
async function bonneReponseDeCaseTx(
  tx,
  {
    gameId,
    teamId,
    roundNumber,
    actorType,
    actorId,
    settings,
    cases: casesImposees = null,
    sonde = true,
    evenement = null,
  },
) {
  const game = await loadGameRow(tx, gameId);
  const resolved = resolveTenirSettings(settings, game);
  if (!resolved.questions_de_case) return { applied: false, events: [] };
  const markers = await loadPathMarkers(tx, game.chapter_id);
  await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE', [
    teamId,
    gameId,
  ]);
  const team = await tx.queryOne(
    'SELECT id, type, position_marker_id FROM gl_teams WHERE id = ? LIMIT 1',
    [teamId],
  );
  if (!team || !markers.length || isAtCamp(team, markers)) return { applied: false, events: [] };
  const chasse = require('./glChasse');
  // « Sous le voile » s'apprécie au moment de la réponse, avant le bonus.
  const sousVoile = await chasse.isSousVoile(tx, gameId, team);
  const cases = casesImposees ?? (sousVoile ? CASES_BONNE_REPONSE_SOUS_VOILE : CASES_BONNE_REPONSE);
  const target = targetMarkerAfterPathSteps(markers, team, cases, resolveBoardPathStartIndex(game));
  if (!target?.marker) return { applied: false, events: [] };
  const events = [];
  await applyTeamMoveTx(tx, { gameId, teamId, markerId: target.marker.id });
  const sortDuVoile =
    sousVoile &&
    !(await chasse.isSousVoile(tx, gameId, { ...team, position_marker_id: target.marker.id }));
  // La sonde : un droit pour l'équipe et le tour, sans stock (hors tour, rien ne s'écrit).
  const round = Number(roundNumber) || 0;
  if (round && sonde) {
    await tx.execute(
      'INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [
        gameId,
        round,
        chasse.KIND_SONDE,
        teamId,
        JSON.stringify({ markerId: Number(target.marker.id) }),
      ],
    );
  }
  const bonus = { cases, sousVoile, relance: false };
  events.push(
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType,
      actorId,
      eventType: evenement?.eventType || 'relance_bonus',
      payload: {
        ...(evenement?.payload || {}),
        roundNumber,
        markerId: Number(target.marker.id),
        ...bonus,
        ...(sousVoile ? { sortDuVoile } : {}),
        sonde: round > 0 && sonde,
      },
    }),
  );
  events.push(
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType,
      actorId,
      eventType: 'move',
      payload: {
        markerId: Number(target.marker.id),
        markerLabel: target.marker.label || null,
        index: target.index,
        xp: Number(target.marker.x_pct),
        yp: Number(target.marker.y_pct),
        bonus: true,
      },
    }),
  );
  const arrival = await applyArrivalTx(tx, {
    gameId,
    teamId,
    marker: target.marker,
    game,
    settings,
    resolved,
    actorType,
    actorId,
    markers,
    sansQuestion: true,
  });
  events.push(...arrival.events);
  const sondes = await chasse.sondesRestantes(tx, { gameId, roundNumber: round, teamId });
  return {
    applied: true,
    bonus,
    sondesRestantes: sondes.restantes,
    target: { markerId: Number(target.marker.id), index: target.index },
    arrival: arrival.summary,
    events,
  };
}

// ---------------------------------------------------------------------
// Team Spirit et Lumière (spec § 11)
// ---------------------------------------------------------------------

async function enregistrerTeamSpiritTx(tx, { gameId, roundNumber, bilans, actorId, settings }) {
  // Deux enregistrements simultanés du même bilan : sans verrou pris avant la première lecture,
  // le second relisait l'ancien nombre de cartes (instantané REPEATABLE READ) et comptait deux
  // fois la Lumière (palier franchi à tort). Doit rester la première requête de la transaction.
  await tx.queryOne('SELECT id FROM gl_games WHERE id = ? LIMIT 1 FOR UPDATE', [gameId]);
  const game = await loadGameRow(tx, gameId);
  const resolved = resolveTenirSettings(settings, game);
  const events = [];
  let somme = 0;
  const publicRows = [];
  // Le moment Lumière (lot cartes-1, `DEC-158`) se joue au premier enregistrement du bilan de la
  // séance : un second enregistrement (une correction) ne le rejoue pas.
  const dejaSaisi = await tx.queryOne(
    'SELECT 1 AS ok FROM gl_game_team_spirit WHERE game_id = ? AND round_number = ? LIMIT 1',
    [gameId, roundNumber],
  );
  for (const b of bilans) {
    const teamId = Number(b.teamId);
    const cartes = Number(b.cartesGardees);
    if (!Number.isInteger(cartes) || cartes < 0 || cartes > 6) throw fail('CARTES_INVALIDES', 400);
    const team = await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
      teamId,
      gameId,
    ]);
    if (!team) throw fail('TEAM_NOT_FOUND', 404);
    const existing = await tx.queryOne(
      'SELECT cartes_gardees, lumiere_comptee FROM gl_game_team_spirit WHERE game_id = ? AND round_number = ? AND team_id = ? LIMIT 1',
      [gameId, roundNumber, teamId],
    );
    // M17 : la Lumière compte chaque carte une seule fois par séance et par équipe — un bilan
    // baissé puis remonté n'ajoute rien de plus que ce qui a déjà été compté.
    const dejaComptee = existing
      ? Math.max(Number(existing.lumiere_comptee) || 0, Number(existing.cartes_gardees) || 0)
      : 0;
    await tx.execute(
      `INSERT INTO gl_game_team_spirit (game_id, round_number, team_id, cartes_gardees, lumiere_comptee, cartes_json, note, saisi_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE cartes_gardees = VALUES(cartes_gardees), lumiere_comptee = VALUES(lumiere_comptee),
         cartes_json = VALUES(cartes_json), note = VALUES(note), saisi_at = NOW()`,
      [
        gameId,
        roundNumber,
        teamId,
        cartes,
        Math.max(dejaComptee, cartes),
        Array.isArray(b.cartes) ? JSON.stringify(b.cartes) : null,
        b.note ? String(b.note).slice(0, 160) : null,
      ],
    );
    somme += Math.max(0, cartes - dejaComptee);
    publicRows.push({ teamId, cartesGardees: cartes });
  }
  events.push(
    await insertGameEvent(tx, {
      gameId,
      actorType: 'mj',
      actorId: String(actorId),
      eventType: 'team_spirit',
      // La note est réservée au prof : payload privé, cartes publiques.
      payload: {
        roundNumber,
        bilans: publicRows,
        notes: bilans.map((b) => ({ teamId: Number(b.teamId), note: b.note || null })),
        private: true,
        publicKeys: ['roundNumber', 'bilans'],
      },
    }),
  );
  // Le moment Lumière à la projection (`DEC-158`) : le total de la classe, sans détail par équipe
  // (jamais le nombre d'une équipe, jamais une carte retirée).
  if (!dejaSaisi) {
    events.push(
      await insertGameEvent(tx, {
        gameId,
        actorType: 'mj',
        actorId: String(actorId),
        eventType: 'lumiere_bilan',
        payload: {
          cartesGardees: publicRows.reduce((n, r) => n + r.cartesGardees, 0),
          seance: roundNumber,
        },
      }),
    );
  }
  // Ensemble unifié (M17) : la jauge ne descend jamais — un bilan revu à la baisse ne retire rien.
  const lumiere =
    somme > 0
      ? await ajouterLumiereTx(tx, {
          gameId,
          n: somme,
          resolved,
          roundNumber,
          source: 'team_spirit',
        })
      : null;
  if (lumiere) events.push(...lumiere.events);
  return { bilans: publicRows, lumiere: lumiere ? lumiere.etat : null, events };
}

/** Source d'un ajout de Lumière venu d'un défi de la Trame réussi en mode équipe. */
const LUMIERE_SOURCE_TRAME = 'defi_trame';

/**
 * Ensemble unifié (M17) — la Lumière, version simple : une jauge par partie qui ne descend
 * jamais. Chaque carte Team Spirit gardée ajoute 1, l'erreur d'Olu corrigée ajoute 1, une
 * réussite de défi de la Trame en mode équipe ajoute 10. À chaque palier
 * (`tenir_lumiere_palier`, 100), le voile recule d'office de `tenir_recul_lumiere` (5) cases et
 * la jauge repart à 0 (décision 2 du 19/11) : un seul palier par ajout, quel que soit le
 * dépassement, et le dépassement n'est pas gardé. Aucun choix à enregistrer.
 *
 * **La Trame apporte un palier par chapitre au plus** (décision 7 du 19/11) : dans une partie,
 * le total venu de la source `defi_trame` est plafonné à `tenir_lumiere_palier`, compté dans
 * `gl_game_lumiere.trame_total` (migration 398), lu et écrit sous le même verrou que `total`.
 * Au plafond, l'ajout rend `null` : le défi réussi garde tout le reste (première réussite, page,
 * piste), sans Lumière. Les cartes Team Spirit et l'erreur d'Olu ne sont pas plafonnées. Pas de
 * réglage de plus : le plafond vaut le palier.
 * @returns {Promise<null|{ etat: object, paliers: number, events: Array }>} `etat.ajout` = ce
 *   qui s'ajoute pour de bon (moins que `n` quand le plafond de la Trame coupe l'ajout)
 */
async function ajouterLumiereTx(
  tx,
  { gameId, n, resolved, roundNumber = null, source = null, actorId = null },
) {
  const demande = Math.trunc(Number(n) || 0);
  if (!resolved?.lumiere || demande <= 0) return null;
  const row = await tx.queryOne(
    'SELECT total, trame_total, paliers_json FROM gl_game_lumiere WHERE game_id = ? LIMIT 1 FOR UPDATE',
    [gameId],
  );
  const palier = Math.max(1, Number(resolved.lumiere_palier) || 100);
  const recul = Math.max(0, Number(resolved.recul_lumiere) || 5);
  let trameTotal = row ? Number(row.trame_total) || 0 : 0;
  let delta = demande;
  if (source === LUMIERE_SOURCE_TRAME) {
    delta = Math.min(demande, Math.max(0, palier - trameTotal));
    if (delta <= 0) return null;
    trameTotal += delta;
  }
  let total = (row ? Number(row.total) || 0 : 0) + delta;
  const historique = parseJsonColumn(row?.paliers_json, []) || [];
  const events = [];
  let atteints = 0;
  // Escalier du chapitre 1 (M8) : avant la séance 4, la jauge n'est pas encore montrée. Les
  // cartes gardées comptent déjà, mais la jauge s'arrête juste sous le palier (le voile ne
  // recule pas avant d'avoir avancé). Rien ne reste en attente : à la séance 4 elle se montre
  // presque pleine, et la première carte gardée la fait déborder.
  if (!moduleOuvert(resolved, 'lumiere')) total = Math.min(total, palier - 1);
  if (total >= palier) {
    total = 0;
    atteints = 1;
    historique.push({ palier, recul, source, at: new Date().toISOString() });
    events.push(
      await insertGameEvent(tx, {
        gameId,
        actorType: 'system',
        eventType: 'lumiere_palier',
        payload: { roundNumber, palier, recul, source },
      }),
    );
    events.push(
      ...((await require('./glVoile').retreatVoileTx(tx, {
        gameId,
        cases: recul,
        reason: 'lumiere',
        actorId,
        oluId: 'olu-38',
      })) || []),
    );
  }
  await tx.execute(
    `INSERT INTO gl_game_lumiere (game_id, total, trame_total, paliers_json, updated_at)
     VALUES (?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE total = VALUES(total), trame_total = VALUES(trame_total),
       paliers_json = VALUES(paliers_json), updated_at = NOW()`,
    [gameId, total, trameTotal, JSON.stringify(historique)],
  );
  return { etat: { total, palier, ajout: delta, paliers: atteints }, paliers: atteints, events };
}

async function loadLumiere(db, gameId, resolved = null) {
  const row = await db.queryOne(
    'SELECT total, paliers_json FROM gl_game_lumiere WHERE game_id = ? LIMIT 1',
    [gameId],
  );
  return {
    total: row ? Number(row.total) || 0 : 0,
    paliers: parseJsonColumn(row?.paliers_json, []) || [],
    ...(resolved
      ? {
          // Montrée seulement une fois ouverte par l'escalier du chapitre 1 (séance 4).
          active: resolved.lumiere === true && moduleOuvert(resolved, 'lumiere'),
          palier: Math.max(1, Number(resolved.lumiere_palier) || 100),
        }
      : {}),
  };
}

// ---------------------------------------------------------------------
// Olu : correction de l'erreur du jour
// ---------------------------------------------------------------------

async function oluCorrigeTx(tx, { gameId, roundNumber, teamId, actorId, settings }) {
  await verrouillerTourTx(tx, gameId);
  const row = await tx.queryOne(
    'SELECT olu_erreur_json, olu_corrige_team_id FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1 FOR UPDATE',
    [gameId, roundNumber],
  );
  if (!row || !row.olu_erreur_json) throw fail('PAS_D_ERREUR', 409);
  if (row.olu_corrige_team_id != null) throw fail('DEJA_CORRIGE', 409);
  // Audit du 30/11, M17 : l'équipe désignée doit appartenir à la partie.
  const team = await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
    teamId,
    gameId,
  ]);
  if (!team) throw fail('TEAM_NOT_FOUND', 404);
  const olu = parseJsonColumn(row.olu_erreur_json, {});
  await tx.execute(
    'UPDATE gl_game_rounds SET olu_corrige_team_id = ? WHERE game_id = ? AND round_number = ?',
    [teamId, gameId, roundNumber],
  );
  const events = [
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType: 'mj',
      actorId: String(actorId),
      eventType: 'olu_corrige',
      payload: { roundNumber, id: olu.id, correction: olu.correction, teamId },
    }),
  ];
  const game = await loadGameRow(tx, gameId);
  const resolved = resolveTenirSettings(settings, game);
  const lumiere = await ajouterLumiereTx(tx, {
    gameId,
    n: 1,
    resolved,
    roundNumber,
    source: 'olu_corrige',
    actorId,
  });
  if (lumiere) events.push(...lumiere.events);
  return { events };
}

module.exports = {
  PHASES,
  loadRoundRow,
  loadRoundView,
  loadAbsences,
  listEffets,
  listDesEnAttente,
  isFouilleFenetreOuverte,
  loadPathMarkers,
  loadTeams,
  loadGameRow,
  isAtCamp,
  ordreInverseDuPlateau,
  equipeLaPlusEnRetard,
  ouvrirTourTx,
  changerPhaseTx,
  equipeSuivanteTx,
  assurerEquipeActiveTx,
  setAbsencesTx,
  setOperateurTx,
  setFouilleFenetreTx,
  assertActionOuverte,
  applyArrivalTx,
  arriveeAuCampTx,
  questionsDeCaseActives,
  appliquerJetTx,
  creerSaisieTx,
  validerSaisieTx,
  bonneReponseDeCaseTx,
  caseTirePeripetie,
  tirerErreurDuJour,
  enregistrerDernierJetTx,
  lireDerniersJets,
  dernierJetDuTour,
  marquerGesteSuivantTx,
  gesteDEquipeTx,
  solderAttentesDeSeanceTx,
  questionDeCaseDue,
  caseSansQuestion,
  solderQuestionDeCaseTx,
  prendreQuestionDeCaseTx,
  assertRepondreOuvert,
  REFUS_REPONDRE,
  poseeSansJouerLaCase,
  rendreRelancesNonRejoueesTx,
  enregistrerTeamSpiritTx,
  ajouterLumiereTx,
  loadLumiere,
  oluCorrigeTx,
  pageDeRouteForRound,
  resolveDesMode,
  poserUnDeTx,
  effacerUnDeTx,
  unDeEnAttente,
  desPourJet,
};
