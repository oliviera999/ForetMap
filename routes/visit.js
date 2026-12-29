const express = require('express');
const { queryAll, queryOne, execute, getDataWriteVersion } = require('../database');
const { createVisitContentCache } = require('../lib/visitContentCache');
const { listPublishedVisitMascotPacks } = require('../lib/visitMascotRegistry');
const { getVisitMascotSettings } = require('../lib/settings');
const { FULL_PACKS_KEY, withVisitContentMascots } = require('../lib/visitContentMascots');
const { listPublishedVisitMascotPackUuids } = require('../lib/visitMascotPackThumbnail');
const { recordAnonymousSeen, readAnonymousTotals } = require('../lib/visitAnonymousCounters');
const { createSignedCookieGate, resolveCookieSecret } = require('../lib/accessGate');
const { requirePermission, JWT_SECRET, authenticate } = require('../middleware/requireTeacher');
const { logRouteError } = require('../lib/routeLog');
const asyncHandler = require('../lib/asyncHandler');
const { visitContentRowIsPublicActive } = require('../lib/visitContentPublicActive');
const { filterLocationsForViewer, canViewLocation } = require('../lib/locationAudience');
const {
  loadZoneSpeciesMap,
  loadMarkerSpeciesMap,
  attachSpeciesToEntity,
} = require('../lib/speciesJunction');
const {
  loadCategoriesMap,
  attachCategoriesToEntity,
  listCategories,
} = require('../lib/locationCategories');
const { loadLocationNotesMap, attachNotesToEntity } = require('../lib/locationNotes');
const {
  listSpeciesForMap,
  summarizePresence,
  serializePresenceEntry,
} = require('../lib/biodiv/presenceService');
const {
  nowIso,
  resolveVisitMapId,
  resolveVisitMapIdForViewer,
  mapExists,
} = require('../lib/visitRouteShared');
const {
  sanitizeTargetType,
  sanitizeTargetId,
  serializeVisitMedia,
  resolveVisitEditorialBlocksForContentRow,
  pickNewestMapPhotoByTarget,
  serializeMapLeadPhoto,
  serializeMapExtraPhotos,
  ratioPct,
} = require('../lib/visitContentHelpers');
const { attachStepsToRoutes, serializeRouteRow } = require('../lib/mapRoutes');
const { resolveSurfaceForRequest } = require('../lib/surfaceAccess');
const {
  isVisibleOnSurface,
  stripDistinctionCategoriesOffSurface,
} = require('../lib/locationSurfaces');

const { requirePedagoModuleOrManager } = require('../lib/pedagoModuleGate');

const router = express.Router();

/**
 * Module Visite éteint : contenu et progression fermés à qui ne gère pas la Visite. Les mascottes
 * et les photos restent servies : d'autres écrans (profil, carte) s'en servent.
 */
const requireVisitOpen = requirePedagoModuleOrManager('visit', 'Visite désactivée');

/** Contenu public de visite : agrégat coûteux, non authentifié, éditorial (voir le module). */
const visitContentCache = createVisitContentCache({ writeVersion: getDataWriteVersion });

const ANON_COOKIE_NAME = 'anon_visit_token';
const ANON_TTL_SECONDS = 24 * 60 * 60;

/**
 * Cookie de progression anonyme : garde signée partagée (`lib/accessGate.js`, lot 1).
 * Comportement inchangé : HMAC-SHA256, `VISIT_COOKIE_SECRET` obligatoire en production,
 * repli sur `JWT_SECRET` en développement, HttpOnly + SameSite=Lax + Secure en production.
 */
const anonVisitGate = createSignedCookieGate({
  name: ANON_COOKIE_NAME,
  ttlSeconds: ANON_TTL_SECONDS,
  secret: () =>
    resolveCookieSecret({
      envVar: 'VISIT_COOKIE_SECRET',
      devFallback: () => JWT_SECRET || 'visit-dev-secret-change-me',
    }),
});

function readOrCreateAnonToken(req, res) {
  return anonVisitGate.readOrCreate(req, res);
}

async function cleanupAnonymousSeen() {
  await execute(
    'DELETE FROM visit_seen_anonymous WHERE updated_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)',
  );
}

async function visitTargetExists(targetType, targetId) {
  if (targetType === 'zone') {
    const row = await queryOne('SELECT id FROM visit_zones WHERE id = ? LIMIT 1', [targetId]);
    return !!row;
  }
  const row = await queryOne('SELECT id FROM visit_markers WHERE id = ? LIMIT 1', [targetId]);
  return !!row;
}

router.get(
  '/stats',
  requirePermission('stats.read.all'),
  asyncHandler(async (req, res) => {
    await cleanupAnonymousSeen();

    const activeRow = await queryOne(
      `SELECT
       (SELECT COUNT(*) FROM visit_zones WHERE is_active = 1) AS active_zones,
       (SELECT COUNT(*) FROM visit_markers WHERE is_active = 1) AS active_markers`,
    );
    const activeZones = Number(activeRow?.active_zones || 0);
    const activeMarkers = Number(activeRow?.active_markers || 0);
    const activeTargetsTotal = activeZones + activeMarkers;

    const activeTargetsFilter = '(z.id IS NOT NULL OR m.id IS NOT NULL)';
    const studentSessions = await queryOne(
      `SELECT
       COUNT(*) AS sessions,
       COALESCE(SUM(grouped.seen_count), 0) AS seen_actions,
       COALESCE(SUM(CASE WHEN grouped.seen_count >= ? THEN 1 ELSE 0 END), 0) AS completed_visits
     FROM (
       SELECT s.student_id AS session_id, COUNT(*) AS seen_count
       FROM visit_seen_students s
       LEFT JOIN visit_zones z ON s.target_type = 'zone' AND z.id = s.target_id AND z.is_active = 1
       LEFT JOIN visit_markers m ON s.target_type = 'marker' AND m.id = s.target_id AND m.is_active = 1
       WHERE ${activeTargetsFilter}
       GROUP BY s.student_id
     ) grouped`,
      [activeTargetsTotal],
    );

    const anonymousSessions = await queryOne(
      `SELECT
       COUNT(*) AS sessions,
       COALESCE(SUM(grouped.seen_count), 0) AS seen_actions,
       COALESCE(SUM(CASE WHEN grouped.seen_count >= ? THEN 1 ELSE 0 END), 0) AS completed_visits
     FROM (
       SELECT s.anon_token AS session_id, COUNT(*) AS seen_count
       FROM visit_seen_anonymous s
       LEFT JOIN visit_zones z ON s.target_type = 'zone' AND z.id = s.target_id AND z.is_active = 1
       LEFT JOIN visit_markers m ON s.target_type = 'marker' AND m.id = s.target_id AND m.is_active = 1
       WHERE s.updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)
         AND ${activeTargetsFilter}
       GROUP BY s.anon_token
     ) grouped`,
      [activeTargetsTotal],
    );

    const students = {
      sessions: Number(studentSessions?.sessions || 0),
      seen_actions: Number(studentSessions?.seen_actions || 0),
      completed_visits: Number(studentSessions?.completed_visits || 0),
    };
    const anonymous = {
      sessions: Number(anonymousSessions?.sessions || 0),
      seen_actions: Number(anonymousSessions?.seen_actions || 0),
      completed_visits: Number(anonymousSessions?.completed_visits || 0),
    };
    const sessionsTotal = students.sessions + anonymous.sessions;
    const seenActionsTotal = students.seen_actions + anonymous.seen_actions;
    const completedVisitsTotal = students.completed_visits + anonymous.completed_visits;
    const completionRatePct = ratioPct(seenActionsTotal, sessionsTotal * activeTargetsTotal);
    const completedVisitsRatePct = ratioPct(completedVisitsTotal, sessionsTotal);

    // Compteurs agrégés (migration 374) : seule mesure anonyme qui survit à la purge de 24 h.
    const anonymousLast30Days = await readAnonymousTotals({ queryAll, execute }, 30);

    return res.json({
      generated_at: nowIso(),
      active_targets: {
        total: activeTargetsTotal,
        zones: activeZones,
        markers: activeMarkers,
      },
      kpis: {
        sessions_total: sessionsTotal,
        completed_visits_total: completedVisitsTotal,
        seen_actions_total: seenActionsTotal,
        completion_rate_pct: completionRatePct,
        completed_visits_rate_pct: completedVisitsRatePct,
      },
      breakdown: {
        students: {
          ...students,
          completion_rate_pct: ratioPct(
            students.seen_actions,
            students.sessions * activeTargetsTotal,
          ),
          completed_visits_rate_pct: ratioPct(students.completed_visits, students.sessions),
        },
        anonymous: {
          ...anonymous,
          completion_rate_pct: ratioPct(
            anonymous.seen_actions,
            anonymous.sessions * activeTargetsTotal,
          ),
          completed_visits_rate_pct: ratioPct(anonymous.completed_visits, anonymous.sessions),
        },
        anonymous_last_30_days: anonymousLast30Days,
      },
    });
  }),
);

/**
 * Espèces d'une zone / d'un repère pour le contenu **public** de visite :
 * `species` (id, nom, emoji — de quoi ouvrir la fiche catalogue), `species_ids` et
 * `living_beings_list`, lus dans la jonction seule. L'ancien nom mono-espèce
 * (`zones.current_plant`, `map_markers.plant_name`) n'est plus lu (piste C de l'audit du
 * 25/09/2026, § 3.5, temps T1 ; reprise des noms : migration 306).
 *
 * Chaque espèce porte aussi `is_featured` (espèce phare de la carte) et `validation_status`
 * (certitude au registre, `null` hors registre), lus dans les espèces du site : la fiche du
 * lieu les range au collège (phares d'abord, « à chercher » en dernier) sans autre requête,
 * Visite invitée comprise. Rien de nouveau n'est publié : `site_species` les porte déjà.
 *
 * @param {object} row ligne de `visit_zones` / `visit_markers` déjà sérialisée
 * @param {Array<{id: number, name: string, emoji: string}>|undefined} speciesRows jonction
 * @param {Map<number, { is_featured: boolean, validation_status: string|null }>} [registryByPlantId]
 */
function withVisitLocationSpecies(row, speciesRows, registryByPlantId = new Map()) {
  const next = attachSpeciesToEntity(row, speciesRows || []);
  next.species = next.species.map((sp) => {
    const registry = registryByPlantId.get(Number(sp.id));
    return {
      ...sp,
      is_featured: Boolean(registry && registry.is_featured),
      validation_status: registry ? registry.validation_status : null,
    };
  });
  return next;
}

/** Index fiche → registre de la carte, tiré des espèces du site (`listSpeciesForMap`). */
function registryByPlantIdFromSiteSpecies(siteSpecies) {
  const index = new Map();
  for (const entry of siteSpecies || []) {
    if (!entry || !entry.registry) continue;
    index.set(Number(entry.plant_id), {
      is_featured: Boolean(entry.registry.is_featured),
      validation_status: entry.registry.validation_status ?? null,
    });
  }
  return index;
}

/**
 * Le lieu de **carte** reste-t-il lisible par ce lecteur ? La Visite peut restreindre un lieu
 * (audience de `visit_*`), jamais l'ouvrir au-delà de la carte : un lieu réservé aux
 * personnels sur la carte l'est aussi en Visite. Avant ce contrôle, le `COALESCE` laissait
 * l'audience de la Visite remplacer celle de la carte — et l'éditeur de Visite écrit `'[]'`
 * pour « aucune restriction », si bien qu'un lieu réservé sur la carte était servi à
 * l'anonyme.
 */
function mapAudienceAllows(row, auth) {
  return canViewLocation(
    {
      ...row,
      visible_role_slugs: row.map_visible_role_slugs,
      visible_group_ids: row.map_visible_group_ids,
    },
    auth,
    { publicSurface: true },
  );
}

/** Retire l'audience de carte de la réponse : elle ne sert qu'au filtre ci-dessus. */
function withoutMapAudience(row) {
  const { map_visible_role_slugs: _roles, map_visible_group_ids: _groups, ...rest } = row;
  return rest;
}

/** Filtre audience par rôle après cache (le cache conserve les champs bruts). */
function projectVisitContentForViewer(payload, auth) {
  if (!payload || typeof payload !== 'object') return payload;
  const zones = filterLocationsForViewer(
    (payload.zones || []).filter((row) => mapAudienceAllows(row, auth)).map(withoutMapAudience),
    auth,
    { publicSurface: true },
  );
  const markers = filterLocationsForViewer(
    (payload.markers || []).filter((row) => mapAudienceAllows(row, auth)).map(withoutMapAudience),
    auth,
    { publicSurface: true },
  );
  const visibleKeys = new Set([
    ...zones.map((z) => `zone:${z.id}`),
    ...markers.map((m) => `marker:${m.id}`),
  ]);
  const routes = (payload.routes || []).map((route) => ({
    ...route,
    steps: (route.steps || []).filter((step) =>
      visibleKeys.has(`${String(step.target_type)}:${String(step.target_id)}`),
    ),
  }));
  // Espèces du site : la présence est la même pour tous, mais un lieu que ce lecteur ne voit
  // pas (réservé, masqué, absent de la visite) n'est pas nommé.
  const siteSpecies = (payload.site_species || []).map((entry) => ({
    ...entry,
    zones: (entry.zones || []).filter((p) => visibleKeys.has(`zone:${p.id}`)),
    markers: (entry.markers || []).filter((p) => visibleKeys.has(`marker:${p.id}`)),
  }));
  return {
    ...payload,
    zones,
    markers,
    routes,
    site_species: siteSpecies,
  };
}

/** Projection par lecteur, puis mascottes allégées (guide par défaut relu à chaque réponse). */
async function respondVisitContent(payload, auth) {
  let defaultId = '';
  try {
    defaultId = (await getVisitMascotSettings()).defaultId;
  } catch (_) {
    defaultId = '';
  }
  return withVisitContentMascots(projectVisitContentForViewer(payload, auth), defaultId);
}

router.get(
  '/content',
  authenticate,
  requireVisitOpen,
  asyncHandler(async (req, res) => {
    // Liste blanche de la Visite : une carte réservée à une surface gardée n'y est pas
    // servie (`docs/AUDIT_SECURITE_2026-09-22.md`, lot B).
    const visitMap = await resolveVisitMapIdForViewer(req.query.map_id, req.auth, {
      surface: resolveSurfaceForRequest(req),
    });
    if (visitMap.error) return res.status(400).json({ error: visitMap.error });
    const mapId = visitMap.mapId;
    // Version relevée avant les lectures : une écriture concurrente empêche la mise en cache.
    const cacheSlot = visitContentCache.lookup(mapId);
    if (cacheSlot.value) return res.json(await respondVisitContent(cacheSlot.value, req.auth));
    if (!(await mapExists(mapId))) return res.status(400).json({ error: 'Carte introuvable' });

    // Requêtes indépendantes : lancées ensemble plutôt qu'en file (huit allers-retours
    // séquentiels sur un endpoint public, c'est autant de latence et de temps de connexion
    // MySQL retenue).
    // Audience : source de vérité = visit_* ; COALESCE vers la carte si pas encore
    // synchronisé (transition post-migration 240). Filtrage via filterLocationsForViewer.
    // Identité (nom, forme, position, emoji) lue sur la carte, seule source des lieux
    // (`lib/visitMapMirror.js`) : une ligne visite sans lieu de carte n'est jamais servie.
    const zonesPromise = queryAll(
      `SELECT
       z.id, zm.map_id, zm.name, zm.points, zm.edit_revision AS edit_revision,
       zm.description AS description,
       zm.color AS color,
       zm.emoji AS emoji,
       zm.hidden_surfaces AS hidden_surfaces,
       COALESCE(z.visible_role_slugs, zm.visible_role_slugs) AS visible_role_slugs,
       COALESCE(z.visible_group_ids, zm.visible_group_ids) AS visible_group_ids,
       zm.visible_role_slugs AS map_visible_role_slugs,
       zm.visible_group_ids AS map_visible_group_ids,
       z.subtitle AS visit_subtitle,
       z.short_description AS visit_short_description,
       z.details_title AS visit_details_title,
       z.details_text AS visit_details_text,
       z.body_json AS visit_body_json,
       z.is_active AS visit_is_active,
       z.sort_order AS visit_sort_order
     FROM visit_zones z
     INNER JOIN zones zm ON zm.id = z.id
     WHERE zm.map_id = ?
     ORDER BY z.sort_order ASC, zm.name ASC`,
      [mapId],
    );

    const markersPromise = queryAll(
      `SELECT
       m.id, mm.map_id, mm.x_pct, mm.y_pct, mm.label, mm.emoji, mm.edit_revision AS edit_revision,
       mm.note AS note,
       mm.hidden_surfaces AS hidden_surfaces,
       COALESCE(m.visible_role_slugs, mm.visible_role_slugs) AS visible_role_slugs,
       COALESCE(m.visible_group_ids, mm.visible_group_ids) AS visible_group_ids,
       mm.visible_role_slugs AS map_visible_role_slugs,
       mm.visible_group_ids AS map_visible_group_ids,
       m.subtitle AS visit_subtitle,
       m.short_description AS visit_short_description,
       m.details_title AS visit_details_title,
       m.details_text AS visit_details_text,
       m.body_json AS visit_body_json,
       m.is_active AS visit_is_active,
       m.sort_order AS visit_sort_order
     FROM visit_markers m
     INNER JOIN map_markers mm ON mm.id = m.id
     WHERE mm.map_id = ?
     ORDER BY m.sort_order ASC, mm.label ASC`,
      [mapId],
    );

    const mediaPromise = queryAll(
      `SELECT vm.id, vm.target_type, vm.target_id, vm.image_url, vm.image_path, vm.caption, vm.sort_order
     FROM visit_media vm
     WHERE (vm.target_type = 'zone' AND vm.target_id IN (SELECT id FROM visit_zones WHERE map_id = ?))
        OR (vm.target_type = 'marker' AND vm.target_id IN (SELECT id FROM visit_markers WHERE map_id = ?))
     ORDER BY vm.sort_order ASC, vm.id ASC`,
      [mapId, mapId],
    );

    const zoneMapPhotosPromise = queryAll(
      `SELECT zp.zone_id AS target_id, zp.id, zp.caption, zp.uploaded_at, zp.sort_order, zp.image_path
       FROM zone_photos zp
       INNER JOIN visit_zones vz ON vz.id = zp.zone_id AND vz.map_id = ?
       ORDER BY zp.zone_id ASC, zp.sort_order ASC, zp.id ASC`,
      [mapId],
    );

    const markerMapPhotosPromise = queryAll(
      `SELECT mp.marker_id AS target_id, mp.id, mp.caption, mp.uploaded_at, mp.sort_order, mp.image_path
       FROM marker_photos mp
       INNER JOIN visit_markers vm ON vm.id = mp.marker_id AND vm.map_id = ?
       ORDER BY mp.marker_id ASC, mp.sort_order ASC, mp.id ASC`,
      [mapId],
    );

    const tutorialsPromise = queryAll(
      `SELECT
       t.id, t.title, t.slug, t.type, t.summary, t.cover_image_url, t.source_url, t.source_file_path,
       vt.sort_order
     FROM visit_tutorials vt
     JOIN tutorials t ON t.id = vt.tutorial_id
     WHERE vt.map_id = ? AND vt.is_active = 1 AND t.is_active = 1
     ORDER BY vt.sort_order ASC, t.sort_order ASC, t.title ASC`,
      [mapId],
    );

    /**
     * Zones d'infrastructure (bâtiment, mare, compostage…) : le volet biodiversité les
     * ignore, comme sur la carte (`isInfrastructureLocation`). La colonne miroir
     * `zones.special` existe encore, mais la source de vérité est la catégorie affectée —
     * on la lit donc directement plutôt que de dépendre d'une resynchronisation.
     */
    const infrastructureZoneIdsPromise = queryAll(
      `SELECT DISTINCT zc.zone_id
         FROM zone_categories zc
         JOIN location_categories c ON c.id = zc.category_id
        WHERE c.is_infrastructure = 1
          AND zc.zone_id IN (SELECT id FROM visit_zones WHERE map_id = ?)`,
      [mapId],
    );

    /**
     * Espèces du lieu (table de jonction) : c'est **la** donnée qui manquait au contenu
     * public. Jusqu'ici le volet « Biodiversité » de la visite se reconstruisait côté
     * client depuis `GET /api/zones` + `GET /api/markers` — hors de portée d'un visiteur
     * invité, qui n'avait donc aucune biodiversité.
     */
    const zoneSpeciesPromise = zonesPromise.then((rows) =>
      loadZoneSpeciesMap(
        { queryAll },
        (rows || []).map((r) => r.id),
      ),
    );
    const markerSpeciesPromise = markersPromise.then((rows) =>
      loadMarkerSpeciesMap(
        { queryAll },
        (rows || []).map((r) => r.id),
      ),
    );

    // Packs publiés : **tous**, sans filtre de carte — une mascotte n'appartient plus
    // à une carte (migration `176_visit_mascot_packs_drop_map.sql`), et le registre
    // public `GET /api/visit/mascots` les expose déjà ainsi. Un échec de cette seule
    // requête ne doit pas priver le visiteur du reste du contenu (comportement d'origine).
    // Seuls les packs **proposés dans la Visite** (`visit_listed`, migration 374) : la
    // publication sert aussi G&L, qui ne lit pas cette case.
    const packRowsPromise = listPublishedVisitMascotPacks({ visitListedOnly: true }).catch(
      (packErr) => {
        logRouteError(packErr, req);
        return null;
      },
    );

    // UUID des packs (dossier de leur vignette) : un échec ne coûte que les vignettes.
    const packUuidsPromise = listPublishedVisitMascotPackUuids({ queryAll }).catch((uuidErr) => {
      logRouteError(uuidErr, req);
      return null;
    });

    /** Parcours publiés sur la surface Visite (mêmes tables que le Plan / la carte). */
    const routeRowsPromise = queryAll(
      `SELECT id, map_id, slug, title, description, audience, surfaces,
              is_published, sort_order
         FROM map_routes
        WHERE map_id = ? AND is_published = 1 AND FIND_IN_SET('visit', surfaces) > 0
        ORDER BY sort_order ASC, title ASC`,
      [mapId],
    ).catch((routeErr) => {
      logRouteError(routeErr, req);
      return [];
    });
    const routeStepsPromise = routeRowsPromise.then((rows) => {
      if (!rows || rows.length === 0) return [];
      const ids = rows.map((r) => r.id);
      return queryAll(
        `SELECT route_id, position, target_type, target_id, step_title, step_text
           FROM map_route_steps
          WHERE route_id IN (${ids.map(() => '?').join(',')})
          ORDER BY route_id, position`,
        ids,
      );
    });

    /** Catégories de lieux (surface Visite) + rattachements zone / repère. */
    const categoriesPromise = listCategories({ queryAll }, { mapId, surface: 'visit' }).catch(
      (catErr) => {
        logRouteError(catErr, req);
        return [];
      },
    );
    /**
     * Compléments réservés (migration 263) : chargés bruts ici, filtrés par lecteur dans
     * `projectVisitContentForViewer` — comme `visible_role_slugs`, le cache ne doit pas
     * mémoriser une projection. Ils sont clés sur l'identifiant que la visite partage avec
     * la carte : aucune recopie de colonne n'est nécessaire.
     */
    const zoneNotesPromise = zonesPromise.then((rows) =>
      loadLocationNotesMap(
        { queryAll },
        'zone',
        (rows || []).map((r) => r.id),
      ),
    );
    const markerNotesPromise = markersPromise.then((rows) =>
      loadLocationNotesMap(
        { queryAll },
        'marker',
        (rows || []).map((r) => r.id),
      ),
    );

    /**
     * Espèces du site : définition commune de « présente sur ce site » (registre, zones,
     * repères — `lib/biodiv/presenceService.js`, décision Q10), la même que le catalogue,
     * le réseau trophique et les groupes emboîtés. Les lieux de la visite gardent leurs
     * propres espèces pour l'affichage sur la carte ; cette liste-ci dit ce que le site
     * abrite, avec la provenance de chaque espèce.
     */
    const siteSpeciesPromise = listSpeciesForMap({ queryAll }, mapId);

    const zoneCategoriesPromise = zonesPromise.then((rows) =>
      loadCategoriesMap(
        { queryAll },
        'zone',
        (rows || []).map((r) => r.id),
      ),
    );
    const markerCategoriesPromise = markersPromise.then((rows) =>
      loadCategoriesMap(
        { queryAll },
        'marker',
        (rows || []).map((r) => r.id),
      ),
    );

    const [
      zones,
      markers,
      media,
      zoneMapPhotoRows,
      markerMapPhotoRows,
      tutorials,
      packRows,
      packUuids,
      infrastructureZoneRows,
      zoneSpeciesMap,
      markerSpeciesMap,
      routeRows,
      routeStepRows,
      categoryCatalog,
      zoneCategoriesMap,
      markerCategoriesMap,
      zoneNotesMap,
      markerNotesMap,
      siteSpecies,
    ] = await Promise.all([
      zonesPromise,
      markersPromise,
      mediaPromise,
      zoneMapPhotosPromise,
      markerMapPhotosPromise,
      tutorialsPromise,
      packRowsPromise,
      packUuidsPromise,
      infrastructureZoneIdsPromise,
      zoneSpeciesPromise,
      markerSpeciesPromise,
      routeRowsPromise,
      routeStepsPromise,
      categoriesPromise,
      zoneCategoriesPromise,
      markerCategoriesPromise,
      zoneNotesPromise,
      markerNotesPromise,
      siteSpeciesPromise,
    ]);

    const infrastructureZoneIds = new Set(
      (infrastructureZoneRows || []).map((row) => String(row.zone_id)),
    );
    const registryByPlantId = registryByPlantIdFromSiteSpecies(siteSpecies);

    const mediaByTarget = media.reduce((acc, row) => {
      const key = `${row.target_type}:${row.target_id}`;
      if (!acc[key]) acc[key] = [];
      acc[key].push(serializeVisitMedia(row));
      return acc;
    }, {});
    const zoneMapLeadById = pickNewestMapPhotoByTarget(zoneMapPhotoRows);
    const markerMapLeadById = pickNewestMapPhotoByTarget(markerMapPhotoRows);
    // Packs complets gardés dans le cache seulement : la réponse n'en sert qu'un (le guide par
    // défaut) et une liste légère (`lib/visitContentMascots.js`).
    // `pack_uuid` : identifiant de ligne, sous lequel la vignette du pack est rangée.
    const mascotPacksFull = (Array.isArray(packRows) ? packRows : []).map((entry) => ({
      ...entry,
      pack_uuid: (packUuids && packUuids.get(String(entry.id))) || null,
    }));

    const publicZones = zones
      .filter((z) => visitContentRowIsPublicActive(z))
      .map((z) => {
        const visitMedia = mediaByTarget[`zone:${z.id}`] || [];
        const withCats = attachNotesToEntity(
          attachCategoriesToEntity(z, zoneCategoriesMap.get(String(z.id)) || []),
          zoneNotesMap.get(String(z.id)) || [],
        );
        return {
          ...withVisitLocationSpecies(
            withCats,
            zoneSpeciesMap.get(String(z.id)),
            registryByPlantId,
          ),
          // Source de vérité infra déjà lue plus haut ; on la conserve si la jonction
          // catégories est encore vide sur une zone miroir.
          is_infrastructure: withCats.is_infrastructure || infrastructureZoneIds.has(String(z.id)),
          map_lead_photo: serializeMapLeadPhoto('zone', z.id, zoneMapLeadById.get(String(z.id))),
          map_extra_photos: serializeMapExtraPhotos('zone', z.id, zoneMapPhotoRows),
          visit_media: visitMedia,
          visit_editorial_blocks: resolveVisitEditorialBlocksForContentRow(z, visitMedia),
        };
      })
      // « Masquer sur : Visite » (lieu) et catégories non visibles sur la Visite.
      .filter((z) => isVisibleOnSurface(z, 'visit'))
      // Catégories-labels (e-nov) : jamais affichées hors de leurs surfaces.
      .map((z) => stripDistinctionCategoriesOffSurface(z, 'visit'));
    const publicMarkers = markers
      .filter((m) => visitContentRowIsPublicActive(m))
      .map((m) => {
        const visitMedia = mediaByTarget[`marker:${m.id}`] || [];
        const withCats = attachNotesToEntity(
          attachCategoriesToEntity(m, markerCategoriesMap.get(String(m.id)) || []),
          markerNotesMap.get(String(m.id)) || [],
        );
        return {
          ...withVisitLocationSpecies(
            withCats,
            markerSpeciesMap.get(String(m.id)),
            registryByPlantId,
          ),
          map_lead_photo: serializeMapLeadPhoto(
            'marker',
            m.id,
            markerMapLeadById.get(String(m.id)),
          ),
          map_extra_photos: serializeMapExtraPhotos('marker', m.id, markerMapPhotoRows),
          visit_media: visitMedia,
          visit_editorial_blocks: resolveVisitEditorialBlocksForContentRow(m, visitMedia),
        };
      })
      .filter((m) => isVisibleOnSurface(m, 'visit'))
      .map((m) => stripDistinctionCategoriesOffSurface(m, 'visit'));

    const visiblePlaceKeys = new Set([
      ...publicZones.map((z) => `zone:${z.id}`),
      ...publicMarkers.map((m) => `marker:${m.id}`),
    ]);
    const publicRoutes = attachStepsToRoutes(
      (routeRows || []).map(serializeRouteRow),
      (routeStepRows || []).filter((step) =>
        visiblePlaceKeys.has(`${String(step.target_type)}:${String(step.target_id)}`),
      ),
    );

    const payload = {
      map_id: mapId,
      [FULL_PACKS_KEY]: mascotPacksFull,
      categories: categoryCatalog || [],
      zones: publicZones,
      markers: publicMarkers,
      tutorials,
      routes: publicRoutes,
      site_species: (siteSpecies || []).map(serializePresenceEntry),
      site_species_summary: summarizePresence(siteSpecies || []),
    };
    cacheSlot.store(payload);
    res.json(await respondVisitContent(payload, req.auth));
  }),
);

// O10 — sous-domaine « mascotte » extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./visit/mascot'));

// O10 — sous-domaine « sync » extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./visit/sync'));

// O10 — sous-domaine « media » extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./visit/media'));

// O10 — sous-domaine « zones » (CRUD) extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./visit/zones'));

// O10 — sous-domaine « markers » (CRUD) extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./visit/markers'));

router.get(
  '/progress',
  authenticate,
  requireVisitOpen,
  asyncHandler(async (req, res) => {
    const auth = req.auth;
    const queryStudentId = String(req.query.student_id || '').trim();

    if (auth && auth.userType === 'student') {
      const sid = String(auth.userId);
      if (queryStudentId && queryStudentId !== sid) {
        return res.status(403).json({ error: 'Accès refusé à la progression d’un autre compte.' });
      }
      const student = await queryOne(
        "SELECT id FROM users WHERE user_type = 'student' AND id = ? LIMIT 1",
        [sid],
      );
      if (!student) return res.status(403).json({ error: 'Compte élève invalide' });
      const rows = await queryAll(
        `SELECT target_type, target_id
       FROM visit_seen_students
       WHERE student_id = ?`,
        [sid],
      );
      return res.json({
        mode: 'student',
        seen: rows.map((r) => ({ target_type: r.target_type, target_id: r.target_id })),
      });
    }

    if (queryStudentId) {
      return res
        .status(401)
        .json({ error: 'Connexion requise pour consulter la progression sur un compte.' });
    }

    await cleanupAnonymousSeen();
    const anonToken = readOrCreateAnonToken(req, res);
    const rows = await queryAll(
      `SELECT target_type, target_id
     FROM visit_seen_anonymous
     WHERE anon_token = ?
       AND updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)`,
      [anonToken],
    );
    return res.json({
      mode: 'anonymous',
      seen: rows.map((r) => ({ target_type: r.target_type, target_id: r.target_id })),
    });
  }),
);

/**
 * Nouveau visiteur sur le même écran (mode borne, `?kiosque=1`) : le navigateur oublie son
 * cookie de progression, la visite suivante repart à zéro. Rien n'est supprimé en base ; les
 * lignes du visiteur précédent s'effacent seules au bout de 24 h. Un compte connecté n'a pas de
 * cookie à oublier : refus.
 */
router.post('/progress/new-visitor', authenticate, (req, res) => {
  if (req.auth) {
    return res.status(403).json({ error: 'Réservé à la visite sans compte.' });
  }
  anonVisitGate.clear(res);
  return res.json({ ok: true });
});

router.post(
  '/seen',
  authenticate,
  requireVisitOpen,
  asyncHandler(async (req, res) => {
    const targetType = sanitizeTargetType(req.body.target_type);
    const targetId = sanitizeTargetId(req.body.target_id);
    const seen = req.body.seen !== false;
    const bodyStudentId = String(req.body.student_id || '').trim();
    const auth = req.auth;
    if (!targetType || !targetId) {
      return res.status(400).json({ error: 'Cible de visite invalide' });
    }
    if (!(await visitTargetExists(targetType, targetId))) {
      return res.status(404).json({ error: 'Cible de visite introuvable' });
    }

    if (auth && auth.userType === 'student') {
      const sid = String(auth.userId);
      if (bodyStudentId && bodyStudentId !== sid) {
        return res
          .status(403)
          .json({ error: 'Tu ne peux pas modifier la progression d’un autre compte.' });
      }
      const student = await queryOne(
        "SELECT id FROM users WHERE user_type = 'student' AND id = ? LIMIT 1",
        [sid],
      );
      if (!student) return res.status(403).json({ error: 'Compte élève invalide' });
      if (seen) {
        await execute(
          `INSERT INTO visit_seen_students (student_id, target_type, target_id, seen_at, updated_at)
         VALUES (?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
         ON DUPLICATE KEY UPDATE updated_at = VALUES(updated_at)`,
          [sid, targetType, targetId],
        );
      } else {
        await execute(
          `DELETE FROM visit_seen_students
         WHERE student_id = ? AND target_type = ? AND target_id = ?`,
          [sid, targetType, targetId],
        );
      }
      return res.json({ ok: true, mode: 'student' });
    }

    if (bodyStudentId) {
      return res
        .status(401)
        .json({ error: 'Connexion requise pour enregistrer la progression sur un compte.' });
    }

    await cleanupAnonymousSeen();
    const anonToken = readOrCreateAnonToken(req, res);
    if (seen) {
      // Insertion + compteurs agrégés du jour (`visit_anonymous_daily`, aucun identifiant).
      await recordAnonymousSeen({ queryOne, execute }, { anonToken, targetType, targetId });
    } else {
      await execute(
        `DELETE FROM visit_seen_anonymous
       WHERE anon_token = ? AND target_type = ? AND target_id = ?`,
        [anonToken, targetType, targetId],
      );
    }
    return res.json({ ok: true, mode: 'anonymous' });
  }),
);

router.put(
  '/tutorials',
  requirePermission('visit.manage'),
  asyncHandler(async (req, res) => {
    const mapId = await resolveVisitMapId(req.body.map_id);
    if (!mapId) return res.status(400).json({ error: 'map_id requis' });
    if (!(await mapExists(mapId))) return res.status(400).json({ error: 'Carte introuvable' });
    const ids = Array.isArray(req.body.tutorial_ids) ? req.body.tutorial_ids : [];
    const uniqueIds = [
      ...new Set(ids.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0)),
    ];
    await execute('DELETE FROM visit_tutorials WHERE map_id = ?', [mapId]);
    // 1 SELECT IN + 1 INSERT multi-valeurs (au lieu d'un exists-check + INSERT par
    // tutoriel) ; conserve l'ordre demandé et le skip silencieux des ids inconnus.
    if (uniqueIds.length) {
      const existingRows = await queryAll(
        `SELECT id FROM tutorials WHERE id IN (${uniqueIds.map(() => '?').join(',')})`,
        uniqueIds,
      );
      const existingIds = new Set(existingRows.map((r) => Number(r.id)));
      const orderedIds = uniqueIds.filter((id) => existingIds.has(id));
      if (orderedIds.length) {
        const now = nowIso();
        const placeholders = orderedIds.map(() => '(?, ?, 1, ?, ?)').join(', ');
        const params = orderedIds.flatMap((id, order) => [mapId, id, order, now]);
        await execute(
          `INSERT INTO visit_tutorials (map_id, tutorial_id, is_active, sort_order, updated_at)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE is_active = 1, sort_order = VALUES(sort_order), updated_at = VALUES(updated_at)`,
          params,
        );
      }
    }
    const rows = await queryAll(
      'SELECT * FROM visit_tutorials WHERE map_id = ? ORDER BY sort_order ASC, tutorial_id ASC',
      [mapId],
    );
    res.json(rows);
  }),
);

module.exports = router;
module.exports.visitContentCache = visitContentCache;
