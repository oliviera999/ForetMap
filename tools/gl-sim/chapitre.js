'use strict';

/**
 * Un chapitre complet : partie `live`, séances jusqu'au Seuil (les quatre équipes au camp) ou à
 * la séance maximale (le prof clôt : « la caravane porte les retardataires »), semaine de
 * veillée entre deux séances, invariants rejoués après chaque geste, mesures.
 */

const { SimEchec } = require('./client');
const { creerPartie } = require('./partie');
const { jouerSeance } = require('./seance');
const { jouerVeillee } = require('./veillee');
const { mesurerChapitre } = require('./mesures');
const { checkTenirInvariantsFromDb } = require('../../lib/glTenirInvariants');

function compteursVides() {
  return {
    jets: 0,
    jetsRefuses: 0,
    questionsCase: 0,
    questionsCaseJustes: 0,
    coupsDeMain: 0,
    coupsDeMainJustes: 0,
    peripeties: 0,
    fouilles: 0,
    verdicts: {},
    pagesTrouvees: 0,
    pagesReparees: 0,
    lectures: 0,
    tentativesTenue: 0,
    pagesTenues: 0,
    pagesTenuesVeillee: 0,
    pagesOffertes: 0,
    phrasesGardees: 0,
    sorts: { lances: 0, refuses: 0, parCode: {} },
    dons: 0,
    annonces: 0,
    parures: 0,
    etudes: 0,
    pistes: 0,
    actionsVeillee: 0,
    equipesAbsentes: 0,
    invariantsVerifies: 0,
    // Ensemble unifié (M2) : couples équipe × séance où l'équipe pouvait (ou non) fouiller.
    couplesFouille: 0,
    couplesSansFouille: 0,
  };
}

/** Rang de chaque équipe sur le chemin, lu juste avant la clôture (la caravane les porte ensuite). */
async function rangsAvantSeuil(db, partie) {
  const markers = await db.queryAll(
    'SELECT id FROM gl_chapter_markers WHERE chapter_id = (SELECT chapter_id FROM gl_games WHERE id = ?) ORDER BY order_index ASC, id ASC',
    [partie.gameId],
  );
  const rang = new Map(markers.map((m, i) => [Number(m.id), i]));
  const teams = await db.queryAll(
    'SELECT id, type, position_marker_id FROM gl_teams WHERE game_id = ?',
    [partie.gameId],
  );
  return teams.map((t) => ({
    teamId: Number(t.id),
    type: String(t.type),
    rang: rang.has(Number(t.position_marker_id)) ? rang.get(Number(t.position_marker_id)) : 0,
  }));
}

/**
 * Pot de chaque équipe à l'ouverture d'une séance : gemmes de ses membres + sa réserve de la
 * caravane (ensemble unifié, PR 4 : ce qu'une équipe a en poche pour un sort).
 */
async function potsDesEquipes(db, partie) {
  const rows = await db.queryAll(
    `SELECT t.id, t.type, COALESCE(SUM(p.power_points), 0) AS gemmes
       FROM gl_teams t
       LEFT JOIN gl_team_members tm ON tm.team_id = t.id AND tm.game_id = t.game_id
       LEFT JOIN gl_players p ON p.id = tm.player_id
      WHERE t.game_id = ? GROUP BY t.id, t.type ORDER BY t.id ASC`,
    [partie.gameId],
  );
  let reserves = [];
  try {
    reserves = await db.queryAll(
      'SELECT team_id, reserve_power FROM gl_game_team_reserves WHERE game_id = ?',
      [partie.gameId],
    );
  } catch (_) {
    reserves = [];
  }
  const reserveDe = new Map(reserves.map((r) => [Number(r.team_id), Number(r.reserve_power) || 0]));
  return rows.map((r) => ({
    teamId: Number(r.id),
    type: String(r.type),
    pot: (Number(r.gemmes) || 0) + (reserveDe.get(Number(r.id)) || 0),
  }));
}

/**
 * « Le lendemain » pour l'escalier du chapitre 1 (base `_sim` seulement) : la création de la
 * partie et ses évènements `escalier_pas` reculent de 13 h, pour que la clôture du tour de la
 * séance qui vient monte sa marche (`lib/glEscalier.js › derniereMonteeDePlusDUnJourTx`).
 */
async function vieillirEscalier(db, gameId) {
  await db.execute('UPDATE gl_games SET created_at = created_at - INTERVAL 13 HOUR WHERE id = ?', [
    gameId,
  ]);
  await db.execute(
    `UPDATE gl_game_events SET created_at = created_at - INTERVAL 13 HOUR
      WHERE game_id = ? AND event_type = 'escalier_pas'`,
    [gameId],
  );
}

/**
 * @param {object} p
 * @param {object} p.base `{ client, db, oracle, rng, horloge, mjToken, classe, joueurs }`
 * @param {object} p.scenario
 * @param {number} p.plateau
 * @param {string} p.composition `explicite` | `auto`
 * @param {number} p.seancesMax
 * @param {number} [p.joursVeillee]
 * @param {object} [p.crochets] `{ avantEquipes(ctx, tour, seance), apresEquipes(ctx, tour, seance),
 *   apresSeance(ctx, resume, seance), finChapitre(ctx) }`
 */
async function jouerChapitre({
  base,
  scenario,
  plateau,
  composition,
  seancesMax,
  joursVeillee = 7,
  crochets = {},
}) {
  const { client, db, oracle, rng, horloge, mjToken, classe, joueurs } = base;
  client.setContexte({ plateau, seance: 0, phase: 'creation', equipe: null });
  const partie = await creerPartie({
    client,
    db,
    mjToken,
    classe,
    joueurs,
    plateau,
    surface: scenario.surface,
    profil: scenario.profil || 'complet',
    escalier: scenario.escalier === true,
    composition,
    rng,
    nom: `Sim ${scenario.id}`,
  });
  const { getGameplaySettings } = require('../../lib/glSettings');
  const { resolveTenirSettings } = require('../../lib/glTenir');
  const settings = await getGameplaySettings({ forceRefresh: true });
  const gameRow = await db.queryOne('SELECT * FROM gl_games WHERE id = ?', [partie.gameId]);
  const resolved = resolveTenirSettings(settings, gameRow);
  const joueursMap = new Map(joueurs.map((j) => [j.id, j]));
  const compteurs = compteursVides();
  const curseurOperateur = new Map();

  const ctx = {
    client,
    db,
    oracle,
    rng,
    horloge,
    mjToken,
    scenario,
    partie,
    resolved,
    settings,
    joueurs: joueursMap,
    retraits: new Set(),
    compteurs,
    cache: {},
    equipeParId: (id) => partie.equipes.find((e) => e.id === Number(id)) || null,
    /** Opérateur du geste : les présents à tour de rôle (les rôles changent à chaque cours). */
    operateurDe(equipe) {
      const presents = equipe.presents || [];
      if (!presents.length) return null;
      const k = curseurOperateur.get(equipe.id) || 0;
      curseurOperateur.set(equipe.id, k + 1);
      return presents[k % presents.length];
    },
    async verifierInvariants(geste, equipe = null) {
      compteurs.invariantsVerifies += 1;
      // Lecture dans une transaction : instantané cohérent (REPEATABLE READ) même quand une
      // autre équipe écrit au même instant (`concurrence`), sinon le livre et les bourses
      // peuvent être lus à deux instants différents et contredire `LIVRE_SOLDE` à tort.
      const r = await db.withTransaction((tx) =>
        checkTenirInvariantsFromDb(tx, partie.gameId, settings),
      );
      if (!r.ok) {
        throw new SimEchec(
          'INVARIANT',
          `Invariant violé après « ${geste} » : ${r.violations.map((v) => `${v.code} (${v.message})`).join(' ; ')}`,
          {
            ...client.getContexte(),
            geste,
            equipe: equipe ? equipe.name : client.getContexte().equipe,
            violations: r.violations.slice(0, 10),
          },
        );
      }
    },
  };
  for (const eq of partie.equipes) eq.presents = [];

  const seances = [];
  // Ensemble unifié (§ 6.12) : écart de position Licornes − Gnomes, relevé en fin de séance.
  const rangsParSeance = [];
  // Une monnaie (PR 4) : pot de chaque équipe à l'ouverture de chaque séance.
  const potsParSeance = [];
  let finParCamp = false;
  for (let s = 1; s <= seancesMax; s += 1) {
    const prof = scenario.prof || {};
    // Escalier du chapitre 1 : une marche par jour au plus. La règle compare `NOW()` de la base à
    // la dernière montée, alors que l'horloge du banc est simulée : entre deux séances (une
    // semaine pour la classe), on vieillit de 13 h la création de la partie et ses montées.
    if (scenario.escalier === true) await vieillirEscalier(ctx.db, partie.gameId);
    potsParSeance.push(await potsDesEquipes(ctx.db, partie));
    const resume = await jouerSeance(ctx, s, {
      voileDort: typeof prof.voileDort === 'function' ? prof.voileDort(s) : prof.voileDort === true,
      parallele: scenario.parallele === true,
      absences: typeof prof.absences === 'function' ? prof.absences(s, joueurs, rng) : [],
      retraits:
        typeof prof.retraits === 'function' ? prof.retraits(joueurs, rng) : prof.retraits || [],
      avantEquipes: crochets.avantEquipes ? (c, tour) => crochets.avantEquipes(c, tour, s) : null,
      apresEquipes: crochets.apresEquipes ? (c, tour) => crochets.apresEquipes(c, tour, s) : null,
      sessionsEquipe: scenario.sessionsEquipe === true,
      appareilsParEquipe: scenario.appareilsParEquipe,
    });
    seances.push(resume);
    rangsParSeance.push(await rangsAvantSeuil(ctx.db, partie));
    if (crochets.apresSeance) await crochets.apresSeance(ctx, resume, s);
    if (resume.toutesAuCamp) {
      finParCamp = true;
      break;
    }
    if (s < seancesMax) await jouerVeillee(ctx, { jours: joursVeillee });
  }
  client.setContexte({ phase: 'seuil', equipe: null });
  const rangs = await rangsAvantSeuil(ctx.db, partie);
  const end = await client.appel({
    token: mjToken,
    method: 'post',
    path: `/api/gl/games/${partie.gameId}/end`,
    geste: 'cloture',
  });
  if (end.status !== 200)
    throw new SimEchec(
      'CLOTURE',
      `Clôture refusée : ${end.status} ${JSON.stringify(end.body).slice(0, 200)}`,
      client.getContexte(),
    );
  await ctx.verifierInvariants('clôture');
  if (crochets.finChapitre) await crochets.finChapitre(ctx);
  const mesures = await mesurerChapitre(ctx, {
    seances: seances.length,
    finParCamp,
    rangs,
    rangsParSeance,
    potsParSeance,
  });
  return { ctx, partie, seances, mesures };
}

module.exports = { compteursVides, jouerChapitre };
