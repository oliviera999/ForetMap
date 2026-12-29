'use strict';

/**
 * L'album d'Olu (`DEC-198`, `DEC-199`).
 *
 * GET  /api/gl/olu/album                → les pages ouvertes pour la classe
 * POST /api/gl/olu/album/derniere-page  → le prof colle ce que la classe montre à Olu
 *
 * Mêmes lecteurs que les marges du copiste (`routes/gl/copiste.js`) : un élève lit sa classe, quoi
 * que dise la requête ; le staff nomme une partie (`?gameId=`, la console) ou une classe
 * (`?classId=`) ; une tablette d'équipe, la projection, un invité de la vitrine : 403
 * (`requireGlAuth`). Une page fermée ne part pas du tout, pas même chez le prof.
 *
 * Rien ne s'enregistre quand la classe répond à Olu. Seule la dernière page s'écrit, dans
 * `gl_games.tenir_overrides_json`, clé `album`.
 */

const express = require('express');
const { queryAll, queryOne, withTransaction } = require('../../database');
const { requireGlAuth, requireGlPermission, isMj } = require('../../middleware/requireGlAuth');
const { getGameplaySettings } = require('../../lib/glSettings');
const { chargerAlbum, lireDepot, lireDernierePage } = require('../../lib/glAlbumOlu');
const { insertGameEvent } = require('../../lib/glGameEvents');
const { emitGlGameEvent } = require('../../lib/realtime');
const glClock = require('../../lib/glClock');
const { parseId } = require('../../lib/shared/httpHelpers');
const asyncHandler = require('../../lib/asyncHandler');
const { chargerPartie, decrirePartie, lireSurcharges } = require('./copiste');

const router = express.Router();
const db = { queryAll, queryOne };

router.get(
  '/album',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (!isMj(req)) {
      const { pages } = await chargerAlbum(db, { classId: req.glAuth.classId });
      return res.json({ pages });
    }
    const gameId = parseId(req.query.gameId);
    let classId = parseId(req.query.classId);
    let partie = null;
    if (gameId) {
      const row = await chargerPartie(db, gameId);
      if (!row) return res.status(404).json({ error: 'Partie introuvable' });
      classId = Number(row.class_id);
      partie = { gameId, classId, plateau: Number(row.plateau_number) || null };
    }
    if (!classId) return res.status(400).json({ error: 'classId ou gameId requis' });
    const { pages, dernierePageGameId } = await chargerAlbum(db, { classId });
    return res.json({
      pages,
      // Où écrire la dernière page. Absent tant qu'elle est fermée : elle ne s'annonce pas.
      ...(dernierePageGameId ? { dernierePageGameId } : {}),
      ...(partie ? { partie } : {}),
    });
  }),
);

function refus(status, error, code) {
  const err = new Error(error);
  err.status = status;
  err.code = code;
  err.albumOlu = true;
  return err;
}

/**
 * POST /api/gl/olu/album/derniere-page { gameId, texte, signature } — staff G&L.
 *
 * Partie « Tenir » du quatrième monde, double fond ouvert. Le prof peut réécrire ; un texte vide
 * efface la page. La valeur s'écrit par relecture puis réécriture de la colonne sous
 * `SELECT … FOR UPDATE`, comme les gestes du copiste : les autres surcharges restent intactes.
 * Le même dépôt envoyé deux fois ne change rien.
 */
router.post(
  '/album/derniere-page',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.body?.gameId);
    if (!gameId) return res.status(400).json({ error: 'gameId requis' });
    const depot = lireDepot(req.body || {});
    if (depot.error) return res.status(400).json({ error: depot.error });
    const gameplay = await getGameplaySettings();

    let resultat;
    try {
      resultat = await withTransaction(async (tx) => {
        const row = await chargerPartie(tx, gameId, { forUpdate: true });
        if (!row) throw refus(404, 'Partie introuvable', 'GAME_NOT_FOUND');
        const partie = decrirePartie(row, gameplay);
        if (!partie.tenir) {
          throw refus(409, 'La partie ne joue pas « Tenir à deux »', 'TENIR_DISABLED');
        }
        if (!partie.dernierMonde) {
          throw refus(
            409,
            'La dernière page se remplit depuis la partie du quatrième monde.',
            'ALBUM_MONDE',
          );
        }
        if (!partie.doubleFondOuvert) {
          throw refus(409, 'Ouvrez d’abord le double fond de la boîte.', 'ALBUM_DOUBLE_FOND');
        }
        const avant = lireDernierePage(row.tenir_overrides_json);
        const { texte, signature } = depot.value;
        if ((avant?.texte || '') === texte && (avant?.signature || '') === signature) {
          return { deja: true, event: null, album: avant };
        }
        const album = { texte, signature, at: glClock.now().toISOString() };
        await tx.execute(
          'UPDATE gl_games SET tenir_overrides_json = ?, updated_at = NOW() WHERE id = ?',
          [JSON.stringify({ ...lireSurcharges(row.tenir_overrides_json), album }), gameId],
        );
        // Effacer la page ne se raconte pas : la ligne du journal dit que la classe la remplit.
        const event = texte
          ? await insertGameEvent(tx, {
              gameId,
              actorType: 'mj',
              actorId: String(req.glAuth.userId),
              eventType: 'olu_album',
              payload: {},
            })
          : null;
        return { deja: false, event, album };
      });
    } catch (err) {
      if (err?.albumOlu) return res.status(err.status).json({ error: err.message, code: err.code });
      throw err;
    }
    if (resultat.event) emitGlGameEvent(gameId, resultat.event);
    return res.json({
      ok: true,
      deja: resultat.deja,
      dernierePage: resultat.album?.texte ? resultat.album : null,
    });
  }),
);

module.exports = router;
