'use strict';

/**
 * Cœur commun des notions du programme (`curriculum_notions`, référentiel partagé en lecture
 * seule). Il ne connaît aucune table de produit : chaque produit décrit les siennes
 * (`lib/curriculumNotions.js` pour ForetMap, `lib/gl/notionsProgramme.js` pour G&L).
 */

const { inheritanceExclusionsFor } = require('./pedagoScales');

/** Niveaux scolaires de l'ENUM `curriculum_notions.niveau`, dans l'ordre de la scolarité. */
const CURRICULUM_NIVEAUX = Object.freeze([
  { value: 'cycle3', label: 'Cycle 3 (CM1–6e)' },
  { value: 'cycle4', label: 'Cycle 4 (5e–3e)' },
  { value: 'seconde', label: 'Seconde' },
  { value: 'premiere_spe', label: 'Première — spécialité SVT' },
  { value: 'terminale_spe', label: 'Terminale — spécialité SVT' },
  { value: 'es_premiere', label: 'Première — enseignement scientifique' },
  { value: 'es_terminale', label: 'Terminale — enseignement scientifique' },
]);

const NIVEAU_LABEL_BY_VALUE = new Map(CURRICULUM_NIVEAUX.map((n) => [n.value, n.label]));

/** Valeur d'ENUM canonique, ou `null` si le niveau est absent / hors liste. */
function normalizeCurriculumNiveau(raw) {
  const value = String(raw == null ? '' : raw)
    .trim()
    .toLowerCase();
  return NIVEAU_LABEL_BY_VALUE.has(value) ? value : null;
}

/** Libellé affichable d'un niveau, ou la valeur brute si elle n'est pas connue. */
function curriculumNiveauLabel(raw) {
  const value = normalizeCurriculumNiveau(raw);
  return value ? NIVEAU_LABEL_BY_VALUE.get(value) : String(raw == null ? '' : raw);
}

/**
 * Identifiant de notion normalisé (majuscules, sans espaces), ou `null`.
 * Les identifiants du référentiel sont des chaînes saisies (`2-BIODIV`, `C4-VIV`) : la
 * casse d'un paramètre d'URL ne doit pas décider d'un 404.
 */
function normalizeNotionId(raw) {
  const value = String(raw == null ? '' : raw)
    .trim()
    .toUpperCase();
  if (!value || value.length > 32) return null;
  return /^[A-Z0-9][A-Z0-9_-]*$/.test(value) ? value : null;
}

/**
 * Garde de palier en SQL : `NOT ((alias.niveau = 'lycee' AND n.niveau IN ('cycle3', …)) OR …)`,
 * déduite de `inheritanceExclusionsFor` — la règle n'est écrite qu'une fois, en JS.
 */
function entryPalierGuardSql(content, alias) {
  const rules = inheritanceExclusionsFor(content.entryMap);
  if (rules.length === 0) return { sql: '1 = 1', params: [] };
  const params = [];
  const parts = rules.map((rule) => {
    params.push(rule.contentNiveau, ...rule.notionNiveaux);
    return `(${alias}.niveau = ? AND n.niveau IN (${rule.notionNiveaux.map(() => '?').join(', ')}))`;
  });
  return { sql: `NOT (${parts.join(' OR ')})`, params };
}

/**
 * Condition « la notion `n` s'applique au contenu `alias` ». `content` décrit les tables du
 * produit (noms constants, jamais issus d'une requête) :
 *
 *   (hérité de la catégorie ET palier compatible ET non exclu) OU ajouté explicitement
 *
 * Un ajout explicite passe outre le palier : c'est un geste de professeur, pas une règle.
 */
function notionAppliesSql(content, alias, { withGuard = true } = {}) {
  const guard = withGuard ? entryPalierGuardSql(content, alias) : { sql: '1 = 1', params: [] };
  const sql = `(
           (
             EXISTS (
               SELECT 1 FROM ${content.categoryLinks} cl
                WHERE cl.${content.categoryLinkColumn} = ${alias}.${content.categoryColumn}
                  AND cl.notion_id = n.id
             )
             AND ${guard.sql}
             AND NOT EXISTS (
               SELECT 1 FROM ${content.overrides} ox
                WHERE ox.${content.codeColumn} = ${alias}.${content.codeColumn}
                  AND ox.notion_id = n.id
                  AND ox.mode = 'exclusion'
             )
           )
           OR EXISTS (
             SELECT 1 FROM ${content.overrides} oa
              WHERE oa.${content.codeColumn} = ${alias}.${content.codeColumn}
                AND oa.notion_id = n.id
                AND oa.mode = 'ajout'
           )
         )`;
  return { sql, params: guard.params };
}

module.exports = {
  CURRICULUM_NIVEAUX,
  normalizeCurriculumNiveau,
  curriculumNiveauLabel,
  normalizeNotionId,
  notionAppliesSql,
};
