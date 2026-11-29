'use strict';

/**
 * Les marges du copiste (chantier « décisions », lot contenu-6).
 *
 * GET  /api/gl/copiste/marges   → les notes au crayon reparues pour la caravane (la classe)
 *
 * Qui lit quoi :
 *  - un élève connecté (`gl_player`) : sa classe, et seulement elle ; une note éteinte part sans
 *    titre ni texte, une enveloppe fermée sans titre, légende ni texte ;
 *  - le staff G&L : la classe demandée (`?classId=`) ou celle d'une partie (`?gameId=`, ce que
 *    fait la console), notes éteintes comprises, pour préparer la lecture en classe ;
 *  - une tablette d'équipe, la projection, un invité de la vitrine : refus (`requireGlAuth`
 *    rend 403 `guestBlocked`). Les notes se lisent dans « Mon sac », ou par le prof.
 *
 * La lecture ne fait qu'un calcul (`lib/glCopisteMarges.js`) : rien n'est écrit, aucun réglage.
 */

const express = require('express');
const { queryAll, queryOne } = require('../../database');
const { requireGlAuth, isMj } = require('../../middleware/requireGlAuth');
const { getGameplaySettings, getGlModulesSettings } = require('../../lib/glSettings');
const { isTenirGame } = require('../../lib/glTenir');
const {
  DERNIER_PLATEAU,
  DESSINS,
  chargerMargesDuCopiste,
  lireGestesDuProf,
  presenterMarges,
} = require('../../lib/glCopisteMarges');
const { parseId } = require('../../lib/shared/httpHelpers');
const asyncHandler = require('../../lib/asyncHandler');

const router = express.Router();
const db = { queryAll, queryOne };

/** La partie, vue par la console : ce qu'il faut pour proposer « Ouvrir l'enveloppe ». */
async function chargerPartie(dbh, gameId, { forUpdate = false } = {}) {
  const row = await dbh.queryOne(
    `SELECT g.id, g.class_id, g.status, g.tenir_profil, g.tenir_overrides_json,
            c.plateau_number
       FROM gl_games g
       INNER JOIN gl_chapters c ON c.id = g.chapter_id
      WHERE g.id = ? LIMIT 1${forUpdate ? ' FOR UPDATE' : ''}`,
    [gameId],
  );
  return row || null;
}

function decrirePartie(row, gameplay) {
  const plateau = Number(row.plateau_number) || null;
  const gestes = lireGestesDuProf(row.tenir_overrides_json);
  return {
    gameId: Number(row.id),
    classId: Number(row.class_id),
    plateau,
    dessin: DESSINS[plateau] || null,
    tenir: isTenirGame(gameplay, row),
    terminee: String(row.status) === 'ended',
    enveloppeOuverte: gestes.enveloppeOuverte,
    doubleFondOuvert: plateau === DERNIER_PLATEAU && gestes.doubleFondOuvert,
    dernierMonde: plateau === DERNIER_PLATEAU,
  };
}

router.get(
  '/marges',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled) {
      return res.status(404).json({ error: 'Module carnet désactivé' });
    }

    if (!isMj(req)) {
      // Un élève : sa classe, quoi que dise la requête (`classId` est relu en base à chaque
      // requête par l'hydratation de la session, pas dans le jeton).
      const marges = await chargerMargesDuCopiste(db, { classId: req.glAuth.classId });
      return res.json(presenterMarges(marges));
    }

    // Le staff : la classe d'une partie (la console), ou une classe nommée.
    const gameId = parseId(req.query.gameId);
    let classId = parseId(req.query.classId);
    let partie = null;
    if (gameId) {
      const row = await chargerPartie(db, gameId);
      if (!row) return res.status(404).json({ error: 'Partie introuvable' });
      partie = decrirePartie(row, await getGameplaySettings());
      classId = partie.classId;
    }
    if (!classId) return res.status(400).json({ error: 'classId ou gameId requis' });
    const marges = await chargerMargesDuCopiste(db, { classId });
    return res.json({ ...presenterMarges(marges, { staff: true }), ...(partie ? { partie } : {}) });
  }),
);

module.exports = router;
module.exports.chargerPartie = chargerPartie;
module.exports.decrirePartie = decrirePartie;
