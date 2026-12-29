'use strict';

const express = require('express');
const { queryAll } = require('../../../database');
const { requireGlPermission } = require('../../../middleware/requireGlAuth');
const { canAccessGlGame } = require('../../../lib/glGameAccess');
const { loadNotionsTravaillees } = require('../../../lib/gl/notionsProgramme');
const { parseId } = require('../../../lib/shared/httpHelpers');
const asyncHandler = require('../../../lib/asyncHandler');

const router = express.Router();

/**
 * GET /games/:id/notions-travaillees — « Ce que la partie a fait travailler » : notions du
 * programme et nombre de questions posées, partie entière. Rien par élève ni par équipe.
 */
router.get(
  '/games/:id/notions-travaillees',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }
    return res.json(await loadNotionsTravaillees({ queryAll }, gameId));
  }),
);

module.exports = router;
