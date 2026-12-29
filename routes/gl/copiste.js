'use strict';

/**
 * Les marges du copiste (chantier « décisions », lot contenu-6).
 *
 * GET  /api/gl/copiste/marges   → les notes au crayon reparues pour la caravane (la classe)
 * POST /api/gl/copiste/ouvrir   → le prof ouvre l'enveloppe du monde, ou le double fond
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
 *
 * Deux gestes, et seulement eux, font reparaître plus qu'une note par page tenue : le prof ouvre
 * l'enveloppe du monde au camp, puis, en juin, le double fond de la boîte. Rien ne s'ouvre seul
 * (ni à la clôture d'une partie, ni sur une tablette, ni en projection) : dans la classe,
 * l'enveloppe réelle s'ouvre au camp et la lettre se lit en juin ; l'écran suit ce moment vécu.
 * Les deux dates vivent dans `gl_games.tenir_overrides_json`, clé `copiste`.
 */

const express = require('express');
const database = require('../../database');
const { queryAll, queryOne, withTransaction } = database;
const { requireGlAuth, requireGlPermission, isMj } = require('../../middleware/requireGlAuth');
const { getGameplaySettings, getGlModulesSettings } = require('../../lib/glSettings');
const { isTenirGame } = require('../../lib/glTenir');
const {
  DERNIER_PLATEAU,
  DESSINS,
  chargerMargesDuCopiste,
  lireGestesDuProf,
  presenterMarges,
} = require('../../lib/glCopisteMarges');
const { grantClosingFeuilletsForGame } = require('../../lib/glFeuilletBundleGrant');
const { insertGameEvent } = require('../../lib/glGameEvents');
const { emitGlGameEvent } = require('../../lib/realtime');
const glClock = require('../../lib/glClock');
const logger = require('../../lib/logger');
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

/** Les deux gestes : la date qu'ils posent, l'évènement de journal qu'ils écrivent. */
const GESTES = Object.freeze({
  enveloppe: Object.freeze({ cle: 'enveloppe_ouverte_at', eventType: 'copiste_enveloppe' }),
  double_fond: Object.freeze({ cle: 'double_fond_ouvert_at', eventType: 'copiste_double_fond' }),
});

/** Surcharges d'une partie, relues telles quelles : toutes les clés sont gardées. */
function lireSurcharges(raw) {
  if (raw == null || raw === '') return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...parsed } : {};
  } catch (_) {
    return {};
  }
}

function refus(status, error, code) {
  const err = new Error(error);
  err.status = status;
  err.code = code;
  err.copiste = true;
  return err;
}

/**
 * POST /api/gl/copiste/ouvrir { gameId, quoi: 'enveloppe' | 'double_fond' } — staff G&L.
 *
 * - `enveloppe` : la partie « Tenir » est terminée (le camp est atteint).
 * - `double_fond` : la partie est celle du quatrième monde, et son enveloppe est ouverte. La
 *   liasse de fin de Sélène part avec lui, pour toutes les équipes de la partie.
 *
 * La date s'écrit par relecture puis réécriture de la colonne sous `SELECT … FOR UPDATE`, comme
 * `lib/glEscalier.js` : les autres surcharges (surface, escalier, sabliers) restent intactes.
 * Un second appel ne change rien.
 */
router.post(
  '/ouvrir',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled) {
      return res.status(404).json({ error: 'Module carnet désactivé' });
    }
    const gameId = parseId(req.body?.gameId);
    const quoi = String(req.body?.quoi || '');
    if (!gameId) return res.status(400).json({ error: 'gameId requis' });
    const geste = Object.prototype.hasOwnProperty.call(GESTES, quoi) ? GESTES[quoi] : null;
    if (!geste) {
      return res.status(400).json({ error: 'quoi doit valoir « enveloppe » ou « double_fond »' });
    }
    const gameplay = await getGameplaySettings();

    let resultat;
    try {
      resultat = await withTransaction(async (tx) => {
        const row = await chargerPartie(tx, gameId, { forUpdate: true });
        if (!row) throw refus(404, 'Partie introuvable', 'GAME_NOT_FOUND');
        const avant = decrirePartie(row, gameplay);
        if (!avant.tenir) {
          throw refus(409, 'La partie ne joue pas « Tenir à deux »', 'TENIR_DISABLED');
        }
        if (!avant.dessin) {
          throw refus(409, 'Cette partie n’est sur aucun des quatre mondes.', 'COPISTE_MONDE');
        }
        if (quoi === 'enveloppe' && !avant.terminee) {
          throw refus(409, "Le camp n'est pas encore atteint.", 'COPISTE_CAMP');
        }
        if (quoi === 'double_fond' && !avant.dernierMonde) {
          throw refus(
            409,
            'Le double fond s’ouvre depuis la partie du quatrième monde.',
            'COPISTE_DOUBLE_FOND',
          );
        }
        if (quoi === 'double_fond' && !avant.enveloppeOuverte) {
          throw refus(409, 'Ouvrez d’abord l’enveloppe du quatrième monde.', 'COPISTE_DOUBLE_FOND');
        }
        const surcharges = lireSurcharges(row.tenir_overrides_json);
        const copiste =
          surcharges.copiste && typeof surcharges.copiste === 'object' ? surcharges.copiste : {};
        if (typeof copiste[geste.cle] === 'string' && copiste[geste.cle]) {
          return { deja: true, event: null, partie: avant };
        }
        const suivantes = {
          ...surcharges,
          copiste: { ...copiste, [geste.cle]: glClock.now().toISOString() },
        };
        await tx.execute(
          'UPDATE gl_games SET tenir_overrides_json = ?, updated_at = NOW() WHERE id = ?',
          [JSON.stringify(suivantes), gameId],
        );
        const event = await insertGameEvent(tx, {
          gameId,
          actorType: 'mj',
          actorId: String(req.glAuth.userId),
          eventType: geste.eventType,
          payload: {},
        });
        return {
          deja: false,
          event,
          partie: decrirePartie({ ...row, tenir_overrides_json: suivantes }, gameplay),
        };
      });
    } catch (err) {
      if (err?.copiste) return res.status(err.status).json({ error: err.message, code: err.code });
      throw err;
    }
    if (resultat.event) emitGlGameEvent(gameId, resultat.event);

    // La liasse de fin de Sélène part avec le double fond (et plus à la clôture du plateau 4).
    // Rejouée à chaque appel : une page déjà trouvée n'est pas remise, une remise manquée se
    // rattrape.
    let liasse = null;
    if (quoi === 'double_fond') {
      try {
        liasse = await grantClosingFeuilletsForGame(database, {
          gameId,
          actorId: req.glAuth.userId,
        });
      } catch (err) {
        logger.warn({ err, gameId }, 'Liasse de fin non remise au double fond');
      }
    }
    return res.json({
      ok: true,
      quoi,
      deja: resultat.deja,
      partie: resultat.partie,
      ...(liasse ? { liasse } : {}),
    });
  }),
);

module.exports = router;
module.exports.chargerPartie = chargerPartie;
module.exports.decrirePartie = decrirePartie;
module.exports.lireSurcharges = lireSurcharges;
