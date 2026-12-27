'use strict';

/**
 * Parcours de carte (`/api/map-routes`, lot 8 du plan de convergence —
 * `docs/AUDIT_PLAN_LYAUTEY_2026-09.md` §8.6).
 *
 * Un parcours est une liste ordonnée de lieux : « les cinq endroits à voir », « le tour des
 * nouveaux professeurs ». Aucune validation, aucune progression enregistrée côté serveur —
 * la position dans le parcours vit sur l'appareil.
 *
 * Lecture **publique** (les parcours publiés, filtrés par surface) ; écriture réservée à
 * `zones.manage`, comme les lieux qu'ils enchaînent. L'export PDF imprime la liste des étapes
 * et un **QR code** vers le lien profond, à afficher à l'accueil.
 */

const express = require('express');
const crypto = require('node:crypto');
const PDFDocument = require('pdfkit');
// `qrcode` (MIT, https://github.com/soldair/node-qrcode) : générateur de QR code sans service
// tiers — l'affiche d'un établissement ne doit dépendre d'aucune API externe.
const QRCode = require('qrcode');

const { queryAll, queryOne, execute, withTransaction } = require('../database');
const { getSettingValue } = require('../lib/settings');
const { authenticate, requirePermission } = require('../middleware/requireTeacher');
const { canViewLocation, isLocationManager } = require('../lib/locationAudience');
const { isPedagoModuleOpenFor } = require('../lib/pedagoModuleGate');
const { visitContentRowIsPublicActive } = require('../lib/visitContentPublicActive');
const { resolveScopedMapFilter, canAccessMapId, MAP_OUT_OF_SCOPE } = require('../lib/mapAccess');
const asyncHandler = require('../lib/asyncHandler');
const { logAudit } = require('../lib/auditLog');
const {
  isPublicSurface,
  isVisibleOnSurface,
  readSurfaceQuery,
  normalizeSurfaceInput,
  stripDistinctionCategoriesOffSurface,
} = require('../lib/locationSurfaces');
const { attachCategoriesToEntity, loadCategoriesMap } = require('../lib/locationCategories');
const {
  isPlanAccessGranted,
  isEnovPlanAccessGranted,
  requirePlanAccess,
} = require('../lib/planAccess');
const { resolveStaffPlanViewer } = require('../lib/staffPlanAccess');
const {
  resolveSurfaceForRequest,
  allowedMapIdsForSurface,
  intersectSurfaceMapScope,
} = require('../lib/surfaceAccess');
const {
  ROUTE_AUDIENCE_MAX,
  ROUTE_TITLE_MAX,
  attachStepsToRoutes,
  normalizeRouteDescription,
  normalizeRouteSortOrder,
  normalizeRouteSteps,
  resolveRouteBaseUrl,
  routeDeepLink,
  serializeRouteRow,
  serializeSurfaceSet,
  slugifyRouteTitle,
} = require('../lib/mapRoutes');
const { mapExists } = require('../lib/mapQueries');

const router = express.Router();

const ROUTE_SELECT = `SELECT id, map_id, slug, title, description, audience, surfaces,
  is_published, sort_order
  FROM map_routes`;

const ROUTE_ORDER = ' ORDER BY sort_order ASC, title ASC';

/** Charge les parcours (avec leurs étapes) répondant à une clause SQL déjà paramétrée. */
async function loadRoutes(where, params) {
  const rows = await queryAll(
    `${ROUTE_SELECT}${where ? ` WHERE ${where}` : ''}${ROUTE_ORDER}`,
    params,
  );
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => '?').join(', ');
  const stepRows = await queryAll(
    `SELECT route_id, position, target_type, target_id, step_title, step_text
       FROM map_route_steps
      WHERE route_id IN (${placeholders})
      ORDER BY route_id, position`,
    ids,
  );
  return attachStepsToRoutes(rows.map(serializeRouteRow), stepRows);
}

/**
 * Catalogue public : ne sert que les étapes dont le lieu est visible pour le lecteur.
 * Même décision que `plan/content` et `visit/content` : audience du lieu (rôles **et**
 * groupes), audience héritée de ses catégories, masquage et catégories de la surface.
 * Sans les groupes et les catégories, `step_text` d'un lieu réservé à une classe — ou
 * seulement par sa catégorie — sortait de `GET /api/map-routes` alors que le lieu
 * lui-même restait absent de la carte.
 * Les gestionnaires (`zones.manage` / `map.manage_markers`) voient toutes les étapes.
 */
async function filterPublicRouteSteps(routes, auth, { surface } = {}) {
  if (!Array.isArray(routes) || routes.length === 0) return routes;
  if (isLocationManager(auth)) return routes;

  const zoneIds = new Set();
  const markerIds = new Set();
  for (const route of routes) {
    for (const step of route.steps || []) {
      if (step.target_type === 'zone') zoneIds.add(String(step.target_id));
      else if (step.target_type === 'marker') markerIds.add(String(step.target_id));
    }
  }
  const zoneIdList = [...zoneIds];
  const markerIdList = [...markerIds];
  const db = { queryAll };
  const [zones, markers, zoneCategories, markerCategories] = await Promise.all([
    zoneIdList.length
      ? queryAll(
          `SELECT z.id, z.visible_role_slugs, z.visible_group_ids, z.hidden_surfaces,
                  vz.is_active AS visit_is_active
             FROM zones z LEFT JOIN visit_zones vz ON vz.id = z.id
            WHERE z.id IN (${zoneIdList.map(() => '?').join(',')})`,
          zoneIdList,
        )
      : [],
    markerIdList.length
      ? queryAll(
          `SELECT m.id, m.visible_role_slugs, m.visible_group_ids, m.hidden_surfaces,
                  vm.is_active AS visit_is_active
             FROM map_markers m LEFT JOIN visit_markers vm ON vm.id = m.id
            WHERE m.id IN (${markerIdList.map(() => '?').join(',')})`,
          markerIdList,
        )
      : [],
    loadCategoriesMap(db, 'zone', zoneIdList),
    loadCategoriesMap(db, 'marker', markerIdList),
  ]);
  const publicSurface = !surface || isPublicSurface(surface);
  const visible = new Set();

  /** Lieu tel que la surface le voit, puis audience effective (lieu, sinon catégories). */
  function consider(row, kind, categories) {
    // Lieu coupé dans l'éditeur de la Visite : `GET /api/visit/content` ne le sert pas, le
    // parcours de la Visite n'en donne donc ni l'étape ni le texte.
    if (surface === 'visit' && !visitContentRowIsPublicActive(row)) return;
    let entity = attachCategoriesToEntity(row, categories.get(String(row.id)) || []);
    if (surface) {
      entity = stripDistinctionCategoriesOffSurface(entity, surface);
      if (!isVisibleOnSurface(entity, surface)) return;
    }
    if (!canViewLocation(entity, auth, { publicSurface })) return;
    visible.add(`${kind}:${row.id}`);
  }
  for (const row of zones) consider(row, 'zone', zoneCategories);
  for (const row of markers) consider(row, 'marker', markerCategories);

  return routes.map((route) => ({
    ...route,
    steps: (route.steps || []).filter((step) =>
      visible.has(`${String(step.target_type)}:${String(step.target_id)}`),
    ),
  }));
}

/** Remplace les étapes d'un parcours (une transaction : jamais de parcours à moitié réécrit). */
async function replaceSteps(routeId, steps) {
  await withTransaction(async (tx) => {
    await tx.execute('DELETE FROM map_route_steps WHERE route_id = ?', [routeId]);
    for (const step of steps) {
      await tx.execute(
        `INSERT INTO map_route_steps (route_id, position, target_type, target_id, step_title, step_text)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [routeId, step.position, step.target_type, step.target_id, step.step_title, step.step_text],
      );
    }
  });
}

/**
 * Les étapes visent-elles des lieux **réels de cette carte** ?
 *
 * Le couple `target_type` / `target_id` est polymorphe : aucune contrainte de clé étrangère ne
 * peut le tenir. Sans ce contrôle, l'API acceptait (201) un parcours de soixante étapes
 * pointant vers des identifiants inventés ou vers les lieux d'une autre carte — un parcours
 * qui s'affiche vide, sans que personne ait été prévenu
 * (`docs/AUDIT_PARCOURS_2026-09.md` §2.7). L'éditeur s'en garde déjà, mais il n'est pas la
 * seule porte.
 *
 * @param {string} mapId carte du parcours.
 * @param {Array<{ target_type: string, target_id: string }>} steps étapes déjà normalisées.
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
async function checkStepTargets(mapId, steps) {
  if (!steps || steps.length === 0) return { ok: true };
  const idsOf = (type) => [
    ...new Set(steps.filter((s) => s.target_type === type).map((s) => s.target_id)),
  ];
  const zoneIds = idsOf('zone');
  const markerIds = idsOf('marker');
  const [zones, markers] = await Promise.all([
    zoneIds.length
      ? queryAll(
          `SELECT id FROM zones WHERE map_id = ? AND id IN (${zoneIds.map(() => '?').join(',')})`,
          [mapId, ...zoneIds],
        )
      : [],
    markerIds.length
      ? queryAll(
          `SELECT id FROM map_markers WHERE map_id = ? AND id IN (${markerIds.map(() => '?').join(',')})`,
          [mapId, ...markerIds],
        )
      : [],
  ]);
  const known = new Set([
    ...zones.map((row) => `zone:${row.id}`),
    ...markers.map((row) => `marker:${row.id}`),
  ]);
  for (const [index, step] of steps.entries()) {
    if (known.has(`${step.target_type}:${step.target_id}`)) continue;
    return {
      ok: false,
      error: `Étape ${index + 1} : ce lieu n’existe pas sur cette carte`,
    };
  }
  return { ok: true };
}

/**
 * Garde de lecture du catalogue, **par surface**.
 *
 * Une surface se lit comme sa charge se lit. `plan` suit la garde du Plan Lyautey ; `visit`
 * est ouverte ; `map` (carte de travail) et `staff` (plan des personnels) ne le sont pas —
 * `PUBLIC_SURFACES` ne retient que `visit` et `plan`. Avant ce partage, la seule garde posée
 * était celle du plan : `GET /api/map-routes?surface=staff` (et `?surface=map`) servait à un
 * anonyme le titre, la description, le public visé et le **texte des étapes** de parcours
 * réservés aux personnels, quand `GET /api/staff-plan/content` répond 401 sur le même contenu
 * (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.1).
 *
 * @returns {Promise<{ auth: object|null }|null>} le lecteur à passer au filtre des étapes si la
 *   lecture est autorisée ; sinon `null`, la réponse est déjà écrite.
 */
async function guardSurfaceRead(req, res, surface) {
  if (!surface || surface === 'plan') {
    if (await isPlanAccessGranted(req)) return { auth: req.auth || null };
    res.status(401).json({ error: 'Code d’accès requis', access_required: true });
    return null;
  }
  if (surface === 'enov') {
    // Plan e-nov : même garde que sa charge (`/api/enov/content`).
    if (await isEnovPlanAccessGranted(req)) return { auth: req.auth || null };
    res.status(401).json({ error: 'Code d’accès requis', access_required: true });
    return null;
  }
  if (surface === 'staff') {
    const viewer = await resolveStaffPlanViewer(req);
    // Le porteur du code du plan des personnels n'a pas de compte : son lecteur est
    // **synthétique** (un rôle, aucune permission). C'est lui qui décide de l'audience des
    // étapes — `req.auth` (null) retirait des étapes légitimes (audit du 19/11/2026, C12).
    if (viewer.ok) return { auth: viewer.auth || req.auth || null };
    res.status(401).json({
      error: 'Connexion requise',
      auth_required: true,
      code_available: viewer.codeAvailable,
    });
    return null;
  }
  if (surface === 'map') {
    // La carte de travail est un écran interne : un compte suffit (c'est ce qu'exige déjà
    // l'application qui l'affiche), aucune permission particulière n'est demandée ici.
    if (req.auth?.userId) return { auth: req.auth };
    res.status(401).json({ error: 'Connexion requise', auth_required: true });
    return null;
  }
  // Même interrupteur que `GET /api/visit/content`.
  if (surface === 'visit' && !(await isPedagoModuleOpenFor('visit', req.auth))) {
    res.status(503).json({ error: 'Visite désactivée' });
    return null;
  }
  return { auth: req.auth || null };
}

/**
 * Catalogue : parcours publiés, filtrables par carte et par surface.
 *
 * Chaque surface porte la garde de sa propre charge (`guardSurfaceRead`). Sans `?surface=`,
 * c'est la surface du serveur (host et session) qui s'applique, garde et filtre compris. La
 * garde du Plan Lyautey ne s'applique donc qu'au catalogue du plan : `visit`
 * reste ouverte, et les surfaces internes `map` / `staff` demandent ce que demandent leurs
 * écrans. Sans ce partage, un établissement en `access_mode = code` fermait aussi la liste
 * destinée à la Visite (`docs/AUDIT_PARCOURS_2026-09.md` §2.2) — et, dans l'autre sens, les
 * surfaces internes restaient ouvertes à tous (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.1).
 */
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const mapId = req.query.map_id ? String(req.query.map_id).trim() : '';
    if (mapId && !(await mapExists(mapId))) {
      return res.status(400).json({ error: 'Carte introuvable' });
    }
    const surfaceQuery = readSurfaceQuery(req.query.surface);
    if (!surfaceQuery.ok) return res.status(400).json({ error: surfaceQuery.error });

    // Sans `?surface=`, la surface est celle que le serveur décide pour cette requête (host
    // et session), jamais « toutes » : auparavant, la seule garde était celle du plan et
    // aucun filtre de surface ne s'appliquait, si bien qu'un anonyme sur un plan ouvert — ou
    // le porteur du code du plan — recevait les parcours réservés aux personnels et à la
    // carte de travail.
    const surface = surfaceQuery.value || resolveSurfaceForRequest(req);
    const viewer = await guardSurfaceRead(req, res, surface);
    if (!viewer) return;

    const where = ['is_published = 1'];
    const params = [];
    // Périmètre cartes du compte : sans `map_id`, la liste est ramenée aux cartes autorisées.
    const scope = await resolveScopedMapFilter(req.auth || null, mapId);
    if (scope.forbidden) return res.status(403).json(MAP_OUT_OF_SCOPE);
    // …croisé avec les cartes que la **surface** a le droit de servir, comme les lieux
    // (`listLocations`). Sans ce croisement, un anonyme sur la Visite (ouverte) lisait les
    // parcours de la carte d'un plan fermé par code, textes d'étape compris (audit du
    // 19/11/2026, C1).
    const surfaceScope = intersectSurfaceMapScope(
      { allowedMapIds: await allowedMapIdsForSurface(surface) },
      scope.mapIds,
      mapId,
    );
    if (surfaceScope.notFound) return res.status(400).json({ error: 'Carte introuvable' });
    if (surfaceScope.mapIds) {
      if (surfaceScope.mapIds.length === 0) return res.json([]);
      where.push(`map_id IN (${surfaceScope.mapIds.map(() => '?').join(',')})`);
      params.push(...surfaceScope.mapIds);
    }
    where.push('FIND_IN_SET(?, surfaces) > 0');
    params.push(surface);
    const routes = await loadRoutes(where.join(' AND '), params);
    res.json(await filterPublicRouteSteps(routes, viewer.auth, { surface }));
  }),
);

/**
 * Vue de gestion : inclut les brouillons (permission `zones.manage`).
 *
 * Le **périmètre de cartes** du compte s'y applique comme au catalogue public : sans `map_id`,
 * la liste est ramenée aux cartes autorisées, et un `map_id` hors périmètre est refusé. Sans
 * effet pour les comptes qui portent `teacher.access` — ils sortent du périmètre par
 * construction (`lib/shared/mapScopeCore.js`) — mais la dissymétrie d'avant se lisait comme
 * une garde là où il n'y en avait pas (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.6 b).
 */
router.get(
  '/manage',
  requirePermission('zones.manage'),
  asyncHandler(async (req, res) => {
    const mapId = req.query.map_id ? String(req.query.map_id).trim() : '';
    if (mapId && !(await mapExists(mapId))) {
      return res.status(400).json({ error: 'Carte introuvable' });
    }
    const scope = await resolveScopedMapFilter(req.auth || null, mapId);
    if (scope.forbidden) return res.status(403).json(MAP_OUT_OF_SCOPE);
    if (!scope.mapIds) return res.json(await loadRoutes('', []));
    return res.json(
      await loadRoutes(`map_id IN (${scope.mapIds.map(() => '?').join(', ')})`, scope.mapIds),
    );
  }),
);

/**
 * Détail **public** par identifiant ou par slug (le lien profond porte le slug).
 *
 * Ne sert que les parcours **publiés** : un brouillon n'existe que dans la vue de gestion,
 * c'est ce qu'annoncent l'écran de réglages et `docs/reference/`. Le repli d'origine
 * (« le publié, sinon le premier venu ») livrait le brouillon à un visiteur anonyme qui
 * devinait le slug — celui-ci dérive du titre (`docs/AUDIT_PARCOURS_2026-09.md` §2.1).
 *
 * Et seulement les parcours publiés sur une **surface publique** (`visit`, `plan`). Ce
 * détail est la porte du lien profond imprimé : il passe la garde du plan, mais ne regardait
 * aucune surface, si bien qu'un parcours réservé à la carte de travail ou aux personnels s'y
 * lisait en entier, textes d'étape compris (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.1). Un
 * parcours interne répond ici **404**, comme un parcours inexistant : l'affiche périmée et le
 * parcours qui n'a jamais été public disent la même chose au visiteur.
 *
 * `?map_id=` lève l'ambiguïté quand deux cartes portent le même slug : il n'est unique que
 * par carte.
 *
 * **Aucun front ne l'appelle** : le plan lit ses parcours dans `/api/plan/content`, la Visite
 * dans `/api/visit/content`, la carte de travail dans le catalogue. Elle est conservée
 * délibérément — c'est un contrat public documenté (`docs/API.md`), la voie d'un lien profond
 * résolu côté serveur et d'une intégration tierce — mais c'est une porte ouverte sans usage
 * interne : toute évolution des parcours doit passer ici aussi
 * (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.6 a).
 */
/**
 * Surfaces servies par le détail public : celles que couvre sa garde (`requirePlanAccess`).
 * Le plan e-nov, public lui aussi, a son propre code de diffusion : un parcours publié sur
 * `enov` seulement ne passe donc pas par cette porte-ci (il sort dans `/api/enov/content`).
 */
const DETAIL_SURFACES = Object.freeze(['visit', 'plan']);

/**
 * Surface publique (parmi `DETAIL_SURFACES`) par laquelle ce parcours peut sortir : publiée
 * sur le parcours **et** autorisée à servir sa carte. Le plan d'abord (sa garde est déjà
 * passée par `requirePlanAccess`), puis la Visite. `null` si aucune.
 */
async function resolveDetailSurface(route, auth) {
  const published = new Set(Array.isArray(route?.surfaces) ? route.surfaces : []);
  for (const surface of ['plan', 'visit']) {
    if (!published.has(surface)) continue;
    if (surface === 'visit' && !(await isPedagoModuleOpenFor('visit', auth))) continue;
    const allowed = await allowedMapIdsForSurface(surface);
    if (allowed == null || allowed.includes(String(route.map_id))) return surface;
  }
  return null;
}

router.get(
  '/:idOrSlug',
  authenticate,
  requirePlanAccess,
  asyncHandler(async (req, res) => {
    const key = String(req.params.idOrSlug || '').trim();
    const mapId = req.query.map_id ? String(req.query.map_id).trim() : '';
    const where = [
      'is_published = 1',
      '(id = ? OR slug = ?)',
      `(${DETAIL_SURFACES.map(() => 'FIND_IN_SET(?, surfaces) > 0').join(' OR ')})`,
    ];
    const params = [key, key, ...DETAIL_SURFACES];
    if (mapId) {
      where.push('map_id = ?');
      params.push(mapId);
    }
    const [route] = await loadRoutes(where.join(' AND '), params);
    if (!route) return res.status(404).json({ error: 'Parcours introuvable' });
    // La carte du parcours doit être servie par l'une des surfaces publiques sur lesquelles
    // il est publié (audit du 19/11/2026, C1) : un parcours « visit » posé sur la carte
    // réservée au plan ne sort pas par la Visite. Sinon 404, comme un parcours inexistant.
    const surfaceServed = await resolveDetailSurface(route, req.auth);
    if (!surfaceServed) return res.status(404).json({ error: 'Parcours introuvable' });
    // Lien profond par slug : la carte du parcours est relue en base, pas déduite de l'URL.
    if (!(await canAccessMapId(req.auth || null, route.map_id))) {
      return res.status(403).json(MAP_OUT_OF_SCOPE);
    }
    const [filtered] = await filterPublicRouteSteps([route], req.auth, { surface: surfaceServed });
    res.json(filtered);
  }),
);

async function slugTaken(mapId, slug, exceptId = null) {
  const row = await queryOne(
    `SELECT id FROM map_routes WHERE map_id = ? AND slug = ?${exceptId ? ' AND id <> ?' : ''} LIMIT 1`,
    exceptId ? [mapId, slug, exceptId] : [mapId, slug],
  );
  return !!row;
}

router.post(
  '/',
  requirePermission('zones.manage'),
  asyncHandler(async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Titre requis' });
    if (title.length > ROUTE_TITLE_MAX) {
      return res.status(400).json({ error: `Titre trop long (${ROUTE_TITLE_MAX} maximum)` });
    }
    const mapId = String(req.body?.map_id || '').trim();
    if (!mapId) return res.status(400).json({ error: 'map_id requis' });
    if (!(await mapExists(mapId))) return res.status(400).json({ error: 'Carte introuvable' });

    const slug = slugifyRouteTitle(req.body?.slug || title);
    if (!slug) return res.status(400).json({ error: 'Slug invalide (lettres ou chiffres requis)' });
    if (await slugTaken(mapId, slug)) {
      return res.status(409).json({ error: 'Un parcours porte déjà ce slug sur cette carte' });
    }
    const surfaces = normalizeSurfaceInput(req.body?.surfaces);
    if (!surfaces.ok) return res.status(400).json({ error: surfaces.error });
    const steps = normalizeRouteSteps(req.body?.steps);
    if (!steps.ok) return res.status(400).json({ error: steps.error });
    const targets = await checkStepTargets(mapId, steps.value);
    if (!targets.ok) return res.status(400).json({ error: targets.error });
    const description = normalizeRouteDescription(req.body?.description);
    if (!description.ok) return res.status(400).json({ error: description.error });

    const sortOrder = normalizeRouteSortOrder(req.body?.sort_order);
    if (!sortOrder.ok) return res.status(400).json({ error: sortOrder.error });
    const id = crypto.randomUUID();
    await execute(
      `INSERT INTO map_routes
        (id, map_id, slug, title, description, audience, surfaces, is_published, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        mapId,
        slug,
        title,
        description.value === undefined ? null : description.value,
        String(req.body?.audience || '')
          .trim()
          .slice(0, ROUTE_AUDIENCE_MAX),
        // Défaut aligné sur l'éditeur (`EMPTY_ROUTE_DRAFT`) : Carte + Visite + Plan.
        serializeSurfaceSet(surfaces.value === null ? ['map', 'visit', 'plan'] : surfaces.value),
        req.body?.is_published ? 1 : 0,
        sortOrder.value === undefined ? 100 : sortOrder.value,
      ],
    );
    if (steps.value) await replaceSteps(id, steps.value);
    await logAudit('map_route_create', 'map_route', id, 'Parcours créé', {
      req,
      payload: { title, slug, map_id: mapId },
    });
    const [created] = await loadRoutes('id = ?', [id]);
    res.status(201).json(created);
  }),
);

/**
 * Modification. `map_id` n'est **pas** modifiable : un parcours reste sur la carte où il est
 * né, ses étapes ne pointent que vers les lieux de cette carte. Un `map_id` envoyé ici est
 * ignoré (documenté dans `docs/API.md`) ; pour déplacer un parcours, on le recrée.
 */
router.put(
  '/:id',
  requirePermission('zones.manage'),
  asyncHandler(async (req, res) => {
    const current = await queryOne(`${ROUTE_SELECT} WHERE id = ? LIMIT 1`, [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Parcours introuvable' });

    const title =
      req.body?.title !== undefined ? String(req.body.title).trim() : String(current.title);
    if (!title) return res.status(400).json({ error: 'Titre requis' });
    if (title.length > ROUTE_TITLE_MAX) {
      return res.status(400).json({ error: `Titre trop long (${ROUTE_TITLE_MAX} maximum)` });
    }
    // Champ « Identifiant du lien » **effacé** : on le re-dérive du titre, comme à la création
    // et comme l'annonce le champ (« laissé vide : dérivé du titre »). L'éditeur envoie le
    // champ à chaque enregistrement, vide compris : le repli d'origine portait sur l'absence
    // du champ, si bien qu'effacer l'identifiant valait 400 sans dire quoi faire
    // (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.3).
    const slugInput = req.body?.slug;
    const slug =
      slugInput === undefined
        ? String(current.slug)
        : slugifyRouteTitle(String(slugInput).trim() ? slugInput : title);
    if (!slug) return res.status(400).json({ error: 'Slug invalide (lettres ou chiffres requis)' });
    if (await slugTaken(current.map_id, slug, current.id)) {
      return res.status(409).json({ error: 'Un parcours porte déjà ce slug sur cette carte' });
    }
    const surfaces = normalizeSurfaceInput(req.body?.surfaces);
    if (!surfaces.ok) return res.status(400).json({ error: surfaces.error });
    const steps = normalizeRouteSteps(req.body?.steps);
    if (!steps.ok) return res.status(400).json({ error: steps.error });
    const targets = await checkStepTargets(String(current.map_id), steps.value);
    if (!targets.ok) return res.status(400).json({ error: targets.error });
    const description = normalizeRouteDescription(req.body?.description);
    if (!description.ok) return res.status(400).json({ error: description.error });
    const sortOrder = normalizeRouteSortOrder(req.body?.sort_order);
    if (!sortOrder.ok) return res.status(400).json({ error: sortOrder.error });

    await execute(
      `UPDATE map_routes
          SET slug = ?, title = ?, description = ?, audience = ?, surfaces = ?,
              is_published = ?, sort_order = ?
        WHERE id = ?`,
      [
        slug,
        title,
        description.value === undefined ? current.description : description.value,
        req.body?.audience !== undefined
          ? String(req.body.audience).trim().slice(0, ROUTE_AUDIENCE_MAX)
          : current.audience,
        serializeSurfaceSet(surfaces.value === null ? current.surfaces : surfaces.value),
        req.body?.is_published !== undefined
          ? req.body.is_published
            ? 1
            : 0
          : current.is_published,
        sortOrder.value === undefined ? current.sort_order : sortOrder.value,
        current.id,
      ],
    );
    // `steps` omis = étapes conservées ; fourni = remplacement complet (l'éditeur envoie
    // toujours la liste entière après un glisser-déposer).
    if (steps.value) await replaceSteps(current.id, steps.value);
    await logAudit('map_route_update', 'map_route', current.id, 'Parcours modifié', {
      req,
      payload: { title, slug },
    });
    const [updated] = await loadRoutes('id = ?', [current.id]);
    res.json(updated);
  }),
);

router.delete(
  '/:id',
  requirePermission('zones.manage'),
  asyncHandler(async (req, res) => {
    const current = await queryOne('SELECT id, map_id, title FROM map_routes WHERE id = ?', [
      req.params.id,
    ]);
    if (!current) return res.status(404).json({ error: 'Parcours introuvable' });
    // Les étapes partent en cascade (contrainte de clé étrangère).
    await execute('DELETE FROM map_routes WHERE id = ?', [current.id]);
    await logAudit('map_route_delete', 'map_route', current.id, 'Parcours supprimé', {
      req,
      payload: { title: current.title },
    });
    res.json({ ok: true });
  }),
);

/** Libellé d'une étape : son titre propre, sinon le nom du lieu visé. */
async function resolveStepLabels(steps) {
  const zoneIds = steps.filter((s) => s.target_type === 'zone').map((s) => s.target_id);
  const markerIds = steps.filter((s) => s.target_type === 'marker').map((s) => s.target_id);
  const [zones, markers] = await Promise.all([
    zoneIds.length
      ? queryAll(`SELECT id, name FROM zones WHERE id IN (${zoneIds.map(() => '?').join(',')})`, [
          ...zoneIds,
        ])
      : [],
    markerIds.length
      ? queryAll(
          `SELECT id, label FROM map_markers WHERE id IN (${markerIds.map(() => '?').join(',')})`,
          [...markerIds],
        )
      : [],
  ]);
  const names = new Map();
  for (const zone of zones) names.set(`zone:${zone.id}`, String(zone.name || ''));
  for (const marker of markers) names.set(`marker:${marker.id}`, String(marker.label || ''));
  return steps.map((step) => ({
    ...step,
    place_name: names.get(`${step.target_type}:${step.target_id}`) || '',
  }));
}

/**
 * Export PDF d'un parcours : une page, la liste des étapes, et un **QR code** vers le lien
 * profond du plan. Pensé pour être imprimé et affiché à l'accueil — un visiteur scanne et
 * arrive directement sur le parcours, sans rien installer.
 */
router.get(
  '/:id/pdf',
  requirePermission('zones.manage'),
  asyncHandler(async (req, res) => {
    const [route] = await loadRoutes('id = ?', [req.params.id]);
    if (!route) return res.status(404).json({ error: 'Parcours introuvable' });
    const steps = await resolveStepLabels(route.steps);

    // Le QR code doit mener au **plan**, pas à la console d'où l'export est lancé : on prend
    // d'abord `?base_url=`, puis le réglage `ui.plan.public_base_url`, et seulement en dernier
    // recours l'hôte de la requête.
    const baseUrl = resolveRouteBaseUrl({
      query: req.query.base_url,
      setting: await getSettingValue('ui.plan.public_base_url', ''),
      request: `${req.protocol}://${req.get('host')}`,
    });
    const link = routeDeepLink(baseUrl, route.slug);
    const qrDataUrl = await QRCode.toDataURL(link, { margin: 1, width: 320 });
    // Une affiche part vivre hors de l'application : on garde trace de qui l'a tirée, et vers
    // quel lien, pour retrouver l'origine d'un QR code qui traîne à l'accueil.
    await logAudit('map_route_pdf_export', 'map_route', route.id, 'Affiche PDF exportée', {
      req,
      payload: { title: route.title, slug: route.slug, link },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="parcours-${route.slug || route.id}.pdf"`,
    );
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    doc.pipe(res);

    doc.fontSize(22).text(route.title, { align: 'left' });
    if (route.audience) doc.moveDown(0.2).fontSize(12).fillColor('#4f5f55').text(route.audience);
    if (route.description)
      doc.moveDown(0.4).fontSize(11).fillColor('#1f2a22').text(route.description);

    doc.moveDown(1).fillColor('#1f2a22').fontSize(14).text('Étapes');
    doc.moveDown(0.3);
    steps.forEach((step, index) => {
      const heading = step.step_title || step.place_name || `Étape ${index + 1}`;
      doc.fontSize(12).text(`${index + 1}. ${heading}`);
      if (step.place_name && step.step_title && step.place_name !== step.step_title) {
        doc.fontSize(10).fillColor('#4f5f55').text(`    ${step.place_name}`);
      }
      if (step.step_text) doc.fontSize(10).fillColor('#4f5f55').text(`    ${step.step_text}`);
      doc.fillColor('#1f2a22').moveDown(0.3);
    });
    if (steps.length === 0) {
      doc.fontSize(11).fillColor('#4f5f55').text('Ce parcours n’a pas encore d’étape.');
    }

    doc.moveDown(1).fillColor('#1f2a22').fontSize(12).text('Ouvrir ce parcours sur un téléphone :');
    doc.fontSize(10).fillColor('#2d6a4f').text(link);
    const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');
    doc.image(qrBuffer, { width: 160 });
    doc.end();
  }),
);

module.exports = router;
