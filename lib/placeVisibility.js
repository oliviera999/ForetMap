'use strict';

/**
 * « Ce lecteur peut-il voir ce lieu ? » pour tout ce qui **cite** une zone ou un repère sans
 * passer par la liste des lieux : tâches, projets, tutoriels, commentaires, observations,
 * carnet, réseau trophique.
 *
 * Deux questions, volontairement distinctes :
 *  - `loadReadablePlaceIds` / `withoutReservedPlaces` : le lieu est-il **réservé** (audience
 *    propre ou héritée de ses catégories) ? Son nom ne doit alors pas sortir du serveur ;
 *  - `isPlaceVisibleForRequest` : le lieu est-il servi **ici** ? Audience, carte du compte,
 *    carte de la surface, lieu non masqué sur la surface — la règle de `GET /api/zones`.
 *
 * Les catégories-labels (e-nov) absentes de la surface ne comptent pas, comme dans les listes.
 */

const database = require('../database');
const { hasPermission } = require('../middleware/requireTeacher');
const { loadCategoriesMap, attachCategoriesToEntity } = require('./locationCategories');
const { canViewLocation, isLocationManager } = require('./locationAudience');
const { isVisibleOnSurface, stripDistinctionCategoriesOffSurface } = require('./locationSurfaces');
const { resolveSurfaceForRequest, allowedMapIdsForSurface } = require('./surfaceAccess');
const { resolveSurfaceFilters } = require('./shared/surfaceCore');
const { canAccessMapId } = require('./mapAccess');

const PLACE_TABLES = Object.freeze({ zone: 'zones', marker: 'map_markers' });
const PLACE_COLUMNS = 'id, map_id, visible_role_slugs, visible_group_ids, hidden_surfaces';

/** Surface de travail de l'application : celle où se lisent tâches, projets et tutoriels. */
const WORK_SURFACE = 'map';

/** Colonnes utiles à la décision, ou `undefined` si le lieu n'existe pas. */
async function loadPlaceRow(kind, id) {
  return database.queryOne(
    `SELECT ${PLACE_COLUMNS} FROM ${PLACE_TABLES[kind]} WHERE id = ? LIMIT 1`,
    [id],
  );
}

function uniqueIds(values) {
  return [...new Set((values || []).filter((v) => v != null && v !== '').map(String))];
}

async function readableIdsOfKind(kind, ids, auth) {
  if (ids.length === 0) return new Set();
  const [rows, categories] = await Promise.all([
    database.queryAll(
      `SELECT ${PLACE_COLUMNS} FROM ${PLACE_TABLES[kind]} WHERE id IN (${ids.map(() => '?').join(',')})`,
      ids,
    ),
    loadCategoriesMap(database, kind, ids),
  ]);
  const readable = rows.filter((row) =>
    canViewLocation(
      stripDistinctionCategoriesOffSurface(
        attachCategoriesToEntity(row, categories.get(String(row.id)) || []),
        WORK_SURFACE,
      ),
      auth,
    ),
  );
  return new Set(readable.map((row) => String(row.id)));
}

/**
 * Lieux dont ce lecteur peut lire le nom, parmi ceux cités.
 * @returns {Promise<{ zoneIds: Set<string>, markerIds: Set<string> }>}
 */
async function loadReadablePlaceIds(auth, { zoneIds = [], markerIds = [] } = {}) {
  const [zones, markers] = await Promise.all([
    readableIdsOfKind('zone', uniqueIds(zoneIds), auth),
    readableIdsOfKind('marker', uniqueIds(markerIds), auth),
  ]);
  return { zoneIds: zones, markerIds: markers };
}

/** Lecteur qui voit de toute façon chaque lieu, ou qui a besoin des liens pour les éditer. */
function seesEveryPlace(auth) {
  return isLocationManager(auth) || hasPermission(auth, 'tasks.manage');
}

/** Repli `zone_id` / `zone_name`… (copie du premier lien) réaligné sur les liens restants. */
function realignFirstPlace(row, idKey, labelKey, first, label) {
  if (idKey in row) row[idKey] = first?.id ?? null;
  if (labelKey in row) row[labelKey] = first?.[label] ?? null;
}

/**
 * Lignes portant `zones_linked` / `markers_linked` (tâches, projets, tutoriels), sans les lieux
 * réservés que ce lecteur ne voit pas : ni nom, ni identifiant. Une ligne sans lieu réservé est
 * rendue telle quelle.
 * @template {object} T
 * @param {T[]} rows
 * @returns {Promise<T[]>}
 */
async function withoutReservedPlaces(auth, rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0 || seesEveryPlace(auth)) return list;
  const idsOf = (key) => list.flatMap((row) => (row?.[key] || []).map((p) => p.id));
  const cited = { zoneIds: idsOf('zones_linked'), markerIds: idsOf('markers_linked') };
  if (cited.zoneIds.length === 0 && cited.markerIds.length === 0) return list;
  const readable = await loadReadablePlaceIds(auth, cited);
  return list.map((row) => {
    if (!row) return row;
    const zones = (row.zones_linked || []).filter((z) => readable.zoneIds.has(String(z.id)));
    const markers = (row.markers_linked || []).filter((m) => readable.markerIds.has(String(m.id)));
    const zonesCut = zones.length !== (row.zones_linked || []).length;
    const markersCut = markers.length !== (row.markers_linked || []).length;
    if (!zonesCut && !markersCut) return row;
    const out = { ...row };
    if (zonesCut) {
      out.zones_linked = zones;
      out.zone_ids = zones.map((z) => z.id);
      realignFirstPlace(out, 'zone_id', 'zone_name', zones[0], 'name');
    }
    if (markersCut) {
      out.markers_linked = markers;
      out.marker_ids = markers.map((m) => m.id);
      realignFirstPlace(out, 'marker_id', 'marker_label', markers[0], 'label');
    }
    return out;
  });
}

/**
 * Lieu servi à ce lecteur, sur cette surface et dans son périmètre de cartes (audit sécurité
 * 2026-09-30, AP5) — même règle que `GET /api/zones/:id`.
 * @param {import('express').Request} req
 * @param {'zone'|'marker'} kind
 * @param {object|undefined} row ligne de `loadPlaceRow`
 */
async function isPlaceVisibleForRequest(req, kind, row) {
  if (!row) return false;
  const surface = resolveSurfaceForRequest(req);
  const categories = await loadCategoriesMap(database, kind, [row.id]);
  const entity = attachCategoriesToEntity(row, categories.get(String(row.id)) || []);
  if (!canViewLocation(stripDistinctionCategoriesOffSurface(entity, surface), req.auth)) {
    return false;
  }
  if (!(await canAccessMapId(req.auth, row.map_id))) return false;
  const surfaceMaps = await allowedMapIdsForSurface(surface);
  if (surfaceMaps != null && row.map_id != null && !surfaceMaps.includes(String(row.map_id))) {
    return false;
  }
  const filters = resolveSurfaceFilters({
    surface,
    unfiltered: surface === 'map' && isLocationManager(req.auth),
  });
  return filters.every((f) => isVisibleOnSurface(entity, f));
}

module.exports = {
  loadPlaceRow,
  loadReadablePlaceIds,
  withoutReservedPlaces,
  isPlaceVisibleForRequest,
};
