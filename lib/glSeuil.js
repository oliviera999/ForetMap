'use strict';

/**
 * « Tenir à deux » v2 — le Seuil (clôture d'une partie, spec § 4 et § 12).
 *
 * `cloreTenirPartieTx` : la caravane porte les retardataires (avance libre au camp, motif
 * fixe), tour courant clos, annonces expirées, retraits clos, nid du chapardeur soldé (M26),
 * Héritages mis en attente, honneurs / sceaux / titres / badges (étape 4, `lib/glHonneurs.js` si présent),
 * événement `seuil_clos`. Appelée une seule fois (garde sur l'événement).
 */

const { insertGameEvent } = require('./glGameEvents');
const { applyTeamMoveTx } = require('./gl/gamesRuntime');
const { teamPathIndex } = require('./shared/glBoardPathCore');
const { loadPathMarkers, loadTeams, loadGameRow } = require('./glTour');
const { expireAnnoncesForClassTx } = require('./glMarketPlace');
const { loadOrCreateTenirState } = require('./glTenir');

const MOTIF_CARAVANE = 'La caravane porte les retardataires';

async function dejaClose(db, gameId) {
  const row = await db.queryOne(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'seuil_clos' LIMIT 1",
    [gameId],
  );
  return !!row;
}

async function cloreTenirPartieTx(tx, { gameId, actorId, settings }) {
  const game = await loadGameRow(tx, gameId);
  if (!game) return { closed: false, events: [] };
  if (await dejaClose(tx, gameId)) return { closed: false, alreadyClosed: true, events: [] };
  const events = [];
  // Une arrivée restée en suspens (Relance non lancée) s'applique avant que la caravane
  // ne déplace les équipes. Sans cela, le pion quitte la case, la confirmation ultérieure
  // la juge caduque, et l'effet (cœurs, gemmes) n'est jamais écrit.
  const confirmees = await require('./glArriveeSuspendue').confirmerArriveesTx(tx, {
    gameId,
    settings,
    actorType: 'mj',
    actorId: String(actorId),
    motif: 'seuil',
  });
  events.push(...confirmees.events);
  // Garde-fou 11 (lot 2) : au Seuil, plus rien n'attend le prof — sorts non appliqués rendus,
  // demandes fermées (les propositions à relire restent dans leur panneau).
  events.push(
    ...(await require('./glTour').solderAttentesDeSeanceTx(tx, {
      gameId,
      motif: 'seuil',
      tout: true,
    })),
  );
  // Coup de main encore proposé : « Non merci » d'office (`DEC-192`).
  events.push(
    ...(await require('./glCoupDeMain').refuserEnAttenteTx(tx, {
      gameId,
      roundNumber: Number(game.current_round_number) || 0,
    })),
  );
  // Défi de case (lot 2, § 7) : un défi encore à préparer est annulé, sans effet.
  await require('./glDefisCase').annulerDefisEnCoursTx(tx, { gameId });
  // M3 : l'état « un seul dé au prochain tour » s'efface à la clôture.
  await require('./glTour').effacerUnDeTx(tx, { gameId });
  // M6 : une Cordée lancée pour un tour qui ne viendra pas (ou pas faite) est rendue.
  events.push(
    ...(await require('./glSpellCast').rembourserCordeesIncompletesTx(tx, {
      gameId,
      roundNumber: Math.max(1, Number(game.current_round_number) || 0),
      depuis: true,
    })),
  );
  const markers = await loadPathMarkers(tx, game.chapter_id);
  const teams = await loadTeams(tx, gameId);
  const camp = markers.length ? markers[markers.length - 1] : null;
  const state = await loadOrCreateTenirState(tx, gameId);
  let premiere = state.premiereArriveeTeamId;

  // 1. La caravane porte les retardataires.
  for (const team of teams) {
    if (!camp) break;
    const idx = teamPathIndex(team, markers);
    if (idx != null && idx >= markers.length - 1) continue;
    await applyTeamMoveTx(tx, { gameId, teamId: team.id, markerId: camp.id });
    events.push(
      await insertGameEvent(tx, {
        gameId,
        teamId: team.id,
        actorType: 'mj',
        actorId: String(actorId),
        eventType: 'avance_libre',
        payload: {
          cases: markers.length - 1 - (idx ?? 0),
          motif: MOTIF_CARAVANE,
          caravane: true,
          markerId: Number(camp.id),
        },
      }),
    );
    // Aucune équipe arrivée d'elle-même (`premiere == null`) : pas d'honneur de l'Avant-garde,
    // `computeHonneurs` le déduit de `premiere_arrivee_team_id` resté nul.
  }

  // 2. Tour courant clos.
  const roundNumber = Number(game.current_round_number) || 0;
  if (roundNumber > 0) {
    await tx.execute(
      "UPDATE gl_game_rounds SET phase = 'clos', ended_at = COALESCE(ended_at, NOW()), phase_changed_at = NOW() WHERE game_id = ? AND round_number = ? AND phase <> 'clos'",
      [gameId, roundNumber],
    );
    // Chronométrage : la phase restée ouverte se ferme avec le tour.
    await require('./glRoundPhases').fermerPhasesTx(tx, { gameId, roundNumber });
  }

  // 2 bis. Le prologue (chantier « pages », DEC-167) : au camp, tout ce qui manque, puis la
  // dernière page. Rien si aucun tour n'a été joué.
  await require('./glPrologue').prologueAuSeuilTx(tx, { game });
  // Le récit en planches (lot recit-1) : la partie finit, le moment du camp s'ouvre.
  await require('./glRecit').recitAuCampTx(tx, {
    game,
    resolved: require('./glTenir').resolveTenirSettings(settings, game),
  });

  // 3. Marché : annonces expirées. Les parures ne reviennent plus au comptoir (M19) : une
  // parure achetée reste à l'élève toute l'année, dans sa garde-robe.
  await expireAnnoncesForClassTx(tx, Number(game.class_id));

  // 4. Retraits clos.
  await tx.execute(
    'UPDATE gl_game_retraits SET sortie_at = NOW() WHERE game_id = ? AND sortie_at IS NULL',
    [gameId],
  );

  // 4 (suite). M26 (audit du 03/12, option A) : un nid encore posé revient à l'élève chapardé
  // (plafond respecté, surplus éteint) ; le nid est vidé et la plume disparaît.
  events.push(...(await require('./glChapardeur').solderNidAuSeuilTx(tx, { gameId, settings })));

  // 4 bis. E4 : la réserve de la caravane s'éteint au Seuil, sans transfert (cause `reserve_seuil`).
  {
    const { listReserves, debitReserveTx } = require('./glBourses');
    for (const r of await listReserves(tx, gameId)) {
      if (!r.health && !r.power) continue;
      await debitReserveTx(tx, {
        gameId,
        teamId: r.teamId,
        dh: r.health,
        dg: r.power,
        cause: 'reserve_seuil',
      });
    }
  }

  // 5. Honneurs, sceaux, titres, badges, Héritage (étape 4).
  let honneurs = null;
  try {
    const { attribuerHonneursTx } = require('./glHonneurs');
    honneurs = await attribuerHonneursTx(tx, {
      gameId,
      actorId,
      settings,
      game,
      teams,
      markers,
      premiereArriveeTeamId: premiere,
    });
    events.push(...(honneurs?.events || []));
  } catch (err) {
    if (err?.code !== 'MODULE_NOT_FOUND') throw err;
  }

  events.push(
    await insertGameEvent(tx, {
      gameId,
      actorType: 'mj',
      actorId: String(actorId),
      eventType: 'seuil_clos',
      payload: {
        roundNumber,
        premiereArriveeTeamId: premiere,
        honneurs: honneurs?.honneurs || null,
      },
    }),
  );
  return { closed: true, events, honneurs };
}

module.exports = { MOTIF_CARAVANE, cloreTenirPartieTx, dejaClose };
