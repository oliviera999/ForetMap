/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glPrologueCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Le prologue du chapitre 1 (« Tenir à deux », chantier « pages », DEC-167) : les huit pages de
 * la liasse IV, chacune **la veille de s'en servir**. Ce cœur PUR dit quelles pages une partie
 * doit avoir reçues à une séance donnée ; le serveur (`lib/glPrologue.js`) les fait entrer dans
 * tous les carnets. Miroir CJS `lib/shared/glPrologueCore.js`, régénéré par
 * `npm run sync:shared-cores`.
 *
 * | Séance                                   | Pages                    |
 * | 1 (ouverture du premier tour)            | `ep-IV-01`               |
 * | 2                                        | `ep-IV-05`               |
 * | 3                                        | `ep-IV-02`, `ep-IV-03`   |
 * | 4                                        | `ep-IV-06`               |
 * | 5                                        | `ep-IV-04`               |
 * | 6 (clôture d'un jour suivant, escalier déjà monté) | `ep-IV-07`     |
 * | le camp                                  | ce qui manque, puis `ep-IV-08` |
 *
 * La séance d'une page est celle qu'elle prépare : elle s'écrit à la clôture du tour qui
 * précède. La table est **cumulée** : une page manquée arrive avec la suivante.
 */

/** Le plateau du prologue : ailleurs, aucune page n'arrive. */
const PROLOGUE_PLATEAU = 1;

const PROLOGUE_MARCHES = Object.freeze([
  Object.freeze({ seance: 1, pages: Object.freeze(['ep-IV-01']) }),
  Object.freeze({ seance: 2, pages: Object.freeze(['ep-IV-05']) }),
  Object.freeze({ seance: 3, pages: Object.freeze(['ep-IV-02', 'ep-IV-03']) }),
  Object.freeze({ seance: 4, pages: Object.freeze(['ep-IV-06']) }),
  Object.freeze({ seance: 5, pages: Object.freeze(['ep-IV-04']) }),
  Object.freeze({ seance: 6, pages: Object.freeze(['ep-IV-07']) }),
]);

/** La dernière page : elle ne s'ouvre qu'au camp. */
const PROLOGUE_PAGE_DU_CAMP = 'ep-IV-08';

/** La séance qui suit l'escalier monté : la dernière marche du prologue avant le camp. */
const PROLOGUE_DERNIERE_SEANCE = PROLOGUE_MARCHES[PROLOGUE_MARCHES.length - 1].seance;

/** Les huit pages, dans l'ordre où elles arrivent. */
const PROLOGUE_PAGES = Object.freeze([
  ...PROLOGUE_MARCHES.flatMap((m) => m.pages),
  PROLOGUE_PAGE_DU_CAMP,
]);

/**
 * Pages qu'une partie doit avoir reçues, dans l'ordre d'arrivée (cumulé).
 * @param {{ seance?: number, auCamp?: boolean }} p `seance` : celle que la partie prépare ;
 *   `auCamp` : la partie est finie, ou toutes les équipes sont au camp
 * @returns {string[]}
 */
function pagesDuPrologue({ seance = 0, auCamp = false } = {}) {
  if (auCamp) return [...PROLOGUE_PAGES];
  const n = Math.floor(Number(seance));
  if (!Number.isFinite(n)) return [];
  return PROLOGUE_MARCHES.filter((m) => m.seance <= n).flatMap((m) => m.pages);
}

/**
 * Séance du prologue d'une partie qui monte l'escalier. Le pas la donne jusqu'à la cinquième ;
 * la sixième vient à la clôture suivante, escalier déjà monté, un autre jour que la dernière
 * marche — deux tours le même jour ne donnent pas deux pages.
 * @param {{ pas: number, dernier: number, autreJour: boolean }} p
 */
function seanceDuPrologue({ pas, dernier, autreJour = false }) {
  const n = Math.max(1, Math.floor(Number(pas)) || 1);
  return n >= dernier && autreJour ? PROLOGUE_DERNIERE_SEANCE : n;
}

module.exports = {
  PROLOGUE_PLATEAU,
  PROLOGUE_MARCHES,
  PROLOGUE_PAGE_DU_CAMP,
  PROLOGUE_DERNIERE_SEANCE,
  PROLOGUE_PAGES,
  pagesDuPrologue,
  seanceDuPrologue,
};
