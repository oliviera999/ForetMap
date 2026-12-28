'use strict';

/**
 * Éléments du carnet ForetMap dont l'accès dépend du **lecteur** : zone de la carte, observation
 * d'espèce, clé d'identification. Les espèces, le glossaire et les tutoriels sont les mêmes pour
 * tous et restent dans `lib/fmUserJournal.js`.
 *
 * Une seule question, posée à l'ajout, à la recherche, à la résolution d'un encart et à chaque
 * lecture du carnet : « ce lecteur a-t-il, aujourd'hui, accès à cet élément ? » Un élément
 * interdit est simplement absent du résultat, comme un élément inexistant : l'appelant ne peut
 * pas les distinguer, donc pas les révéler.
 *
 *  - zone : la règle de `GET /api/zones` (`lib/placeVisibility.js`) ;
 *  - observation : son auteur ; en lecture seulement, un valideur sur une carte de son périmètre
 *    (règle de `GET /api/species-observations/:id`). Jamais de lieu ni de photo ici ;
 *  - clé : publiée. Module éteint : fermée à qui ne la gère pas, comme sur ses propres routes.
 */

const { queryAll } = require('../database');
const { hasPermission } = require('../middleware/requireTeacher');
const { isPedagoModuleOpenFor } = require('./pedagoModuleGate');
const { getAllowedMapIdsForAuth } = require('./mapAccess');
const { PLACE_COLUMNS, filterPlacesVisibleForRequest } = require('./placeVisibility');
const { truncatePlainText } = require('./shared/journalCore');
const { placeholders } = require('./shared/httpHelpers');

/** Zones retenues par nom avant le contrôle d'accès, qui ne se fait pas en SQL. */
const ZONE_SEARCH_CANDIDATES = 300;

const OBSERVATION_COLUMNS = `o.id, o.observer_user_id, o.map_id, o.body, p.name AS plant_name,
         DATE_FORMAT(o.observed_at, '%d/%m/%Y') AS observed_on`;

/** Identifiant numérique écrit sous sa forme unique (« 12 », ni « 012 », ni « 1e1 », ni « 12x »). */
const numericRefs = (refs) => refs.filter((ref) => /^[1-9]\d{0,9}$/.test(ref));

const viewerId = (req) => String(req?.auth?.userId || '').trim();

/**
 * @typedef {object} PersonalResource
 * @property {string} ref référence canonique
 * @property {string} title
 * @property {string|null} excerpt
 * @property {string|null} mapId carte à ouvrir (zone)
 */

const describeZone = (row) => ({
  ref: String(row.id),
  title: String(row.name || '').trim() || 'Zone',
  excerpt: truncatePlainText(row.description),
  mapId: row.map_id != null ? String(row.map_id) : null,
});

function describeObservation(row) {
  const name = String(row.plant_name || '').trim();
  return {
    ref: String(row.id),
    title: name ? `${name} — ${row.observed_on}` : `Observation du ${row.observed_on}`,
    excerpt: truncatePlainText(row.body),
    mapId: null,
  };
}

const describeIdKey = (row) => ({
  ref: String(row.id),
  title: String(row.title || '').trim() || 'Clé d’identification',
  excerpt: truncatePlainText(row.description),
  mapId: null,
});

const PERSONAL_TYPES = {
  zone: {
    label: 'Zone',
    async load(req, refs) {
      const rows = await queryAll(
        `SELECT ${PLACE_COLUMNS}, name, description FROM zones WHERE id IN (${placeholders(refs)})`,
        refs,
      );
      return (await filterPlacesVisibleForRequest(req, 'zone', rows)).map(describeZone);
    },
    async search(req, like, limit) {
      const rows = await queryAll(
        `SELECT ${PLACE_COLUMNS}, name, description FROM zones
          WHERE name LIKE ? ORDER BY name ASC, id ASC LIMIT ${ZONE_SEARCH_CANDIDATES}`,
        [like],
      );
      const visible = await filterPlacesVisibleForRequest(req, 'zone', rows);
      return visible.slice(0, limit).map(describeZone);
    },
  },

  species_observation: {
    label: 'Observation',
    module: 'species_observations',
    async load(req, refs, { ownOnly }) {
      const ids = numericRefs(refs);
      if (!ids.length) return [];
      const rows = await queryAll(
        `SELECT ${OBSERVATION_COLUMNS}
           FROM species_observations o LEFT JOIN plants p ON p.id = o.plant_id
          WHERE o.id IN (${placeholders(ids)})`,
        ids,
      );
      const uid = viewerId(req);
      const reviews = !ownOnly && hasPermission(req.auth, 'observations.validate');
      const maps = reviews ? await getAllowedMapIdsForAuth(req.auth) : [];
      return rows
        .filter(
          (row) =>
            String(row.observer_user_id) === uid ||
            (reviews && (maps == null || maps.includes(String(row.map_id)))),
        )
        .map(describeObservation);
    },
    async search(req, like, limit) {
      const rows = await queryAll(
        `SELECT ${OBSERVATION_COLUMNS}
           FROM species_observations o LEFT JOIN plants p ON p.id = o.plant_id
          WHERE o.observer_user_id = ?
            AND (p.name LIKE ? OR o.body LIKE ?
                 OR DATE_FORMAT(o.observed_at, '%d/%m/%Y') LIKE ?
                 OR EXISTS (SELECT 1 FROM plant_name_aliases a
                             WHERE a.plant_id = o.plant_id AND a.alias LIKE ?))
          ORDER BY o.observed_at DESC, o.id DESC LIMIT ?`,
        [viewerId(req), like, like, like, like, String(limit)],
      );
      return rows.map(describeObservation);
    },
  },

  id_key: {
    label: 'Clé d’identification',
    module: 'id_keys',
    async load(req, refs) {
      const ids = numericRefs(refs);
      if (!ids.length) return [];
      const rows = await queryAll(
        `SELECT id, title, description FROM id_keys
          WHERE is_published = 1 AND id IN (${placeholders(ids)})`,
        ids,
      );
      return rows.map(describeIdKey);
    },
    async search(req, like, limit) {
      const rows = await queryAll(
        `SELECT id, title, description FROM id_keys
          WHERE is_published = 1 AND (title LIKE ? OR scope_label LIKE ?)
          ORDER BY title ASC LIMIT ?`,
        [like, like, String(limit)],
      );
      return rows.map(describeIdKey);
    },
  },
};

const PERSONAL_RESOURCE_TYPES = Object.freeze(Object.keys(PERSONAL_TYPES));
const PERSONAL_RESOURCE_LABELS = Object.freeze(
  Object.fromEntries(Object.entries(PERSONAL_TYPES).map(([type, t]) => [type, t.label])),
);

const isPersonalResourceType = (type) => PERSONAL_RESOURCE_TYPES.includes(type);

/** Lecteur identifié, module ouvert pour lui. */
async function canUseType(req, type) {
  if (!isPersonalResourceType(type) || !viewerId(req)) return false;
  const moduleKey = PERSONAL_TYPES[type].module;
  return !moduleKey || isPedagoModuleOpenFor(moduleKey, req.auth);
}

/**
 * Éléments d'un type accessibles à ce lecteur, par référence. Requêtes groupées.
 * @param {import('express').Request} req
 * @param {string} type
 * @param {Iterable<string>} refs
 * @param {{ ownOnly?: boolean }} [options] `ownOnly` : ce que ce compte peut mettre dans **son**
 *   carnet (ses observations, pas celles qu'il valide)
 * @returns {Promise<Map<string, PersonalResource>>}
 */
async function loadPersonalResources(req, type, refs, { ownOnly = false } = {}) {
  const wanted = [...new Set([...refs].map(String))].filter(Boolean);
  if (!wanted.length || !(await canUseType(req, type))) return new Map();
  const found = await PERSONAL_TYPES[type].load(req, wanted, { ownOnly });
  return new Map(found.map((item) => [item.ref, item]));
}

/**
 * Recherche pour le sélecteur d'encart : seulement ce que ce compte peut mettre dans son carnet.
 * @returns {Promise<PersonalResource[]>}
 */
async function searchPersonalResources(req, type, like, limit) {
  if (!(await canUseType(req, type))) return [];
  return PERSONAL_TYPES[type].search(req, like, limit);
}

module.exports = {
  PERSONAL_RESOURCE_TYPES,
  PERSONAL_RESOURCE_LABELS,
  isPersonalResourceType,
  loadPersonalResources,
  searchPersonalResources,
};
