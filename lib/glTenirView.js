'use strict';

/**
 * Vue « tenir » d'une partie pour `readGameState` / `GET /api/gl/games/:id/tenir` :
 * réglages résolus, profil, surface, état, tour courant, permissions de l'acteur, et
 * filtrage des bourses selon le spectateur (spec § 8 : un élève voit sa bourse et celles de
 * son équipe, jamais celles des autres équipes ; le prof voit tout ; une projection ne reçoit
 * aucune bourse). Ensemble unifié (M1) : une seule monnaie — l'état d'une partie « Tenir » ne
 * sert plus aucun cœur, à personne (`sansCoeurs`).
 */

const {
  isTenirGame,
  resolveTenirSettings,
  resolveSurface,
  resolveDesMode,
  loadOrCreateTenirState,
  loadTenirState,
  defaultTenirState,
  listRetraitsOuverts,
  resolveTenirPermissions,
} = require('./glTenir');
const { listReserves, loadReserve } = require('./glBourses');
const { signalerBoursePleineSiBesoin } = require('./glTenirOlu');

/**
 * Spectateur d'une lecture d'état : `{ kind: 'mj'|'player'|'team'|'projection', playerId }`.
 * Dérivé de `req.glAuth` par `viewerFromAuth`. `team` = tablette d'équipe (session ouverte par
 * le lien de classe, lot 2) : elle voit ce que voit un membre de SON équipe, sans retrait ; hors
 * tour, elle ne reçoit aucune bourse.
 */
function viewerFromAuth(auth) {
  if (!auth) return { kind: 'projection', playerId: null };
  // Plusieurs appareils par équipe (M13) : le porteur dit à l'écran si la main est la sienne.
  const porteur = require('./glEquipeEtat').porteurDeLAuth(auth);
  if (auth.actor?.kind === 'team') {
    return { kind: 'team', playerId: null, teamId: Number(auth.actor.teamId), porteur };
  }
  if (auth.userType === 'gl_guest')
    return { kind: 'projection', playerId: null, projection: auth.projection || null };
  if (auth.userType === 'gl_admin') return { kind: 'mj', playerId: null };
  if (auth.userType === 'gl_player')
    return { kind: 'player', playerId: Number(auth.userId) || null, porteur };
  return { kind: 'projection', playerId: null, projection: auth.projection || null };
}

/** Un tour est-il ouvert (phase posée, non close) ? */
function isTourOuvert(round) {
  return !!round?.phase && round.phase !== 'clos';
}

/**
 * Une seule monnaie (M1) : retire les cœurs (`healthPoints`, `health`) de l'état d'une partie
 * « Tenir », pour tous les spectateurs, prof compris. La colonne reste en base (jeu classique,
 * historique) ; elle n'est plus lue en « Tenir ». Copies : l'état d'origine n'est pas touché.
 */
function sansCoeurs(state) {
  if (!state) return state;
  const out = { ...state };
  if (Array.isArray(state.roster)) {
    out.roster = state.roster.map((r) => {
      const { healthPoints, ...rest } = r; // eslint-disable-line no-unused-vars
      return rest;
    });
  }
  if (state.vitality?.byPlayerId) {
    const byPlayerId = {};
    for (const [pid, value] of Object.entries(state.vitality.byPlayerId)) {
      const { health, ...rest } = value || {}; // eslint-disable-line no-unused-vars
      byPlayerId[pid] = rest;
    }
    out.vitality = { ...state.vitality, byPlayerId };
  }
  return out;
}

/**
 * Retire des `roster` / `vitality.byPlayerId` les bourses que le spectateur ne doit pas voir.
 * Mutations sur des copies : l'état d'origine n'est pas touché.
 */
function filterBoursesForViewer(state, viewer, { tenirGame = false } = {}) {
  if (!state || !viewer) return state;
  if (tenirGame) state = sansCoeurs(state);
  if (viewer.kind === 'mj') return state;
  const roster = Array.isArray(state.roster) ? state.roster : [];
  let allowed = null;
  // Tablette d'équipe : les bourses de son équipe dans toutes les phases, tour clos compris
  // (DEC-128 : à « Tour terminé », les pastilles gardent leurs gemmes) ; jamais celles d'une
  // autre équipe (le roster servi ne porte que son effectif, plus bas).
  if (viewer.kind === 'team' && viewer.teamId != null) {
    allowed = new Set(
      roster
        .filter((r) => Number(r.teamId) === Number(viewer.teamId))
        .map((r) => Number(r.playerId)),
    );
  }
  if (viewer.kind === 'player' && viewer.playerId != null) {
    const self = roster.find((r) => Number(r.playerId) === Number(viewer.playerId));
    const teamId = self?.teamId != null ? Number(self.teamId) : null;
    allowed = new Set(
      roster
        .filter((r) => teamId != null && Number(r.teamId) === teamId)
        .map((r) => Number(r.playerId)),
    );
    allowed.add(Number(viewer.playerId));
  }
  // Hors mode tenir, les soldes restaient publics : on ne change le comportement que des
  // parties « tenir » (projection : jamais de bourse, quel que soit le mode).
  if (viewer.kind === 'player' && !tenirGame) return state;
  const keep = (playerId) => allowed != null && allowed.has(Number(playerId));
  // Une tablette d'équipe s'ouvre avec le seul code de la classe : elle ne reçoit que
  // l'effectif de SON équipe, jamais les noms du reste de la classe.
  const visibles =
    viewer.kind === 'team'
      ? roster.filter((r) => Number(r.teamId) === Number(viewer.teamId))
      : roster;
  const nextRoster = visibles.map((r) => {
    if (keep(r.playerId)) return r;
    const { healthPoints, powerPoints, ...rest } = r; // eslint-disable-line no-unused-vars
    return rest;
  });
  let vitality = state.vitality;
  if (vitality && vitality.byPlayerId) {
    const byPlayerId = {};
    for (const [pid, value] of Object.entries(vitality.byPlayerId)) {
      if (keep(pid)) byPlayerId[pid] = value;
    }
    vitality = { ...vitality, byPlayerId };
  }
  return { ...state, roster: nextRoster, vitality };
}

/**
 * Bloc `tenir` servi dans l'état de partie.
 * @param {object} db `{ queryOne, queryAll, execute }`
 * @param {object} input `{ game, settings, viewer, teamOfViewer }`
 */
async function buildTenirBlock(db, { game, settings, viewer, teamOfViewer = null }) {
  const enabled = isTenirGame(settings, game);
  if (!enabled) {
    return {
      enabled: false,
      profil: game?.tenir_profil || null,
      surface: null,
      settings: null,
      state: null,
      round: null,
      permissions: null,
    };
  }
  const resolved = resolveTenirSettings(settings, game);
  const surface = resolveSurface(game, settings);
  resolved.surface = surface;
  resolved.des_mode_effectif = resolveDesMode(resolved);
  // Un brouillon consulté ne crée pas son état (écrit au passage en cours ou au premier
  // geste) ; une partie en cours sans état (reprise, base migrée) le reçoit une seule fois.
  const state =
    String(game.status) === 'live'
      ? await loadOrCreateTenirState(db, Number(game.id))
      : (await loadTenirState(db, Number(game.id))) || defaultTenirState();
  let round = await loadRoundView(db, game);
  const retraits = await listRetraitsOuverts(db, Number(game.id));
  const viewerPlayerId = viewer?.playerId != null ? Number(viewer.playerId) : null;
  const enRetrait = viewerPlayerId != null && retraits.some((r) => r.playerId === viewerPlayerId);
  // Une tablette d'équipe a les droits d'un membre (jamais « en retrait » : le retrait reste
  // individuel), pour son équipe ; hors tour elle ne fait que lire.
  const tablette = viewer?.kind === 'team';
  if (tablette && teamOfViewer == null) teamOfViewer = viewer.teamId ?? null;
  const tabletteHorsTour = tablette && !isTourOuvert(round);
  // M13 : un élève absent du tour ou en retrait, avec son compte, regarde sans jouer.
  const spectateur =
    viewer?.kind === 'player' &&
    viewerPlayerId != null &&
    isTourOuvert(round) &&
    (await require('./glEquipeEtat').estSpectateur(db, {
      gameId: Number(game.id),
      playerId: viewerPlayerId,
      roundNumber: Number(round?.number) || 0,
    }));
  const actorKind =
    viewer?.kind === 'mj'
      ? 'mj'
      : viewer?.kind === 'player' || (tablette && !tabletteHorsTour)
        ? 'player'
        : 'projection';
  const permissions = resolveTenirPermissions({
    surface,
    phase: round?.phase || null,
    actorKind,
    isMember: true,
    isActiveTeam:
      teamOfViewer != null && round?.equipeActiveId != null
        ? Number(round.equipeActiveId) === Number(teamOfViewer)
        : false,
    // La vue du tour ne porte pas de drapeau global : la fenêtre se lit dans ses effets, pour
    // l'équipe de celui qui regarde (fenêtre de tous, ou de cette équipe seulement).
    fouilleFenetreOuverte:
      !!round &&
      require('./glTour').isFouilleFenetreOuverte(round.effets || [], teamOfViewer ?? null),
    enRetrait,
    spectateur,
    settings: resolved,
  });
  // Le motif de retrait n'est vu que du prof ; l'élève concerné sait seulement qu'il est en retrait.
  const retraitsVisibles =
    actorKind === 'mj'
      ? retraits
      : actorKind === 'player' && enRetrait
        ? [{ playerId: viewerPlayerId, motif: null, entreeAt: null }]
        : [];
  // Plume du chapardeur : l'élève concerné et le prof seulement (spec § 13).
  const nid = state?.nid || null;
  const plume =
    !!nid &&
    (actorKind === 'mj' || (viewerPlayerId != null && Number(nid.playerId) === viewerPlayerId));
  const publicState = state
    ? {
        voilePosition: state.voilePosition,
        voileLastRollRound: state.voileLastRollRound,
        carnetCompletAt: state.carnetCompletAt,
        premiereArriveeTeamId: state.premiereArriveeTeamId,
        kraa: state.kraa,
        ...(actorKind === 'mj' ? { chapardeurRound: state.chapardeurRound, nid } : {}),
      }
    : null;
  // Qui fouille et qui manque : le prof seul (ce sont des identifiants d'élèves). Les autres
  // écrans, projection comprise, n'ont que le nombre d'absents, comme `GET …/tenir/tour`.
  if (round && actorKind !== 'mj') {
    round = {
      ...round,
      ...(round.operateurs ? { operateurs: null } : {}),
      ...(Array.isArray(round.absences) ? { absences: round.absences.length } : {}),
    };
  }
  // E4 : réserves de la caravane — toutes pour le prof, celle de son équipe pour l'élève,
  // aucune en projection (privées comme les bourses).
  let reserves = [];
  if (actorKind === 'mj') reserves = await listReserves(db, Number(game.id));
  else if (actorKind === 'player' && teamOfViewer != null) {
    reserves = [await loadReserve(db, Number(game.id), Number(teamOfViewer))];
  }
  // M1 : la réserve est en gemmes ; les anciens cœurs en réserve ne sont plus servis.
  reserves = reserves.map((r) => ({ teamId: r.teamId, power: r.power }));
  // E5 : Olu signale les bourses pleines à l'écran d'équipe, une fois par séance.
  if (
    actorKind === 'player' &&
    teamOfViewer != null &&
    round?.number > 0 &&
    round.phase &&
    round.phase !== 'clos'
  ) {
    try {
      const team = await db.queryOne('SELECT id, type FROM gl_teams WHERE id = ? LIMIT 1', [
        teamOfViewer,
      ]);
      const evt = team
        ? await signalerBoursePleineSiBesoin(db, {
            gameId: Number(game.id),
            teamId: Number(team.id),
            roundNumber: Number(round.number),
            resolved,
          })
        : null;
      if (evt) require('./realtime').emitGlGameEvent(Number(game.id), evt);
    } catch (err) {
      if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
    }
  }
  return {
    enabled: true,
    profil: resolved.profil,
    surface,
    settings: resolved,
    state: publicState,
    round,
    // Escalier du chapitre 1 (M8) : la séance atteinte, ce qui est ouvert, ce qui vient — `null`
    // quand la partie ne le monte pas. Même vue pour le prof, les élèves et la projection.
    escalier: require('./glEscalier').vueEscalier(resolved),
    // Sabliers (équipe active, phase) : même vue pour le prof, les élèves et la projection.
    sablier: require('./glSablier').buildSablierView({ resolved, surface, round }),
    permissions,
    retraits: retraitsVisibles,
    enRetrait,
    spectateur,
    plume,
    reserves,
    // Plusieurs appareils par équipe (M13) : la version d'état à renvoyer avec le prochain
    // geste, la main (« Lina répond… »), les appareils qui demandent à rejoindre l'équipe.
    // Servi aux membres et aux tablettes de l'équipe seulement ; le prof reçoit le compte des
    // demandes en attente sur la partie.
    ...(await blocEquipe(db, { game, viewer, teamOfViewer, actorKind })),
    // Tablette d'équipe : hors tour, elle lit sans geste (ses bourses restent servies, DEC-128).
    // Elle ne fait que les gestes d'équipe : le Marché et le Seuil passent par le compte de
    // chacun (M13).
    ...(tablette
      ? { tablette: { teamId: Number(viewer.teamId), horsTour: tabletteHorsTour } }
      : {}),
  };
}

/** Bloc `equipe` (appareil d'une équipe) ou compte des demandes d'appareil (prof). */
async function blocEquipe(db, { game, viewer, teamOfViewer, actorKind }) {
  const gameId = Number(game.id);
  const { listTeamSessionRequests } = require('./glGuestToken');
  try {
    if (actorKind === 'mj') {
      return { appareilsEnAttente: (await listTeamSessionRequests(db, gameId)).length };
    }
    if (teamOfViewer == null || !['player', 'team'].includes(viewer?.kind)) return {};
    const equipe = await require('./glEquipeEtat').vueEquipe(db, {
      gameId,
      teamId: Number(teamOfViewer),
      porteur: viewer.porteur || null,
    });
    if (!equipe) return {};
    const demandes = await listTeamSessionRequests(db, gameId, { teamId: Number(teamOfViewer) });
    return {
      equipe: {
        ...equipe,
        appareils: demandes.map((d) => ({ id: d.id, resteSecondes: d.resteSecondes })),
      },
    };
  } catch (err) {
    // Base pas encore migrée (table et colonnes de la migration 371) : l'écran joue sans ce bloc.
    if ([1054, 1146].includes(Number(err?.errno))) return {};
    throw err;
  }
}

/** Tour courant (phase, ordre, équipe active) ; tolère l'absence des colonnes de l'étape 2. */
async function loadRoundView(db, game) {
  const number = Number(game?.current_round_number) || 0;
  if (!number) return { number: 0, phase: null, ordre: [], equipeActiveId: null, ventTeamId: null };
  try {
    const { loadRoundView: loadTourView } = require('./glTour');
    return await loadTourView(db, Number(game.id), number);
  } catch (err) {
    if (err?.code === 'MODULE_NOT_FOUND') {
      return { number, phase: null, ordre: [], equipeActiveId: null, ventTeamId: null };
    }
    throw err;
  }
}

module.exports = {
  viewerFromAuth,
  isTourOuvert,
  filterBoursesForViewer,
  sansCoeurs,
  buildTenirBlock,
  loadRoundView,
};
