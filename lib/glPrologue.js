'use strict';

/**
 * Le prologue côté partie (chantier « pages », lot voies-1, DEC-167) : au plateau 1, les pages
 * `ep-IV-*` entrent dans **tous** les carnets, chacune la veille de s'en servir. La table des
 * marches est un cœur pur (`lib/shared/glPrologueCore.js`) ; ce module dit où en est la partie et
 * écrit par `recevoirPage` (source `prologue`) : reçue n'est pas trouvée, aucune ressource, et
 * aucune page du prologue ne compte dans la limite de la semaine.
 */

const core = require('./shared/glPrologueCore');
const { etatEscalier } = require('./shared/glTenirEscalierCore');
const { resolveTenirSettings } = require('./glTenir');
const { recevoirPage } = require('./glLoreFeuillets');

/** Fait entrer, dans l'ordre, les pages dues qui manquent. Rend les codes qui viennent d'arriver. */
async function recevoirLesPagesTx(tx, gameId, pages) {
  const arrivees = [];
  for (const feuilletCode of pages) {
    const equipes = await recevoirPage(tx, { gameId, feuilletCode, source: 'prologue' });
    if (equipes.length) arrivees.push(feuilletCode);
  }
  return arrivees;
}

function auPlateauDuPrologue(game) {
  return Number(game?.plateau_number) === core.PROLOGUE_PLATEAU;
}

/** Séance que la partie prépare, après la clôture d'un tour. */
async function seanceApresClotureTx(tx, { game, settings, monteAvant }) {
  const escalier = require('./glEscalier');
  const frais = await tx.queryOne(
    'SELECT tenir_profil, tenir_overrides_json FROM gl_games WHERE id = ? LIMIT 1',
    [game.id],
  );
  const etat = etatEscalier(resolveTenirSettings(settings, { ...game, ...frais }));
  // Sans escalier : la même suite, au nombre de tours clos des jours différents.
  if (!etat) return escalier.seanceSansPlafondTx(tx, game.id);
  const autreJour =
    monteAvant && etat.monte && (await escalier.derniereMonteeDePlusDUnJourTx(tx, game.id));
  return core.seanceDuPrologue({ pas: etat.pas, dernier: etat.dernier, autreJour });
}

/** Ouverture d'un tour : la première page arrive avec le premier. */
async function prologueALOuvertureTx(tx, { game, roundNumber }) {
  if (!auPlateauDuPrologue(game) || Number(roundNumber) !== 1) return [];
  return recevoirLesPagesTx(tx, game.id, core.pagesDuPrologue({ seance: 1 }));
}

/**
 * Clôture d'un tour — à appeler après l'écriture de la phase `clos` et la marche de l'escalier.
 * @param {{ game: object, settings: object, monteAvant: boolean, auCamp: boolean }} p
 *   `monteAvant` : l'escalier était déjà monté avant cette clôture
 */
async function prologueALaClotureTx(tx, { game, settings, monteAvant = false, auCamp = false }) {
  if (!auPlateauDuPrologue(game)) return [];
  const seance = auCamp ? 0 : await seanceApresClotureTx(tx, { game, settings, monteAvant });
  return recevoirLesPagesTx(tx, game.id, core.pagesDuPrologue({ seance, auCamp }));
}

/** « Ouvrir la suite » : le prof vient de monter une marche, sa page arrive avec elle. */
async function prologueDeLaSuiteTx(tx, { game, pas }) {
  if (!auPlateauDuPrologue(game)) return [];
  return recevoirLesPagesTx(tx, game.id, core.pagesDuPrologue({ seance: pas }));
}

/** Partie finie : tout ce qui manque, puis la dernière page. Rien si aucun tour n'a été joué. */
async function prologueAuSeuilTx(tx, { game }) {
  if (!auPlateauDuPrologue(game) || !(Number(game.current_round_number) > 0)) return [];
  return recevoirLesPagesTx(tx, game.id, core.pagesDuPrologue({ auCamp: true }));
}

module.exports = {
  prologueALOuvertureTx,
  prologueALaClotureTx,
  prologueDeLaSuiteTx,
  prologueAuSeuilTx,
};
