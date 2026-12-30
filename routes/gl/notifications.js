'use strict';

/**
 * Gnomes & Licornes — centre de notifications gardé par le serveur (`lib/glNotifications.js`,
 * migration 450). Monté sous `/api/gl/notifications` (server.js).
 *
 *  - `GET    /`          les notifications du joueur connecté, les plus récentes d'abord ;
 *  - `POST   /read-all`  « Tout marquer lu » ;
 *  - `POST   /:id/read`  l'avis que le joueur vient d'ouvrir ;
 *  - `DELETE /`          « Vider ».
 *
 * Le compte vient toujours du jeton, jamais de la requête. Réservé aux joueurs : une tablette
 * d'équipe, la projection, un invité et le staff n'ont rien ici (403). Un jeton ForetMap est
 * refusé par `requireGlAuth`. « Voir comme » : l'adulte lit la cloche de l'élève, sans pouvoir la
 * marquer lue ni la vider.
 */

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const { requireGlAuth } = require('../../middleware/requireGlAuth');
const { requireModuleEnabled } = require('../../lib/shared/moduleGate');
const {
  listGlNotifications,
  markGlNotificationRead,
  markAllGlNotificationsRead,
  clearGlNotifications,
} = require('../../lib/glNotifications');

const router = express.Router();

router.use(requireGlAuth);
router.use(requireModuleEnabled('gl', 'notifications', 'Notifications désactivées'));
router.use((req, res, next) => {
  const id = Number(req.glAuth?.userId);
  if (req.glAuth?.userType !== 'gl_player' || !Number.isInteger(id) || id <= 0) {
    return res.status(403).json({ error: 'Réservé aux joueurs' });
  }
  if (req.glAuth.impersonating && req.method !== 'GET') {
    return res.status(403).json({ error: 'Lecture seule pendant « Voir comme »' });
  }
  req.glPlayerId = id;
  return next();
});

router.get(
  '/',
  asyncHandler(async (req, res) =>
    res.json(
      await listGlNotifications(req.glPlayerId, {
        limit: req.query.limit,
        before: req.query.before,
      }),
    ),
  ),
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) =>
    res.json({ ok: true, updated: await markAllGlNotificationsRead(req.glPlayerId) }),
  ),
);

router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!/^[1-9]\d{0,18}$/.test(id) || !(await markGlNotificationRead(req.glPlayerId, id))) {
      return res.status(404).json({ error: 'Notification introuvable' });
    }
    return res.json({ ok: true });
  }),
);

router.delete(
  '/',
  asyncHandler(async (req, res) =>
    res.json({ ok: true, deleted: await clearGlNotifications(req.glPlayerId) }),
  ),
);

module.exports = router;
