'use strict';

/**
 * API publique du plan e-nov (`/api/enov/*`, host `enov.*`, migration 315).
 *
 * Le plan e-nov **est** le Plan Lyautey (`routes/plan.js`) : même écran, même carte, même
 * construction de charge (`lib/planContent.js`). Ce routeur ne fixe que ce qui lui est
 * propre :
 *
 *   - la surface `enov` — les lieux labellisés e-nov y apparaissent, avec leur texte e-nov
 *     (`enov_description`) et le drapeau `is_enov` qui les met en avant ;
 *   - les réglages `ui.enov_plan.*`, dont la mise en avant (`lib/enovPlan.js`) ;
 *   - sa **propre** garde par code (`security.enov_plan_access_code_hash`, cookie
 *     `enov_plan_access`) : un jury e-nov peut recevoir un code qui n'ouvre que ce plan.
 *
 * Lecteur anonyme sur une surface publique, charge indépendante du lecteur : elle se met en
 * cache par carte exactement comme celle du plan public. Ni tâches, ni élèves, ni progression
 * ne sortent d'ici.
 */

const express = require('express');
const bcrypt = require('bcryptjs');

const { getDataWriteVersion } = require('../database');
const {
  enovPlanAccessGate,
  grantEnovPlanAccess,
  isEnovPlanAccessGranted,
  resolvePublicPlanSecret,
} = require('../lib/planAccess');
const { accessSecretKindForMode, accessSecretWording } = require('../lib/accessSecret');
const { authLimiter } = require('../lib/rateLimit');
const { logCodeAccessAttempt, CODE_ACCESS_REFUSAL_REASONS } = require('../lib/codeAccessJournal');
const asyncHandler = require('../lib/asyncHandler');
const { createWriteVersionCache } = require('../lib/shared/writeVersionCache');
const { getSettingValue } = require('../lib/settings');
const { applyClearSiteData, normalizeLogoutClearSiteDataScope } = require('../lib/clearSiteData');
const {
  PLAN_SURFACE_SETTINGS,
  loadPlanSettings,
  resolvePlanMap,
  buildPlanContent,
} = require('../lib/planContent');
const { loadEnovHighlightSettings } = require('../lib/enovPlan');

const router = express.Router();

/** Surface servie par ce routeur (`lib/locationSurfaces.js`). */
const ENOV_SURFACE = 'enov';

/** Réglages éditoriaux de cette surface (`lib/planContent.js`). */
const ENOV_SETTINGS = PLAN_SURFACE_SETTINGS.enov;

/** Fraîcheur navigateur / service worker de la charge publique (secondes). */
const ENOV_CONTENT_MAX_AGE_S = 60;

const enovContentCache = createWriteVersionCache({
  writeVersion: getDataWriteVersion,
  name: 'enovContentCache',
});

/** Refus d'un mot de passe présenté par un lien (`?code=`, QR) : un mot de passe se saisit. */
const PASSWORD_LINK_REFUSED = 'Ce plan est protégé par un mot de passe : saisissez-le.';

/** Même limiteur que le plan public pour le code porté en query (`?code=`, QR). */
function limitInlineAccessCode(req, res, next) {
  if (String(req.query?.code || '').trim()) {
    return authLimiter(req, res, next);
  }
  return next();
}

/** Charge gardée : jamais `public` — un cache partagé servirait sans cookie. */
function enovContentCacheControl(settings) {
  const visibility = accessSecretKindForMode(settings.access_mode) ? 'private' : 'public';
  return `${visibility}, max-age=${ENOV_CONTENT_MAX_AGE_S}`;
}

/**
 * Saisie du code de diffusion ou du mot de passe : pose le laissez-passer si le secret est bon
 * (bcrypt). Même règle que le plan public (`routes/plan.js`) : un mot de passe présenté par un
 * lien (`via: 'link'`) est refusé.
 */
router.post(
  '/access',
  authLimiter,
  express.json({ limit: '4kb' }),
  asyncHandler(async (req, res) => {
    const settings = await loadPlanSettings(ENOV_SETTINGS);
    const secret = await resolvePublicPlanSecret(ENOV_SURFACE, settings.access_mode);
    if (!secret) return res.json({ ok: true, required: false });
    const { kind } = secret;
    const wording = accessSecretWording(kind);
    const via = req.body?.via === 'link' ? 'link' : 'form';
    if (via === 'link' && kind === 'password') {
      await logCodeAccessAttempt(req, ENOV_SURFACE, {
        granted: false,
        reason: CODE_ACCESS_REFUSAL_REASONS.linkDisabled,
        via,
        kind,
      });
      return res.status(403).json({ error: PASSWORD_LINK_REFUSED, access_kind: kind });
    }
    const code = String(req.body?.code || '').trim();
    if (!code) {
      await logCodeAccessAttempt(req, ENOV_SURFACE, {
        granted: false,
        reason: CODE_ACCESS_REFUSAL_REASONS.missing,
        via,
        kind,
      });
      return res.status(400).json({ error: wording.missing, access_kind: kind });
    }
    const valid = await bcrypt.compare(code, secret.hash).catch(() => false);
    if (!valid) {
      await logCodeAccessAttempt(req, ENOV_SURFACE, {
        granted: false,
        reason: CODE_ACCESS_REFUSAL_REASONS.invalid,
        via,
        kind,
      });
      return res.status(401).json({ error: wording.invalid, access_kind: kind });
    }
    await grantEnovPlanAccess(res, secret.hash);
    await logCodeAccessAttempt(req, ENOV_SURFACE, { granted: true, via, kind });
    res.json({ ok: true, required: true });
  }),
);

/** Déconnexion : oublie le laissez-passer (toujours `200`, comme le plan public). */
router.post(
  '/logout',
  asyncHandler(async (_req, res) => {
    enovPlanAccessGate.clear(res);
    const scope = normalizeLogoutClearSiteDataScope(
      await getSettingValue('privacy.logout_clear_site_data_scope', 'cache'),
    );
    applyClearSiteData(res, scope);
    res.json({ ok: true });
  }),
);

/** Réglages publics seuls (coquille : titre, message d'accueil, mode d'accès, mise en avant). */
router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const [settings, enov] = await Promise.all([
      loadPlanSettings(ENOV_SETTINGS),
      loadEnovHighlightSettings(),
    ]);
    const { map_id: _mapId, selectable_map_ids: _selectable, ...publicSettings } = settings;
    res.set('Cache-Control', `public, max-age=${ENOV_CONTENT_MAX_AGE_S}`);
    res.json({ ...publicSettings, enov });
  }),
);

/** Charge publique agrégée : carte, réglages, catégories, lieux (e-nov mis en avant). */
router.get(
  '/content',
  limitInlineAccessCode,
  asyncHandler(async (req, res) => {
    const settings = await loadPlanSettings(ENOV_SETTINGS);
    // Code porté par un lien (`?code=`, QR remis à un jury) ; jamais un mot de passe.
    const inlineCode = String(req.query.code || '').trim();
    let grantedInline = false;
    if (inlineCode) {
      const secret = await resolvePublicPlanSecret(ENOV_SURFACE, settings.access_mode);
      if (
        secret?.kind === 'code' &&
        (await bcrypt.compare(inlineCode, secret.hash).catch(() => false))
      ) {
        await grantEnovPlanAccess(res, secret.hash);
        grantedInline = true;
        await logCodeAccessAttempt(req, ENOV_SURFACE, { granted: true, via: 'link' });
      } else if (secret) {
        await logCodeAccessAttempt(req, ENOV_SURFACE, {
          granted: false,
          reason:
            secret.kind === 'password'
              ? CODE_ACCESS_REFUSAL_REASONS.linkDisabled
              : CODE_ACCESS_REFUSAL_REASONS.invalid,
          via: 'link',
          kind: secret.kind,
        });
      }
    }
    const granted =
      grantedInline || (await isEnovPlanAccessGranted(req, { accessMode: settings.access_mode }));
    if (!granted) {
      const kind = accessSecretKindForMode(settings.access_mode) || 'code';
      res.set('Cache-Control', 'no-store');
      return res.status(401).json({
        error: accessSecretWording(kind).required,
        access_required: true,
        access_kind: kind,
      });
    }
    const resolved = await resolvePlanMap(req.query.map_id, settings);
    if (!resolved.map) {
      const status = resolved.error === 'Carte introuvable' ? 400 : 404;
      return res.status(status).json({ error: resolved.error });
    }
    const mapId = String(resolved.map.id);
    res.set('Cache-Control', enovContentCacheControl(settings));
    const cached = enovContentCache.get(mapId);
    if (cached) return res.json(cached);
    const writesAtStart = enovContentCache.version();
    const enov = await loadEnovHighlightSettings();
    const payload = await buildPlanContent(resolved.map, settings, {
      surface: ENOV_SURFACE,
      enov,
    });
    enovContentCache.set(mapId, payload, writesAtStart);
    res.json(payload);
  }),
);

module.exports = router;
module.exports.enovContentCache = enovContentCache;
module.exports.ENOV_CONTENT_MAX_AGE_S = ENOV_CONTENT_MAX_AGE_S;
