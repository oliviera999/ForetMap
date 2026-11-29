/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glTenirEscalierCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * L'escalier du chapitre 1 (« Tenir à deux », ensemble unifié, M8 — apprendre en jouant).
 *
 * Au plateau 1, les règles s'ouvrent séance après séance : on ne les explique pas, on les
 * rencontre. Ce cœur PUR dit ce qui est ouvert à une séance donnée ; le serveur le rejoue dans
 * les réglages résolus d'une partie (`lib/glTenir.js › resolveTenirSettings`) et dans les droits
 * (`glTenirPermissionsCore`), l'écran masque ce qui n'est pas ouvert (jamais de bouton grisé).
 * Miroir CJS `lib/shared/glTenirEscalierCore.js`, régénéré par `npm run sync:shared-cores`.
 *
 * | Séance | S'ouvre                                                                       |
 * | 1      | avancer, chercher, défis de la Trame hors tour                                |
 * | 2      | tenir (la page trouvée attend un lecteur de l'autre peuple), l'erreur du jour  |
 * |        | d'Olu, le défi de case                                                        |
 * | 3      | le voile, la page témoin                                                      |
 * | 4      | trois sorts (Progression et les deux du peuple), la Lumière                   |
 * | 5      | le Marché, les derniers sorts : Relance (éteint par défaut), Farce, Question  |
 * | 6      | rien de nouveau                                                               |
 *
 * La séance d'une partie est son **pas** : 1 à la création, + 1 à la clôture d'un tour — une
 * marche par jour au plus (`lib/glEscalier.js`) —, + 1 quand le prof touche « Ouvrir la
 * suite ». Il ne recule jamais.
 *
 * Un sort peut aussi être **éteint par un réglage** (`SORTS_A_REGLAGE`) : il reste au catalogue,
 * mais `sortOuvert` le dit fermé, escalier ou non, tant que son réglage ne vaut pas `true`.
 */

const ESCALIER_MARCHES = Object.freeze([
  Object.freeze({
    seance: 1,
    modules: Object.freeze(['avancer', 'chercher', 'trame']),
    sorts: Object.freeze([]),
  }),
  Object.freeze({
    seance: 2,
    modules: Object.freeze(['tenir', 'erreur_du_jour', 'defi_case']),
    sorts: Object.freeze([]),
  }),
  Object.freeze({
    seance: 3,
    modules: Object.freeze(['voile', 'page_temoin']),
    sorts: Object.freeze([]),
  }),
  Object.freeze({
    seance: 4,
    modules: Object.freeze(['sorts', 'lumiere']),
    // Progression ; Lanterne et Bourrasque (Licornes) ; Sentier et Relais (Gnomes).
    sorts: Object.freeze(['SL002', 'SL037', 'SL039', 'SL042', 'SL044']),
  }),
  Object.freeze({
    seance: 5,
    modules: Object.freeze(['marche']),
    // Relance (éteint par défaut : réglage `tenir_relance`), Farce, Question.
    sorts: Object.freeze(['SL005', 'SL036', 'SL004']),
  }),
]);

/**
 * Sorts qu'un réglage éteint : code → clé du réglage résolu (`resolved.<clé>`). Le sort reste au
 * catalogue, actif et lié à ses chapitres ; il n'est ouvert que si le réglage vaut `true`.
 * Relance (décision du 29/11/2026) : `gameplay.tenir_relance`, éteint par défaut.
 */
const SORTS_A_REGLAGE = Object.freeze({ SL005: 'relance' });

/** Un sort est-il éteint par son réglage (escalier ou non) ? Faux pour un sort sans réglage. */
function sortEteintParReglage(resolved, code) {
  const cle = SORTS_A_REGLAGE[String(code || '')];
  if (!cle) return false;
  return !resolved || resolved[cle] !== true;
}

/** Séance à partir de laquelle plus rien ne s'ouvre : l'escalier est monté. */
const ESCALIER_DERNIERE_SEANCE = ESCALIER_MARCHES[ESCALIER_MARCHES.length - 1].seance;

const ESCALIER_MODULES = Object.freeze(ESCALIER_MARCHES.flatMap((m) => m.modules));

/** Tous les sorts que l'escalier ouvre : ceux du chapitre 1 (contrôlé par le test de contenu). */
const ESCALIER_SORTS = Object.freeze(ESCALIER_MARCHES.flatMap((m) => m.sorts));

/** Séance (pas) ramenée à ses bornes : au moins 1, au plus la dernière marche. */
function normaliserPas(n) {
  const pas = Math.floor(Number(n));
  if (!Number.isFinite(pas) || pas < 1) return 1;
  return Math.min(pas, ESCALIER_DERNIERE_SEANCE);
}

/**
 * Modules ouverts à la séance `n` du chapitre 1 (cumulatif : ce qui s'est ouvert reste ouvert).
 * @param {number} n séance, c'est-à-dire tours clos + 1 (+ les avances du prof)
 * @returns {string[]}
 */
function escalierPourTour(n) {
  const pas = normaliserPas(n);
  return ESCALIER_MARCHES.filter((m) => m.seance <= pas).flatMap((m) => m.modules);
}

/** Codes des sorts ouverts à la séance `n` (cumulatif ; vide avant la séance 4). */
function sortsDeLEscalier(n) {
  const pas = normaliserPas(n);
  return ESCALIER_MARCHES.filter((m) => m.seance <= pas).flatMap((m) => m.sorts);
}

/** Séance qui ouvre un module, ou `null` s'il n'est pas dans l'escalier. */
function seanceDuModule(module) {
  const marche = ESCALIER_MARCHES.find((m) => m.modules.includes(String(module || '')));
  return marche ? marche.seance : null;
}

/** Séance qui ouvre un sort, ou `null` si l'escalier ne le connaît pas. */
function seanceDuSort(code) {
  const marche = ESCALIER_MARCHES.find((m) => m.sorts.includes(String(code || '')));
  return marche ? marche.seance : null;
}

/**
 * Ce que la prochaine séance ouvrira : `{ seance, modules, sorts }`, ou `null` quand l'escalier
 * est monté.
 */
function prochaineMarche(n) {
  const pas = normaliserPas(n);
  const marche = ESCALIER_MARCHES.find((m) => m.seance === pas + 1);
  return marche
    ? { seance: marche.seance, modules: [...marche.modules], sorts: [...marche.sorts] }
    : null;
}

/**
 * État de l'escalier d'une partie, lu dans ses réglages résolus (`escalier`, `escalier_pas`) :
 * `null` si la partie ne le monte pas (tout est ouvert).
 * @param {{ escalier?: boolean, escalier_pas?: number|null }|null} resolved
 * @returns {null|{ pas: number, dernier: number, monte: boolean, modules: string[],
 *   sorts: string[], prochaine: object|null }}
 */
function etatEscalier(resolved) {
  if (!resolved || resolved.escalier !== true || resolved.escalier_pas == null) return null;
  const pas = normaliserPas(resolved.escalier_pas);
  return {
    pas,
    dernier: ESCALIER_DERNIERE_SEANCE,
    monte: pas >= ESCALIER_DERNIERE_SEANCE,
    modules: escalierPourTour(pas),
    sorts: sortsDeLEscalier(pas),
    prochaine: prochaineMarche(pas),
  };
}

/**
 * Un module est-il ouvert pour cette partie ? Toujours, hors escalier ; un module que
 * l'escalier ne connaît pas (le chapardeur, les péripéties…) n'est jamais fermé par lui.
 */
function moduleOuvert(resolved, module) {
  const etat = etatEscalier(resolved);
  if (!etat) return true;
  if (!ESCALIER_MODULES.includes(String(module || ''))) return true;
  return etat.modules.includes(String(module));
}

/**
 * Un sort est-il ouvert pour cette partie ? Un sort éteint par son réglage (`SORTS_A_REGLAGE`)
 * ne l'est jamais, escalier ou non. Sinon : hors escalier, toujours (le chapitre décide) ; dans
 * l'escalier, seulement s'il fait partie d'une marche déjà montée — un sort que l'escalier ne
 * connaît pas reste fermé tant que la dernière marche n'est pas atteinte.
 */
function sortOuvert(resolved, code) {
  if (sortEteintParReglage(resolved, code)) return false;
  const etat = etatEscalier(resolved);
  if (!etat) return true;
  if (etat.sorts.includes(String(code || ''))) return true;
  return etat.monte && seanceDuSort(code) == null;
}

module.exports = {
  ESCALIER_MARCHES,
  SORTS_A_REGLAGE,
  sortEteintParReglage,
  ESCALIER_DERNIERE_SEANCE,
  ESCALIER_MODULES,
  ESCALIER_SORTS,
  normaliserPas,
  escalierPourTour,
  sortsDeLEscalier,
  seanceDuModule,
  seanceDuSort,
  prochaineMarche,
  etatEscalier,
  moduleOuvert,
  sortOuvert,
};
