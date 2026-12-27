'use strict';

/**
 * Qui lit le lexique du voyage, et ce qu'il peut en voir. Source unique des routes du lexique
 * (`routes/gl/lore.js`) et des questions du récit posées en partie (`routes/gl/games/markers.js`,
 * `routes/gl/games/qcm.js`) : la règle elle-même est `isLoreTermVisibleToAudience`.
 */

const { queryAll, queryOne } = require('../../database');
const { isMj } = require('../../middleware/requireGlAuth');
const { getGameplaySettings, getGlModulesSettings } = require('../glSettings');
const {
  buildLoreGlossaryLookupMap,
  filterLoreGlossaryRowsForAudience,
} = require('../glLoreGlossaryMatch');

/**
 * Plateau le plus avancé des parties d'un élève (décision I4 du 24/11/2026) : ses équipes
 * (`gl_team_members`), hors partie en brouillon, jusqu'au numéro de plateau du chapitre.
 * `null` sans partie, ou si aucun chapitre de ses parties n'a de numéro.
 */
async function loadPlayerMaxPlateau(playerId) {
  const id = Number(playerId);
  if (!Number.isFinite(id) || id <= 0) return null;
  const row = await queryOne(
    `SELECT MAX(c.plateau_number) AS max_plateau
       FROM gl_team_members m
       JOIN gl_games g ON g.id = m.game_id
       JOIN gl_chapters c ON c.id = g.chapter_id
      WHERE m.player_id = ? AND g.status <> 'draft'`,
    [id],
  );
  const max = Number(row?.max_plateau);
  return Number.isFinite(max) && max > 0 ? max : null;
}

/** Plateau du chapitre d'une partie (hors brouillon) ; `null` sinon. */
async function loadGameMaxPlateau(gameId) {
  const id = Number(gameId);
  if (!Number.isFinite(id) || id <= 0) return null;
  const row = await queryOne(
    `SELECT c.plateau_number AS max_plateau
       FROM gl_games g JOIN gl_chapters c ON c.id = g.chapter_id
      WHERE g.id = ? AND g.status <> 'draft' LIMIT 1`,
    [id],
  );
  const max = Number(row?.max_plateau);
  return Number.isFinite(max) && max > 0 ? max : null;
}

/**
 * Audience du lexique du voyage pour cette requête : le prof voit tout ; un élève ne voit ni
 * le tiers `secret`, ni ce qui dépasse le plafond de divulgâchage, ni les mondes qu'il n'a pas
 * encore atteints (`chapitre_scope`). Les routes du lexique refusent les invités
 * (`requireGlAuth`) ; les termes joints aux questions de lore (`gl.read`) peuvent servir une
 * tablette d'équipe : elle lit le plateau de SA partie. Tout autre invité : aucun plateau.
 */
async function resolveLoreAudience(req, gameplay) {
  const mj = isMj(req);
  const audience = { isMj: mj, maxSpoilerLevel: gameplay.loreSpoilerMaxLevel, maxPlateau: null };
  if (mj) return audience;
  if (req.glAuth?.userType === 'gl_player') {
    audience.maxPlateau = await loadPlayerMaxPlateau(req.glAuth.userId);
  } else if (req.glAuth?.teamSession) {
    audience.maxPlateau = await loadGameMaxPlateau(
      req.glAuth.gameId ?? req.glAuth.teamSession.gameId,
    );
  }
  return audience;
}

/**
 * Index des termes joints aux questions du récit (`loreGlossaryTerms`), en partie ou hors
 * partie. Filtré comme la liste du lexique : hors prof, ni terme secret, ni terme au-dessus du
 * plafond de divulgâchage, ni terme d'un monde que l'élève n'a pas encore atteint.
 */
async function loadLoreGlossaryLookupForReader(req) {
  // Lexique éteint : aucun terme joint, comme sur la liste et la fiche.
  if (!(await getGlModulesSettings()).loreGlossaryEnabled) return buildLoreGlossaryLookupMap([]);
  const gameplay = await getGameplaySettings();
  const rows = await queryAll(
    `SELECT lore_code, terme, variantes, categorie, definition_courte, niveau, chapitre_scope
       FROM gl_lore_glossary_terms WHERE statut = 'actif'`,
  );
  return buildLoreGlossaryLookupMap(
    filterLoreGlossaryRowsForAudience(rows, await resolveLoreAudience(req, gameplay)),
  );
}

module.exports = { resolveLoreAudience, loadLoreGlossaryLookupForReader };
