'use strict';

const express = require('express');
const { queryAll, queryOne, execute } = require('../../database');
const asyncHandler = require('../../lib/asyncHandler');
const { z, validate } = require('../../lib/validate');
const { requireGlPermission, hasGlPermission } = require('../../middleware/requireGlAuth');
const { INTERACTION_TYPES_CORE, makeFoodWebStore } = require('../../lib/shared/foodWebCore');
const { normalizeOptionalString: normalizeBiomeSlug } = require('../../lib/shared/httpHelpers');
const { logAudit } = require('../../lib/auditLog');
const { photoLocaleAJour } = require('../../lib/glSpeciesPhoto');

const router = express.Router();

/**
 * Magasin CRUD GL — borné aux 15 types communs.
 *
 * L'ENUM de `gl_species_interactions` n'a pas été étendue par la migration 272 : les cinq
 * types ajoutés (mutualisme, commensalisme, mycophagie, allélopathie, facilitation) et le
 * niveau de preuve appartiennent à ForetMap seul ; la référence (`source_ref`) est partagée. `allowedTypes` refuse donc ici
 * ce que le noyau partagé accepte ailleurs — sans cette borne, une écriture GL sur un type
 * inconnu de son ENUM finirait en erreur SQL (ou en valeur tronquée selon le mode strict).
 */
const foodWebStore = makeFoodWebStore(
  { queryOne, execute },
  {
    table: 'gl_species_interactions',
    fromCol: 'from_species_id',
    toCol: 'to_species_id',
    refTable: 'gl_species',
    allowedTypes: INTERACTION_TYPES_CORE,
    sourceRef: true,
  },
);

/**
 * Un champignon ne fabrique pas sa matière : jamais producteur, même rangé avec la flore (une
 * mycorhize reçoit ses sucres de la plante). Un lichen, qui abrite une algue, reste producteur.
 * Un animal qui mange de la matière morte (lombric, termite, larve de lucane) est détritivore : un
 * consommateur, montré à côté des décomposeurs. Un « prédateur de litière » n'en est pas un.
 */
function trophicRoleSql(alias) {
  return `CASE
    WHEN LOWER(COALESCE(${alias}.role_ecologique, '')) LIKE '%décompos%'
      OR LOWER(COALESCE(${alias}.role_ecologique, '')) LIKE '%decompos%' THEN 'decomposeur'
    WHEN ${alias}.groupe = 'Champignons' THEN 'consommateur'
    WHEN ${alias}.type = 'flore' THEN 'producteur'
    WHEN LOWER(COALESCE(${alias}.role_ecologique, '')) LIKE 'détritivore%'
      OR LOWER(COALESCE(${alias}.role_ecologique, '')) LIKE '%bois mort%'
      OR LOWER(COALESCE(${alias}.regime_alimentaire, '')) LIKE 'détritivore%'
      OR LOWER(COALESCE(${alias}.regime_alimentaire, '')) LIKE 'litière%' THEN 'detritivore'
    ELSE 'consommateur'
  END`;
}

const FOOD_WEB_SELECT = `si.id, si.interaction_type,
                sf.id AS from_id, sf.nom_commun AS from_name, NULL AS from_emoji,
                ${trophicRoleSql('sf')} AS from_role, sf.groupe AS from_groupe,
                sf.biome_slug AS from_biome, sf.photo_url AS from_photo_url, sf.photo_locale AS from_photo_locale,
                sf.photo_credit AS from_photo_auteur, sf.photo_licence AS from_photo_licence,
                st.id AS to_id, st.nom_commun AS to_name, NULL AS to_emoji,
                ${trophicRoleSql('st')} AS to_role, st.groupe AS to_groupe,
                st.biome_slug AS to_biome, st.photo_url AS to_photo_url, st.photo_locale AS to_photo_locale,
                st.photo_credit AS to_photo_auteur, st.photo_licence AS to_photo_licence,
                si.description, si.source_ref, si.trame_biome`;

/**
 * Ligne servie : `from_photo` / `to_photo`, la copie locale à jour ou `null` (jamais la source), et
 * `from_photo_credit` / `to_photo_credit`, « auteur · licence » de la photo servie.
 */
function ligneServie(row) {
  if (!row) return row;
  const servie = { ...row };
  for (const bout of ['from', 'to']) {
    const lire = (champ) => {
      const valeur = servie[`${bout}_photo_${champ}`];
      delete servie[`${bout}_photo_${champ}`];
      return valeur;
    };
    const photo = photoLocaleAJour({ photo_url: lire('url'), photo_locale: lire('locale') });
    const credit = [lire('auteur'), lire('licence')]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' · ');
    servie[`${bout}_photo`] = photo;
    servie[`${bout}_photo_credit`] = photo && credit ? credit : null;
  }
  return servie;
}

/**
 * Réseau d'un biome : une extrémité qui vit dans un autre biome est servie avec
 * `*_in_scope = 0` et `*_elsewhere = [{ id, label }]`, le contrat de `GET /api/food-web` — le
 * graphe la grise et dit où elle vit.
 */
function cadrerSurBiome(row, biomeSlug, nomsBiomes) {
  const cadree = { ...row };
  for (const bout of ['from', 'to']) {
    const slug = row[`${bout}_biome`];
    const dedans = row[`${bout}_id`] == null || slug === biomeSlug;
    cadree[`${bout}_in_scope`] = dedans ? 1 : 0;
    cadree[`${bout}_elsewhere`] =
      dedans || !slug ? [] : [{ id: slug, label: nomsBiomes.get(slug) || slug }];
  }
  return cadree;
}

async function loadEnrichedInteraction(id) {
  const row = await queryOne(
    `SELECT ${FOOD_WEB_SELECT}
       FROM gl_species_interactions si
       JOIN gl_species sf ON sf.id = si.from_species_id
       LEFT JOIN gl_species st ON st.id = si.to_species_id
      WHERE si.id = ?
      LIMIT 1`,
    [id],
  );
  return ligneServie(row);
}

async function respondFromStoreResult(res, result, successStatus) {
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  const enriched = result.row ? await loadEnrichedInteraction(result.row.id) : null;
  return res.status(successStatus).json({ interaction: enriched || result.row });
}

const interactionIdParamsSchema = z.unknown().superRefine((p, ctx) => {
  const id = Number(p == null ? NaN : p.id);
  if (!Number.isInteger(id) || id <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Identifiant invalide', path: [] });
  }
});

/** GET /api/gl/food-web?biomeSlug= — lecture par jointure (pas de vue v_gl_food_web). */
router.get(
  '/food-web',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const biomeSlug = normalizeBiomeSlug(req.query?.biomeSlug);
    // C9 (audit 30/11) : un lecteur sans `gl.content.manage` ne voit que les liens entre
    // espèces actives (une espèce archivée ne se sert plus, ni par sa fiche ni par le réseau).
    const actifsSeulement = !hasGlPermission(req.glAuth, 'gl.content.manage');
    const statutClause = actifsSeulement
      ? "sf.statut = 'actif' AND (st.id IS NULL OR st.statut = 'actif')"
      : '1 = 1';
    if (biomeSlug) {
      const biomes = await queryAll('SELECT slug, nom FROM gl_biomes');
      const nomsBiomes = new Map(biomes.map((b) => [b.slug, b.nom]));
      if (!nomsBiomes.has(biomeSlug)) return res.status(404).json({ error: 'Biome introuvable' });
      const items = await queryAll(
        `SELECT ${FOOD_WEB_SELECT}
           FROM gl_species_interactions si
           JOIN gl_species sf ON sf.id = si.from_species_id
           LEFT JOIN gl_species st ON st.id = si.to_species_id
          WHERE (sf.biome_slug = ? OR st.biome_slug = ?) AND ${statutClause}
          ORDER BY si.interaction_type ASC, sf.nom_commun ASC, st.nom_commun ASC`,
        [biomeSlug, biomeSlug],
      );
      return res.json({
        biomeSlug,
        items: items.map((row) => cadrerSurBiome(ligneServie(row), biomeSlug, nomsBiomes)),
      });
    }

    const items = await queryAll(
      `SELECT ${FOOD_WEB_SELECT}
         FROM gl_species_interactions si
         JOIN gl_species sf ON sf.id = si.from_species_id
         LEFT JOIN gl_species st ON st.id = si.to_species_id
        WHERE ${statutClause}
        ORDER BY si.interaction_type ASC, sf.nom_commun ASC, st.nom_commun ASC`,
    );
    return res.json({ items: items.map(ligneServie) });
  }),
);

router.get('/food-web/interaction-types', requireGlPermission('gl.read'), (_req, res) => {
  res.json({ types: INTERACTION_TYPES_CORE });
});

router.post(
  '/food-web/interactions',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const result = await foodWebStore.create(req.body || {});
    if (result.ok && result.row) {
      await logAudit(
        'gl_food_web_create',
        'gl_species_interaction',
        result.row.id,
        result.row.interaction_type || 'interaction',
        { req, payload: { from_id: result.row.from_id, to_id: result.row.to_id } },
      );
    }
    return respondFromStoreResult(res, result, 201);
  }),
);

router.put(
  '/food-web/interactions/:id',
  requireGlPermission('gl.content.manage'),
  validate({ params: interactionIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const result = await foodWebStore.update(Number(req.params.id), req.body || {});
    if (result.ok) {
      // Un lien retouché à la main n'appartient plus à la Trame : l'import n'y revient pas.
      await execute('UPDATE gl_species_interactions SET trame_biome = NULL WHERE id = ?', [
        Number(req.params.id),
      ]);
      await logAudit(
        'gl_food_web_update',
        'gl_species_interaction',
        Number(req.params.id),
        result.row?.interaction_type || 'interaction',
        { req },
      );
    }
    return respondFromStoreResult(res, result, 200);
  }),
);

router.delete(
  '/food-web/interactions/:id',
  requireGlPermission('gl.content.manage'),
  validate({ params: interactionIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const result = await foodWebStore.remove(Number(req.params.id));
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    await logAudit(
      'gl_food_web_delete',
      'gl_species_interaction',
      Number(req.params.id),
      'Suppression interaction trophique G&L',
      { req },
    );
    return res.json({ success: true });
  }),
);

module.exports = router;
