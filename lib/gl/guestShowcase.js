'use strict';

/**
 * Ce que la vitrine « Découvrir sans compte » sert à un visiteur (audit du 28/12/2026).
 *
 * - D6 : **un seul chapitre**, celui du premier monde (le plus petit `plateau_number`), jamais un
 *   chapitre abandonné ni l'épilogue. Même choix que l'écran (`pickGuestChapter`,
 *   `src/gl/hooks/useGlGameRuntime.js`).
 * - D3 : un **petit lot de questions d'essai**, pris dans les biomes de ce chapitre. Le jeton de
 *   visiteur se crée à volonté : en essayant toutes les réponses, on retrouvait la solution de
 *   n'importe quelle question du jeu. Le lot est calculé, sans contenu à entretenir : les
 *   questions qui ne valident aucune lecture d'abord, dans un ordre stable.
 *
 * Ne concerne que l'invité de découverte (`isGlDiscoveryGuest`) : ni la tablette d'équipe, ni la
 * projection.
 */

const { getNamedMemoryTtlCache } = require('../memoryTtlCache');
const { CHAPITRES_RECIT_PROF_SEUL } = require('../glChapterStoryAccess');
const { listStrictGatingQuestionCodes } = require('../learningGatingLockMode');

/** Taille du lot : assez pour varier le quiz d'essai, trop peu pour dévoiler le jeu. */
const GUEST_QUIZ_POOL_SIZE = 24;
const CACHE_KEY = 'courant';

const poolCache = getNamedMemoryTtlCache('gl-guest-quiz-pool', { ttlMs: 60_000, maxEntries: 1 });

/** Refus d'une ressource fermée au visiteur : même contrat que `requireGlAuth`. */
const GUEST_BLOCKED_BODY = Object.freeze({
  error: 'Compte requis pour cette ressource',
  guestBlocked: true,
});

/**
 * Le chapitre de la vitrine : premier monde, sinon le premier chapitre qui n'est pas réservé.
 * @returns {Promise<{ id: number, slug: string }|null>}
 */
async function findGuestChapter({ queryOne }) {
  const reserves = CHAPITRES_RECIT_PROF_SEUL.map(() => '?').join(', ');
  const row = await queryOne(
    `SELECT id, slug FROM gl_chapters
      WHERE slug NOT IN (${reserves})
      ORDER BY (plateau_number IS NULL OR plateau_number <= 0) ASC,
               plateau_number ASC, order_index ASC, id ASC
      LIMIT 1`,
    [...CHAPITRES_RECIT_PROF_SEUL],
  );
  return row || null;
}

/**
 * Codes du lot d'essai. Sans biome sur le chapitre (base neuve), tout le catalogue sert de vivier.
 * @returns {Promise<string[]>}
 */
async function listGuestQuizCodes(db) {
  const cached = poolCache.get(CACHE_KEY);
  if (cached) return cached;
  const chapter = await findGuestChapter(db);
  const biomes = chapter
    ? await db.queryAll('SELECT biome_slug FROM gl_chapter_biomes WHERE chapter_id = ?', [
        chapter.id,
      ])
    : [];
  const strict = await listStrictGatingQuestionCodes(db, 'gl');
  const params = [];
  let where = "q.statut = 'actif'";
  if (biomes.length > 0) {
    where += ` AND q.biome_slug IN (${biomes.map(() => '?').join(', ')})`;
    params.push(...biomes.map((b) => b.biome_slug));
  }
  if (strict.length > 0) {
    where += ` AND q.question_code NOT IN (${strict.map(() => '?').join(', ')})`;
    params.push(...strict);
  }
  const rows = await db.queryAll(
    `SELECT q.question_code
       FROM gl_qcm_questions q
      WHERE ${where}
      ORDER BY EXISTS (
                 SELECT 1 FROM gl_resource_question_links l
                  WHERE l.question_dataset = 'qcm' AND l.question_code = q.question_code
                    AND l.status = 'approved' AND l.is_gating = 1
               ) ASC,
               MD5(q.question_code) ASC
      LIMIT ${GUEST_QUIZ_POOL_SIZE}`,
    params,
  );
  const codes = rows.map((r) => String(r.question_code));
  // Lot vide (base en cours de remplissage) : pas gardé en mémoire.
  if (codes.length > 0) poolCache.set(CACHE_KEY, codes);
  return codes;
}

/** La question fait-elle partie du lot d'essai ? */
async function isGuestQuizQuestion(db, questionCode) {
  return (await listGuestQuizCodes(db)).includes(String(questionCode || ''));
}

/** Tests : pose un lot d'essai connu, ou l'oublie (`null`). */
function setGuestQuizPoolForTests(codes) {
  poolCache.clear();
  if (Array.isArray(codes)) poolCache.set(CACHE_KEY, codes.map(String), 3_600_000);
}

module.exports = {
  GUEST_QUIZ_POOL_SIZE,
  GUEST_BLOCKED_BODY,
  findGuestChapter,
  listGuestQuizCodes,
  isGuestQuizQuestion,
  setGuestQuizPoolForTests,
};
