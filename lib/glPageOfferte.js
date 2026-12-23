'use strict';

/**
 * Offrir une page à la caravane (chantier « pages », lot partage-1, DEC-165).
 *
 * Une équipe offre une page qu'elle a gagnée ailleurs que sur le paysage : une fiche, un défi de
 * la Trame, le sort Nommer, le Marché. Les autres équipes la **reçoivent** (`recevoirPage`, source
 * `offerte`) : rien ne se paie, rien ne se gagne. Une page s'offre une fois par partie, tour clos.
 * Les pages de zone se tiennent ; celles de la boîte, du Passeur, du prologue et les Lettres sont
 * déjà à tout le monde.
 */

const glClock = require('./glClock');
const { insertGameEvent } = require('./glGameEvents');
const { isFeuilletFound, pagesSansTitre, recevoirPage } = require('./glLoreFeuillets');
const { partieDeLEleve } = require('./glTeamContext');
const { isTenirGame } = require('./glTenir');

const SOURCES_OFFRABLES = Object.freeze(['espece', 'defi', 'nommer', 'echange', 'don']);
const SOURCES_OFFRABLES_SQL = `(${SOURCES_OFFRABLES.map((s) => `'${s}'`).join(', ')})`;

const MESSAGES = Object.freeze({
  PAGE_INTROUVABLE: 'Page introuvable',
  TOUR_OUVERT: 'Le tour est ouvert : la page s’offre quand il est clos.',
  PAGE_NON_OFFRABLE: 'Cette page ne s’offre pas.',
});

function fail(code, status) {
  const err = new Error(code);
  err.status = status;
  return err;
}

async function tourOuvert(db, game) {
  const round = await db.queryOne(
    'SELECT phase FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1',
    [game.id, Number(game.current_round_number) || 0],
  );
  return !!round?.phase && String(round.phase) !== 'clos';
}

/**
 * Offre la page d'une équipe à toutes les autres, dans une transaction. Verrouille la partie
 * d'abord (même ordre que l'ouverture d'un tour) : deux gestes simultanés ne font qu'une offre.
 * @returns {Promise<{ dejaOfferte: boolean, feuilletCode: string, titre: string|null,
 *   apporteePar: { teamId: number, nom: string }|null, events: object[] }>}
 */
async function offrirPageTx(tx, { gameId, teamId, feuilletCode, settings, actorType, actorId }) {
  const game = await tx.queryOne(
    'SELECT id, tenir_profil, current_round_number FROM gl_games WHERE id = ? LIMIT 1 FOR UPDATE',
    [gameId],
  );
  const etats = game
    ? await tx.queryAll(
        `SELECT s.team_id, s.status, s.discovered_source, s.offerte_par_team_id, f.titre
           FROM gl_game_feuillet_states s
           JOIN gl_lore_feuillets f ON f.feuillet_code = s.feuillet_code
          WHERE s.game_id = ? AND s.feuillet_code = ? AND f.statut = 'actif' AND f.type <> 'copiste'`,
        [gameId, feuilletCode],
      )
    : [];
  const etat = etats.find((e) => Number(e.team_id) === Number(teamId));
  // Une page que l'équipe n'a pas ne se distingue pas d'une page qui n'existe pas.
  if (!etat || !isFeuilletFound(etat.status)) throw fail('PAGE_INTROUVABLE', 404);
  if (!isTenirGame(settings, game)) throw fail('PAGE_NON_OFFRABLE', 409);
  if (await tourOuvert(tx, game)) throw fail('TOUR_OUVERT', 409);

  const nomEquipe = async (id) => {
    const team = await tx.queryOne('SELECT id, name FROM gl_teams WHERE id = ? LIMIT 1', [id]);
    return team ? { teamId: Number(team.id), nom: team.name } : null;
  };
  const sansTitre = (await pagesSansTitre(tx)).has(String(feuilletCode));
  const reponse = {
    feuilletCode: String(feuilletCode),
    titre: sansTitre ? null : etat.titre || null,
  };
  const donneuse = etats.find((e) => e.offerte_par_team_id != null)?.offerte_par_team_id;
  if (donneuse != null) {
    return {
      ...reponse,
      dejaOfferte: true,
      apporteePar: await nomEquipe(donneuse),
      events: [],
    };
  }
  if (!SOURCES_OFFRABLES.includes(String(etat.discovered_source || ''))) {
    throw fail('PAGE_NON_OFFRABLE', 409);
  }
  const recues = await recevoirPage(tx, { gameId, feuilletCode, source: 'offerte' });
  // Toutes les équipes l'avaient déjà : il n'y a rien à offrir.
  if (!recues.length) return { ...reponse, dejaOfferte: true, apporteePar: null, events: [] };
  const concernees = [Number(teamId), ...recues];
  await tx.execute(
    `UPDATE gl_game_feuillet_states SET offerte_at = ?, offerte_par_team_id = ?, updated_at = NOW()
      WHERE game_id = ? AND feuillet_code = ? AND team_id IN (${concernees.map(() => '?').join(', ')})`,
    [glClock.now(), teamId, gameId, feuilletCode, ...concernees],
  );
  const event = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType,
    actorId,
    eventType: 'page_offerte',
    payload: { feuilletCode: reponse.feuilletCode, titre: reponse.titre },
  });
  return {
    ...reponse,
    dejaOfferte: false,
    apporteePar: await nomEquipe(teamId),
    events: [event],
  };
}

/**
 * Les pages que l'équipe d'un élève peut offrir maintenant, dans la partie `gameId` s'il en est,
 * sinon dans sa partie en cours la plus récente. Rien quand un tour est ouvert.
 * @returns {Promise<{ gameId: number|null, codes: Set<string> }>}
 */
async function pagesOffrables(db, { playerId, gameId = null, settings }) {
  const rien = { gameId: null, codes: new Set() };
  const game = await partieDeLEleve(db, playerId, gameId);
  if (!game || !isTenirGame(settings, game) || (await tourOuvert(db, game))) return rien;
  const rows = await db.queryAll(
    `SELECT s.feuillet_code
       FROM gl_game_feuillet_states s
       JOIN gl_lore_feuillets f ON f.feuillet_code = s.feuillet_code
      WHERE s.game_id = ? AND s.team_id = ? AND s.status <> 'locked'
        AND s.discovered_source IN ${SOURCES_OFFRABLES_SQL}
        AND f.statut = 'actif' AND f.type <> 'copiste'
        AND NOT EXISTS (SELECT 1 FROM gl_game_feuillet_states o
                         WHERE o.game_id = s.game_id AND o.feuillet_code = s.feuillet_code
                           AND o.offerte_par_team_id IS NOT NULL)
        AND EXISTS (SELECT 1 FROM gl_teams t
                     WHERE t.game_id = s.game_id
                       AND NOT EXISTS (SELECT 1 FROM gl_game_feuillet_states d
                                        WHERE d.game_id = s.game_id AND d.team_id = t.id
                                          AND d.feuillet_code = s.feuillet_code
                                          AND d.status <> 'locked'))`,
    [game.id, game.team_id],
  );
  return { gameId: Number(game.id), codes: new Set(rows.map((r) => String(r.feuillet_code))) };
}

/**
 * Les pages offertes à la caravane dans une partie, dans l'ordre des offres, pour la ligne du camp
 * (lot recit-1, `lignePagesOffertes`). Une page dont le titre se tait ne figure pas.
 * @returns {Promise<Array<{ titre: string, equipe: string }>>}
 */
async function pagesOffertes(db, gameId) {
  const rows = await db.queryAll(
    `SELECT s.feuillet_code, f.titre, t.name AS equipe, MIN(s.offerte_at) AS offerte_at
       FROM gl_game_feuillet_states s
       JOIN gl_lore_feuillets f ON f.feuillet_code = s.feuillet_code
       JOIN gl_teams t ON t.id = s.offerte_par_team_id
      WHERE s.game_id = ?
      GROUP BY s.feuillet_code, f.titre, t.name
      ORDER BY offerte_at, s.feuillet_code`,
    [gameId],
  );
  if (!rows.length) return [];
  const tus = await pagesSansTitre(db);
  return rows
    .filter((r) => r.titre && !tus.has(String(r.feuillet_code)))
    .map((r) => ({ titre: r.titre, equipe: r.equipe }));
}

module.exports = {
  SOURCES_OFFRABLES,
  MESSAGES,
  offrirPageTx,
  pagesOffrables,
  pagesOffertes,
};
