'use strict';

/**
 * « Tenir à deux » v2 — honneurs, missions, badges, Bestiaire des chimères, Lettres à relire et
 * Mentorats à écouter (spec § 12 et § 13). Préfixe réel `/api/gl/games/:id/tenir/*` (monté par routes/gl/games.js).
 * Tout ce qui touche la réalité passe par `gl.game.manage`.
 *
 * Badges : ils vivent désormais sur le moteur commun (`lib/glRewards.js`, routes
 * `/api/gl/rewards`). Les routes `tenir/badges` ci-dessous sont **héritées** : elles délèguent
 * à l'instance commune (table `gl_player_rewards`) et n'écrivent plus dans `gl_player_badges`.
 */

const express = require('express');
const db = require('../../../database');
const { queryAll, queryOne, withTransaction } = db;
const {
  requireGlAuth,
  requireGlAuthOrProjection,
  requireGlPermission,
  isMj,
} = require('../../../middleware/requireGlAuth');
const { canAccessGlGame } = require('../../../lib/glGameAccess');
const { parseId, normalizeOptionalString } = require('../../../lib/shared/httpHelpers');
const asyncHandler = require('../../../lib/asyncHandler');
const { emitGlGameEvent } = require('../../../lib/realtime');
const { insertGameEvent } = require('../../../lib/glGameEvents');
const { getPlayerGameMembership } = require('../../../lib/gl/gamesRuntime');
const {
  enregistrerMissionTx,
  computeHonneurs,
  libelleHonneur,
} = require('../../../lib/glHonneurs');
const { glRewards } = require('../../../lib/glRewards');
const { awardGlManualToTeam } = require('../../../lib/glRewardsHooks');
const { RewardAwardError } = require('../../../lib/rewards/core/engine');
const {
  annoncerBadges,
  annoncerReponseDuProf,
  fireAndForget,
} = require('../../../lib/glNotifications');
const { listPlumes, validerPlumeTx } = require('../../../lib/glVoyageurPlume');
const { listMentorats, jugerMentoratTx } = require('../../../lib/glLettreMentorat');
const { findForbiddenString } = require('../../../lib/glTenirImport');
const { requireTenirGame } = require('./tenir');

const router = express.Router();

const MESSAGES = {
  MISSION_INTROUVABLE: 'Mission inconnue',
  MISSION_DEJA_SAISIE: 'Mission déjà saisie pour cette équipe',
  BADGE_INTROUVABLE: 'Badge inconnu',
  BADGE_RESERVE: 'Ce badge est réservé : il ne s’attribue pas',
  PLUME_INTROUVABLE: 'Page introuvable',
  PLUME_AUTRE_PARTIE: 'Cette page appartient à une autre partie',
  PLUME_DEJA_RELUE: 'Cette page a déjà été relue',
  CHIMERE_INTROUVABLE: 'Chimère introuvable',
};

/** Accord simple d'un nom compté (« 1 page », « 7 pages »). */
function compte(n, singulier, pluriel) {
  return `${n} ${Number(n) > 1 ? pluriel : singulier}`;
}

/**
 * Valeur d'un honneur de l'aperçu, en mots du prof (audit du 01/12/2026, lot M, choix du prof :
 * l'équipe en tête **et sa valeur**). L'Avant-garde dit le tour de l'arrivée au camp.
 */
function valeurLibelle(honneur, valeur, tour = null) {
  const n = Number(valeur) || 0;
  switch (String(honneur)) {
    case 'eclaireurs':
      return tour != null ? `arrivée au tour ${tour}` : 'première au camp';
    case 'gardiens':
      return compte(n, 'page tenue', 'pages tenues');
    case 'passeurs':
      return compte(n, 'aide', 'aides');
    case 'esprit':
      return compte(n, 'carte gardée', 'cartes gardées');
    case 'eclaireuses':
      return compte(n, 'page trouvée ou zone révélée', 'pages trouvées ou zones révélées');
    case 'mains':
      return compte(n, 'page réparée', 'pages réparées');
    default:
      return String(n);
  }
}

/**
 * Tour de la première arrivée au camp (évènement `arrivee_camp` marqué `premiere`). Audit du
 * 02/12, J27 : (1) le `roundNumber` de l'évènement (écrit depuis la correction) ; (2) ancien
 * évènement sans ce champ : le `roundNumber` du dernier `vent_caravane` de la même équipe entre
 * le dernier `tour_ouvert` et l'arrivée (le vent souffle avant le `tour_ouvert` de son tour) ;
 * (3) sinon, celui du dernier `tour_ouvert` avant l'arrivée. `null` si on ne le sait pas (équipe
 * posée hors tour).
 */
async function tourDeLaPremiereArrivee(gameId, teamId) {
  const tourValide = (v) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const arrivee = await queryOne(
    `SELECT id, JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.roundNumber') AS tour
       FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'arrivee_camp'
        AND JSON_UNQUOTE(JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.premiere')) = 'true'
      ORDER BY id ASC LIMIT 1`,
    [gameId, teamId],
  );
  if (!arrivee) return null;
  const porte = tourValide(arrivee.tour);
  if (porte) return porte;
  const ouvert = await queryOne(
    `SELECT id, JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.roundNumber') AS tour
       FROM gl_game_events
      WHERE game_id = ? AND event_type = 'tour_ouvert' AND id < ?
      ORDER BY id DESC LIMIT 1`,
    [gameId, arrivee.id],
  );
  const vent = await queryOne(
    `SELECT JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.roundNumber') AS tour
       FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'vent_caravane' AND id < ? AND id > ?
      ORDER BY id DESC LIMIT 1`,
    [gameId, teamId, arrivee.id, Number(ouvert?.id) || 0],
  );
  return tourValide(vent?.tour) ?? tourValide(ouvert?.tour);
}

function sendErr(res, err) {
  const message = MESSAGES[err?.message];
  if (message && err.status)
    return res.status(err.status).json({ error: message, code: err.message });
  // Erreurs qui portent leur propre message (Mentorat) : `{ status, code, message }`.
  if (err?.status && err?.code && err.message && err.message !== err.code)
    return res.status(err.status).json({ error: err.message, code: err.code });
  throw err;
}

async function guard(req, res, gameId) {
  if (!gameId) {
    res.status(400).json({ error: 'Identifiant de partie invalide' });
    return null;
  }
  if (!(await canAccessGlGame(req.glAuth, gameId))) {
    res.status(403).json({ error: 'Accès partie refusé' });
    return null;
  }
  return requireTenirGame(req, res, gameId);
}

// ---------------------------------------------------------------------
// Honneurs (lecture) et missions (prof)
// ---------------------------------------------------------------------

router.get(
  '/games/:id/tenir/honneurs',
  requireGlAuthOrProjection,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const rows = await queryAll(
      `SELECT h.id, h.team_id AS teamId, t.name AS teamName, h.honneur, h.titre_code AS titreCode, h.libelle,
              h.double_honneur AS doubleHonneur, h.mission_id AS missionId, h.created_at AS createdAt
         FROM gl_game_honneurs h INNER JOIN gl_teams t ON t.id = h.team_id WHERE h.game_id = ? ORDER BY h.id ASC`,
      [gameId],
    );
    // Aperçu (prof) : honneurs tels qu'ils seraient attribués maintenant — jamais un classement d'élèves.
    // Audit du 30/11, M9 : la première arrivée au camp (Avant-garde) entre dans l'aperçu, comme
    // à l'attribution.
    let apercu = null;
    if (isMj(req)) {
      const state = await queryOne(
        'SELECT premiere_arrivee_team_id FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1',
        [gameId],
      );
      const calcul = await computeHonneurs(db, gameId, {
        premiereArriveeTeamId:
          state?.premiere_arrivee_team_id != null ? Number(state.premiere_arrivee_team_id) : null,
      });
      // Audit du 01/12, lot M : nom de l'honneur, équipe et valeur, prêts à lire au panneau.
      const noms = new Map((calcul.stats || []).map((t) => [Number(t.teamId), t.name]));
      const avantGarde = calcul.honneurs.find((h) => h.honneur === 'eclaireurs');
      const tour = avantGarde ? await tourDeLaPremiereArrivee(gameId, avantGarde.teamId) : null;
      const habiller = (h) => ({
        ...h,
        honneurLibelle: libelleHonneur(h.honneur),
        teamName: noms.get(Number(h.teamId)) || null,
        valeurLibelle: valeurLibelle(h.honneur, h.valeur, h.honneur === 'eclaireurs' ? tour : null),
        ...(h.honneur === 'eclaireurs' ? { tour } : {}),
      });
      apercu = {
        honneurs: calcul.honneurs.map(habiller),
        sceaux: calcul.sceaux.map(habiller),
      };
    }
    return res.json({
      honneurs: rows.map((r) => ({
        ...r,
        // L2 : nom affiché de l'honneur (« Avant-garde », « Compagnons », « Révélatrices »…).
        honneurLibelle: libelleHonneur(r.honneur),
        doubleHonneur: Number(r.doubleHonneur) === 1,
      })),
      ...(apercu ? { apercu } : {}),
    });
  }),
);

router.get(
  '/games/:id/tenir/missions',
  requireGlAuthOrProjection,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const catalogue = isMj(req)
      ? await queryAll(
          'SELECT id, texte, type, titre_sceau AS titreSceau FROM gl_tenir_missions WHERE actif = 1 ORDER BY id ASC',
        )
      : [];
    const reussies = await queryAll(
      `SELECT m.team_id AS teamId, t.name AS teamName, m.mission_id AS missionId, m.titre_sceau AS titreSceau, m.created_at AS createdAt
         FROM gl_game_missions m INNER JOIN gl_teams t ON t.id = m.team_id WHERE m.game_id = ? ORDER BY m.id ASC`,
      [gameId],
    );
    return res.json({ missions: catalogue, reussies });
  }),
);

router.post(
  '/games/:id/tenir/missions',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const teamId = parseId(req.body?.teamId);
    const missionCode = normalizeOptionalString(req.body?.missionCode || req.body?.missionId);
    if (!teamId || !missionCode)
      return res.status(400).json({ error: 'teamId et missionCode requis' });
    const team = await queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
      teamId,
      gameId,
    ]);
    if (!team) return res.status(404).json({ error: 'Équipe introuvable dans cette partie' });
    try {
      const result = await withTransaction((tx) =>
        enregistrerMissionTx(tx, {
          gameId,
          teamId,
          missionId: missionCode,
          actorId: req.glAuth.userId,
        }),
      );
      emitGlGameEvent(gameId, result.event);
      // Badge « Chuchoteur » aux membres présents (hors transaction, jamais bloquant).
      awardGlManualToTeam(gameId, teamId, {
        type: 'chuchoteur',
        note: `Mission secrète réussie avec ton équipe : « ${result.titre} ».`,
        awardedBy: String(req.glAuth.userId),
        roundNumber: Number(ctx.game.current_round_number) || 0,
      });
      return res.status(201).json({ missionId: result.missionId, titre: result.titre });
    } catch (err) {
      return sendErr(res, err);
    }
  }),
);

// ---------------------------------------------------------------------
// Badges — routes héritées, déléguées au moteur commun (`/api/gl/rewards` fait foi)
// ---------------------------------------------------------------------

/** Codes hérités (`badges.json`) → type de badge décerné du catalogue commun. */
const LEGACY_BADGE_TYPES = Object.freeze({
  chuchoteur: 'chuchoteur',
  correcteur_du_renard: 'renard',
  esprit_equipe: 'esprit_equipe',
});
const RESERVED_LEGACY_CODES = new Set(['tisserand', 'revelateur']);
const LEGACY_DEFAULT_NOTES = Object.freeze({
  chuchoteur: 'Ton équipe a réussi une mission secrète.',
  renard: 'Ton équipe a corrigé Olu au bon moment.',
  esprit_equipe: 'Pour ton esprit d’équipe pendant la séance.',
});

router.post(
  '/games/:id/tenir/badges',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const playerId = parseId(req.body?.playerId);
    const badgeCode = normalizeOptionalString(req.body?.badgeCode);
    if (!playerId || !badgeCode)
      return res.status(400).json({ error: 'playerId et badgeCode requis' });
    const membership = await getPlayerGameMembership(gameId, playerId);
    if (!membership) return res.status(404).json({ error: 'Joueur non rattaché à cette partie' });
    if (RESERVED_LEGACY_CODES.has(badgeCode)) {
      return res.status(409).json({ error: MESSAGES.BADGE_RESERVE, code: 'BADGE_RESERVE' });
    }
    const type = LEGACY_BADGE_TYPES[badgeCode] || badgeCode;
    if (!glRewards.MANUAL_TYPES.includes(type)) {
      return res.status(404).json({ error: MESSAGES.BADGE_INTROUVABLE, code: 'BADGE_INTROUVABLE' });
    }
    // Compat avec l'ancien badge unique : sans mot explicite, un badge du même type déjà remis
    // n'est pas redonné (200, `awarded: false`). Avec un mot, il se décerne à nouveau.
    const note = normalizeOptionalString(req.body?.note);
    if (!note) {
      const existing = await glRewards.listRewards(String(playerId));
      if (existing.some((r) => r.baseKey === `manuel.${type}`)) {
        return res.status(200).json({ code: badgeCode, awarded: false });
      }
    }
    try {
      const { reward } = await glRewards.awardManual({
        ownerId: String(playerId),
        type,
        note: note || LEGACY_DEFAULT_NOTES[type] || 'Badge décerné par le prof.',
        awardedBy: String(req.glAuth.userId),
      });
      fireAndForget(() => annoncerBadges(playerId, [reward]), { kind: 'badge' });
      const evt = await withTransaction((tx) =>
        insertGameEvent(tx, {
          gameId,
          actorType: 'mj',
          actorId: String(req.glAuth.userId),
          eventType: 'badge',
          payload: {
            playerId,
            rewardKey: reward.key,
            nom: reward.title,
            private: true,
            publicKeys: ['nom'],
          },
        }),
      );
      emitGlGameEvent(gameId, evt);
      return res.status(201).json({ code: badgeCode, nom: reward.title, awarded: true, reward });
    } catch (err) {
      if (err instanceof RewardAwardError)
        return res.status(err.status).json({ error: err.message });
      return sendErr(res, err);
    }
  }),
);

router.post(
  '/games/:id/tenir/badges/evaluer',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    let playerId = null;
    if (req.glAuth.userType === 'gl_player') playerId = Number(req.glAuth.userId);
    else if (isMj(req)) playerId = parseId(req.body?.playerId);
    if (!playerId) return res.status(400).json({ error: 'playerId requis' });
    const badges = await glRewards.evaluate(String(playerId), {
      source: { type: 'evaluer', ref: String(gameId) },
    });
    return res.json({ playerId, badges });
  }),
);

// ---------------------------------------------------------------------
// Bestiaire des chimères (élève propose, prof valide)
// ---------------------------------------------------------------------

function formatChimere(row, { mj = false } = {}) {
  return {
    id: Number(row.id),
    nom: row.nom,
    histoire: row.histoire,
    imageUrl: row.image_url || null,
    statut: row.statut,
    proposeePar: row.pseudo || null,
    chapterId: row.chapter_id != null ? Number(row.chapter_id) : null,
    createdAt: row.created_at,
    ...(mj
      ? {
          proposeeParPlayerId:
            row.proposee_par_player_id != null ? Number(row.proposee_par_player_id) : null,
        }
      : {}),
  };
}

router.get(
  '/games/:id/tenir/chimeres',
  requireGlAuthOrProjection,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const mj = isMj(req);
    const playerId = req.glAuth.userType === 'gl_player' ? Number(req.glAuth.userId) : null;
    const rows = await queryAll(
      `SELECT c.*, p.pseudo FROM gl_game_chimeres c LEFT JOIN gl_players p ON p.id = c.proposee_par_player_id
        WHERE c.game_id = ? AND (c.statut = 'validee' ${mj ? 'OR 1 = 1' : playerId != null ? 'OR c.proposee_par_player_id = ?' : ''})
        ORDER BY c.id ASC`,
      mj || playerId == null ? [gameId] : [gameId, playerId],
    );
    return res.json({ chimeres: rows.map((r) => formatChimere(r, { mj })) });
  }),
);

router.post(
  '/games/:id/tenir/chimeres',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const nom = normalizeOptionalString(req.body?.nom);
    const histoire = String(req.body?.histoire || '').trim();
    const imageUrl = normalizeOptionalString(req.body?.imageUrl);
    if (!nom || nom.length > 120)
      return res.status(400).json({ error: 'Nom requis (120 caractères max.)' });
    if (histoire.length < 10 || histoire.length > 4000)
      return res.status(400).json({ error: 'Histoire requise (10 à 4000 caractères)' });
    if (imageUrl && !/^\/?(uploads|gl|media)\//.test(imageUrl) && !/^https?:\/\//.test(imageUrl)) {
      return res.status(400).json({ error: 'Image : chemin de la médiathèque ou URL attendu' });
    }
    const forbidden = findForbiddenString(`${nom} ${histoire}`);
    if (forbidden)
      return res.status(400).json({ error: `Mot à éviter dans une chimère : ${forbidden}` });
    const mj = isMj(req);
    const playerId = req.glAuth.userType === 'gl_player' ? Number(req.glAuth.userId) : null;
    if (playerId != null && !(await getPlayerGameMembership(gameId, playerId))) {
      return res.status(403).json({ error: 'Joueur non rattaché à cette partie' });
    }
    const r = await db.execute(
      `INSERT INTO gl_game_chimeres (game_id, chapter_id, nom, histoire, image_url, proposee_par_player_id, proposee_par_actor, statut, valide_par, valide_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ${mj ? 'NOW()' : 'NULL'}, NOW(), NOW())`,
      [
        gameId,
        ctx.game.chapter_id || null,
        nom,
        histoire,
        imageUrl || null,
        playerId,
        String(req.glAuth.userId),
        mj ? 'validee' : 'proposee',
        mj ? String(req.glAuth.userId) : null,
      ],
    );
    const row = await queryOne(
      'SELECT c.*, p.pseudo FROM gl_game_chimeres c LEFT JOIN gl_players p ON p.id = c.proposee_par_player_id WHERE c.id = ?',
      [r.insertId],
    );
    if (mj) {
      const evt = await withTransaction((tx) =>
        insertGameEvent(tx, {
          gameId,
          actorType: 'mj',
          actorId: String(req.glAuth.userId),
          eventType: 'chimere_validee',
          payload: { chimereId: Number(r.insertId), nom },
        }),
      );
      emitGlGameEvent(gameId, evt);
    } else {
      // File unique du prof (lot 2) : la chimère attend sa relecture.
      await withTransaction((tx) =>
        require('../../../lib/glDemandes').creerDemandeSiPartieEnCoursTx(tx, {
          gameId,
          kind: 'chimere',
          refId: Number(r.insertId),
        }),
      );
    }
    return res.status(201).json({ chimere: formatChimere(row, { mj }) });
  }),
);

router.put(
  '/games/:id/tenir/chimeres/:chimereId',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const chimereId = parseId(req.params.chimereId);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const row = await queryOne(
      'SELECT * FROM gl_game_chimeres WHERE id = ? AND game_id = ? LIMIT 1',
      [chimereId, gameId],
    );
    if (!row) return res.status(404).json({ error: MESSAGES.CHIMERE_INTROUVABLE });
    const decision = String(req.body?.decision || 'valider');
    const statut = decision === 'refuser' ? 'refusee' : 'validee';
    const nom = normalizeOptionalString(req.body?.nom) || row.nom;
    const histoire = String(req.body?.histoire || row.histoire).trim();
    const forbidden = findForbiddenString(`${nom} ${histoire}`);
    if (forbidden)
      return res.status(400).json({ error: `Mot à éviter dans une chimère : ${forbidden}` });
    await db.execute(
      'UPDATE gl_game_chimeres SET nom = ?, histoire = ?, statut = ?, valide_par = ?, valide_at = NOW(), updated_at = NOW() WHERE id = ?',
      [nom, histoire, statut, String(req.glAuth.userId), chimereId],
    );
    await withTransaction((tx) =>
      require('../../../lib/glDemandes').resoudreDemandeTx(tx, {
        gameId,
        kind: 'chimere',
        refId: chimereId,
      }),
    );
    if (statut === 'validee' && String(row.statut) !== 'validee') {
      const evt = await withTransaction((tx) =>
        insertGameEvent(tx, {
          gameId,
          actorType: 'mj',
          actorId: String(req.glAuth.userId),
          eventType: 'chimere_validee',
          payload: { chimereId, nom },
        }),
      );
      emitGlGameEvent(gameId, evt);
      fireAndForget(() => annoncerReponseDuProf(row.proposee_par_player_id, 'chimere', statut), {
        kind: 'chimere',
      });
    }
    const updated = await queryOne(
      'SELECT c.*, p.pseudo FROM gl_game_chimeres c LEFT JOIN gl_players p ON p.id = c.proposee_par_player_id WHERE c.id = ?',
      [chimereId],
    );
    return res.json({ chimere: formatChimere(updated, { mj: true }) });
  }),
);

// ---------------------------------------------------------------------
// Plumes / Lettres (relecture du prof)
// ---------------------------------------------------------------------

router.get(
  '/games/:id/tenir/plumes',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    const mj = isMj(req);
    const plumes = await listPlumes(db, {
      gameId,
      playerId: mj ? null : Number(req.glAuth.userId),
    });
    return res.json({ plumes: plumes.map((p) => (mj ? p : { ...p, texte: p.texte })) });
  }),
);

router.put(
  '/games/:id/tenir/plumes/:plumeId',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const plumeId = parseId(req.params.plumeId);
    const ctx = await guard(req, res, gameId);
    if (!ctx || !plumeId)
      return ctx ? res.status(400).json({ error: 'Identifiant invalide' }) : undefined;
    try {
      const result = await withTransaction((tx) =>
        validerPlumeTx(tx, {
          plumeId,
          gameId,
          decision: String(req.body?.decision || 'valider'),
          piste: req.body?.piste != null ? String(req.body.piste) : null,
          actorId: req.glAuth.userId,
        }),
      );
      for (const evt of result.events || []) emitGlGameEvent(gameId, evt);
      const { events, playerId, ...rest } = result; // eslint-disable-line no-unused-vars
      fireAndForget(() => annoncerReponseDuProf(playerId, 'lettre', result.statut), {
        kind: 'lettre',
      });
      return res.json(rest);
    } catch (err) {
      return sendErr(res, err);
    }
  }),
);

// ---------------------------------------------------------------------
// Mentorats (ensemble unifié, M23) : le prof écoute, puis « réussi » ou « pas encore ».
// ---------------------------------------------------------------------

router.get(
  '/games/:id/tenir/mentorats',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const ctx = await guard(req, res, gameId);
    if (!ctx) return undefined;
    return res.json({ mentorats: await listMentorats(db, gameId) });
  }),
);

router.put(
  '/games/:id/tenir/mentorats/:mentoratId',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const mentoratId = parseId(req.params.mentoratId);
    const ctx = await guard(req, res, gameId);
    if (!ctx || !mentoratId)
      return ctx ? res.status(400).json({ error: 'Identifiant invalide' }) : undefined;
    const decision = String(req.body?.decision || '');
    if (!['valider', 'pas_encore'].includes(decision)) {
      return res.status(400).json({ error: 'Décision attendue : valider ou pas_encore' });
    }
    try {
      const result = await withTransaction((tx) =>
        jugerMentoratTx(tx, {
          gameId,
          mentoratId,
          decision,
          piste: req.body?.piste != null ? String(req.body.piste) : null,
          actorId: req.glAuth.userId,
        }),
      );
      for (const evt of result.events || []) emitGlGameEvent(gameId, evt);
      const { playerId, statut } = result.mentorat;
      fireAndForget(() => annoncerReponseDuProf(playerId, 'mentorat', statut), {
        kind: 'mentorat',
      });
      return res.json({ mentorat: result.mentorat });
    } catch (err) {
      return sendErr(res, err);
    }
  }),
);

module.exports = router;
