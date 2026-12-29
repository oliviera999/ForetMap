'use strict';

/**
 * Service du quiz ForetMap (étape B2 de la piste B, audit du 25/09/2026, § 3.1 et § 3.3
 * ligne 8) : règles métier de `/api/quiz`, sorties de `routes/quiz.js`, qui ne garde que
 * HTTP (`validate()` → service → JSON).
 *
 * Aucune dépendance à Express. Les erreurs attendues sont levées par `quizError(status,
 * body)` : la route renvoie `body` tel quel avec `status`, ce qui préserve les champs
 * annexes de certaines réponses (`reserved_for`, `cooldown`). Toute autre exception remonte
 * au gestionnaire central (500), comme avant l'extraction.
 *
 * Le SQL vit dans `lib/pedago/quizRepository.js` ; le CRUD admin et l'import restent dans
 * `lib/fmQuizCrud.js` / `lib/fmQuizImport.js` (socle partagé avec les QCM G&L).
 */

const crypto = require('node:crypto');
const quizRepository = require('./quizRepository');
const { defaultDb } = quizRepository;
const { httpError } = require('../shared/httpError');
const { publicErrorMessage } = require('../shared/publicError');
const { normalizeOptionalString } = require('../shared/httpHelpers');
const { hasPermission, JWT_SECRET } = require('../../middleware/requireTeacher');
const {
  buildCanonicalChoices,
  presentQuestion,
  verifyPresentationAnswer,
  resolveQcmAnswerFeedback,
} = require('../qcmChoices');
const { consumePresentationJti } = require('../qcmPresentationUse');
const {
  computeQuestionFingerprint,
  fingerprintClaim,
  resolvePresentedFingerprint,
} = require('../quizQuestionFingerprint');
const { readPedagoSessionParam, loadActivePedagoSession } = require('./learnerLevel');
const {
  loadAdminQuestionDetail,
  allocateNextQuizQuestionCode,
  listAdminQuestions: listAdminQuestionsCrud,
  upsertQuizQuestionInTransaction,
} = require('../fmQuizCrud');
const {
  resolveImportRows,
  applyFmQuizImport,
  MAX_IMPORT_ROWS,
  buildFmQuizTemplateWorkbook,
  buildFmQuizExportWorkbook,
  loadFmQuizExportRows,
  combineKeywords,
} = require('../fmQuizImport');
const { buildGlossaryLookupMap, matchGlossaryTermsForSpecies } = require('../glossaryMatch');
const { registerFmCooldownOnWrongIfGating } = require('../learningGatingRuntime');
const {
  resolvePresentContext,
  assertPresentAllowed,
  resolveAnswerContext,
  assertQuestionOpen,
  listStrictGatingQuestionCodes,
  invalidateStrictCodesCache,
} = require('../learningGatingLockMode');
const {
  listFmQuestionStats,
  loadFmItemAnalysis,
  loadFmPositionEffect,
  withItemSignals,
  ITEM_THRESHOLDS,
  MIN_ATTEMPTS_FOR_FLAG,
  SUSPECT_SUCCESS_RATE,
} = require('../quizQuestionStats');
const {
  buildQuizQuestionNotionFilter,
  buildQuizCategoryNotionFilter,
  parseNotionNiveauFilter,
  normalizeNotionId,
  buildQuizEntryPalierFilter,
} = require('../curriculumNotions');
const { CURRICULUM_PALIERS } = require('../pedagoScales');

/** Plus haut palier du programme (terminale) : borne de `palierMax`. */
const MAX_CURRICULUM_PALIER = Math.max(...Object.values(CURRICULUM_PALIERS));
const { getSettingValue } = require('../settings');
const { adressesImageDistante } = require('../shared/wikimediaThumb');
const { adressePhotoValide } = require('../shared/questionPhotoCore');
const { getNamedMemoryTtlCache } = require('../memoryTtlCache');
const { quizDifficulteLabel, QUIZ_ATTEMPT_CONTEXTE } = require('../shared/pedagoEnums');
const { queueNatureRewards } = require('../rewards/hooks');

/** Type de jeton de présentation du quiz ForetMap (distinct des QCM G&L). */
const FM_QCM_JWT_KIND = 'fm_quiz_present';
const QCM_OPTIONS = { jwtKind: FM_QCM_JWT_KIND };
/** Durée de vie du jeton de présentation (15 min) : borne haute de `duree_ms`. */
const MAX_ANSWER_DURATION_MS = 15 * 60 * 1000;
/** Valeur reconnue de `?origine=` sur `…/present` (présentation qui suit un tirage). */
const PRESENT_ORIGIN_DRAW = QUIZ_ATTEMPT_CONTEXTE.TIRAGE;
/** Permission de gestion du catalogue : voit les bonnes réponses, administre les questions. */
const QUIZ_MANAGE_PERMISSION = 'plants.manage';

/**
 * Erreur attendue du service : `body` est renvoyé tel quel par la route, avec `status`.
 * @param {number} status
 * @param {{ error: string } & Record<string, unknown>} body
 */
/**
 * Refus d'une présentation ou d'une réponse « avec contexte » sans compte (audit ForetMap du
 * 19/11/2026, P1). Le message ne contient ni « token invalide » ni « expiré » : le client
 * (`src/services/api.js`) n'y voit pas une session révoquée et ne déconnecte personne.
 */
const LOGIN_REQUIRED_CODE = 'LOGIN_REQUIRED';
const LOGIN_REQUIRED_BODY = Object.freeze({
  error: 'Connecte-toi pour débloquer cette fiche : la validation se fait avec ton compte.',
  code: LOGIN_REQUIRED_CODE,
});
const OTHER_ACCOUNT_BODY = Object.freeze({
  error: 'Cette question a été ouverte avec un autre compte : recharge-la.',
  code: 'PRESENTATION_OTHER_ACCOUNT',
});

function quizError(status, body) {
  return httpError(status, body.error, { responseBody: body });
}

/** Vrai pour une erreur levée par `quizError` (à renvoyer telle quelle). */
function isQuizError(err) {
  return !!(err && err.responseBody);
}

/**
 * Libellé affiché de la difficulté d'une question, **dérivé** de `difficulte` au lieu d'être
 * lu en base (retrait de `quiz_questions.difficulte_label`, audit du 25/09/2026, § 3.5, T1).
 * Mêmes valeurs que celles semées par les migrations (128, 221, 226, 227). Hors 1 à 3 :
 * `null`, comme les questions sans libellé.
 *
 * Source unique : `quizDifficulteLabel` du référentiel partagé des ENUM (§ 3.2.5,
 * `src/shared/enums/pedagoEnums.js`, miroir `lib/shared/pedagoEnums.js`).
 *
 * @param {unknown} difficulte
 * @returns {string|null}
 */
function difficultyLabel(difficulte) {
  return quizDifficulteLabel(difficulte);
}

// ---------------------------------------------------------------------------------------
// Filtres de requête (purs) — utilisés par les schémas `validate()` de la route
// ---------------------------------------------------------------------------------------

/**
 * Filtre « notion du programme » d'une requête de questions (migration 273).
 *
 * `niveau` est déjà pris : il désigne le niveau propre à la question (`college` / `lycee`).
 * Le niveau **scolaire** d'une notion (`cycle4`, `seconde`, `terminale_spe`…) est une autre
 * échelle, d'où le paramètre distinct `notionNiveau`. Il accepte aussi une étape (`college`,
 * `lycee`) ou une liste séparée par des virgules (lib/pedagoScales.js) : c'est ce qu'envoient
 * les séances lycée. Les deux graphies sont acceptées (`notionId` / `notion_id`) : la
 * première suit les autres filtres de cette route, la seconde le nommage des colonnes
 * renvoyées par l'API.
 *
 * @returns {{ error: string }|{ filter: { sql: string, params: unknown[] }|null }}
 */
function resolveNotionFilter(query, alias, build = buildQuizQuestionNotionFilter) {
  const notionId = normalizeOptionalString(query?.notionId ?? query?.notion_id);
  const notionNiveau = normalizeOptionalString(query?.notionNiveau ?? query?.notion_niveau);
  if (notionId && !normalizeNotionId(notionId)) return { error: 'notionId invalide' };
  const parsedNiveau = parseNotionNiveauFilter(notionNiveau);
  if (parsedNiveau?.error) return { error: parsedNiveau.error };
  return { filter: build({ notionId, niveau: parsedNiveau?.niveaux || null, alias }) };
}

/**
 * Plafond de palier d'entrée d'une requête (`palierMax`, chantier collège) : entier de 1
 * (cycle 3) à 5 (terminale). Envoyé par l'affichage collège pour ne tirer et ne compter
 * que les questions au palier de l'élève (`collegeQuizPalierMax`). Absent : aucun plafond.
 *
 * @returns {{ filter: object|null, palierMax: number|null }|{ error: string }}
 */
function resolvePalierFilter(query, alias) {
  const raw = normalizeOptionalString(query?.palierMax ?? query?.palier_max);
  if (raw == null) return { filter: null, palierMax: null };
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_CURRICULUM_PALIER) {
    return { error: 'palierMax invalide' };
  }
  return { filter: buildQuizEntryPalierFilter({ palierMax: value, alias }), palierMax: value };
}

/**
 * `GET /categories?theme=&niveau=&notionId=&notionNiveau=&palierMax=`
 * @returns {{ error: string }|{ filters: object }}
 */
function parseCategoriesQuery(query) {
  // Notion du programme choisie : seules les catégories qui la traitent sont proposées.
  // Sans ce filtre, le menu gardait ses 17 entrées dont la plupart ne tireraient rien.
  const categoryNotion = resolveNotionFilter(
    query,
    'quiz_categories',
    buildQuizCategoryNotionFilter,
  );
  if (categoryNotion.error) return { error: categoryNotion.error };
  const palier = resolvePalierFilter(query, 'quiz_questions');
  if (palier.error) return { error: palier.error };
  return {
    filters: {
      theme: normalizeOptionalString(query?.theme),
      niveau: normalizeOptionalString(query?.niveau),
      categoryNotionFilter: categoryNotion.filter,
      // Même requête, même validité : seul l'alias change (compteurs de questions).
      questionNotionFilter: resolveNotionFilter(query, 'quiz_questions').filter || null,
      palierMax: palier.palierMax,
      palierFilter: palier.filter,
    },
  };
}

/**
 * `GET /draw?categorieSlug=&niveau=&difficulte=&illustrated=&notionId=&notionNiveau=&palierMax=`.
 * La difficulté est contrôlée avant la notion (ordre des messages d'erreur).
 * @returns {{ error: string }|{ filters: object }}
 */
function parseDrawQuery(query) {
  const difficulteRaw = normalizeOptionalString(query?.difficulte);
  let difficulte = null;
  if (difficulteRaw != null) {
    difficulte = Number(difficulteRaw);
    if (!Number.isInteger(difficulte) || difficulte < 1) return { error: 'difficulte invalide' };
  }
  const illustrated = String(query?.illustrated || '');
  // Tirage « par notion du programme » : c'est ce qui permet à un professeur de lancer un
  // quiz sur « Biodiversité, résultat et étape de l'évolution » sans deviner quelles
  // catégories la traitent. L'héritage de catégorie est appliqué par le fragment.
  const notion = resolveNotionFilter(query, 'quiz_questions');
  if (notion.error) return { error: notion.error };
  const palier = resolvePalierFilter(query, 'quiz_questions');
  if (palier.error) return { error: palier.error };
  return {
    filters: {
      categorieSlug: normalizeOptionalString(query?.categorieSlug),
      niveau: normalizeOptionalString(query?.niveau),
      difficulte,
      illustratedOnly: illustrated.trim() === '1' || illustrated.toLowerCase() === 'true',
      notionFilter: notion.filter,
      palierFilter: palier.filter,
    },
  };
}

/**
 * `GET /questions?theme=&categorieSlug=&niveau=&q=&notionId=&notionNiveau=`
 * @returns {{ error: string }|{ filters: object }}
 */
function parseCatalogQuery(query) {
  const notion = resolveNotionFilter(query, 'q');
  if (notion.error) return { error: notion.error };
  return {
    filters: {
      theme: normalizeOptionalString(query?.theme),
      categorieSlug: normalizeOptionalString(query?.categorieSlug),
      niveau: normalizeOptionalString(query?.niveau),
      q: normalizeOptionalString(query?.q),
      notionFilter: notion.filter,
    },
  };
}

// ---------------------------------------------------------------------------------------
// Glossaire
// ---------------------------------------------------------------------------------------

const glossaryLookupCache = getNamedMemoryTtlCache('fm-glossary-lookup', {
  ttlMs: 60_000,
  maxEntries: 4,
});

// Affichage des termes glossaire RECALCULÉ à la volée via le matcher (zéro lecture de la table de
// liens, iso-comportement avec l'écriture import/CRUD) — même patron que routes/gl/qcm.js.
async function loadGlossaryLookup(dbx = defaultDb) {
  const cached = glossaryLookupCache.get('actif');
  if (cached) return cached;
  const map = buildGlossaryLookupMap(await quizRepository.listActiveGlossaryTerms(dbx));
  glossaryLookupCache.set('actif', map);
  return map;
}

function glossaryTermsForQuestion(questionRow, glossaryByKey) {
  if (!questionRow) return [];
  return matchGlossaryTermsForSpecies(combineKeywords(questionRow), glossaryByKey);
}

// ---------------------------------------------------------------------------------------
// Catégories, tirage, catalogue public
// ---------------------------------------------------------------------------------------

/**
 * Catégories, avec le compteur de questions actives quand un niveau ou un plafond de palier
 * (`palierMax`, affichage collège) est demandé. Le compteur suit les mêmes filtres que le
 * tirage : une catégorie à 0 ne tirerait rien, l'affichage collège la masque.
 */
async function listCategories(filters, dbx = defaultDb) {
  const categories = await quizRepository.listCategories(
    { theme: filters.theme, notionFilter: filters.categoryNotionFilter },
    dbx,
  );
  if (!filters.niveau && !filters.palierFilter) return { categories };
  const counts = await quizRepository.countActiveQuestionsByCategory(
    {
      niveau: filters.niveau || null,
      notionFilter: filters.questionNotionFilter,
      palierFilter: filters.palierFilter || null,
    },
    dbx,
  );
  const countBySlug = new Map(counts.map((row) => [row.categorie_slug, Number(row.total || 0)]));
  return {
    categories: categories.map((cat) => ({
      ...cat,
      questionCount: countBySlug.get(cat.slug) || 0,
    })),
  };
}

/**
 * Tire une question active au hasard parmi les candidats filtrés.
 *
 * Questions réservées à la validation d'une fiche (sévérité `strict`) : jamais dans le
 * tirage libre, sinon l'élève y verrait la bonne réponse sans enjeu.
 *
 * Tirage uniforme SANS `ORDER BY RAND()` : celui-ci matérialise et trie la sélection entière
 * à chaque clic, et le coût croît avec le catalogue — une classe qui enchaîne les tirages
 * paie un tri complet par question (audit charge biodiversité 2026-09, P5). Deux requêtes
 * bornées à la place : le compte, puis un décalage aléatoire sur la clé primaire. La
 * distribution est la même.
 *
 * @param {object} filters sortie de `parseDrawQuery`
 * @param {{ dbx?: object, random?: () => number }} [options]
 * @returns {Promise<{ question_code: string }>}
 */
async function drawQuestionCode(filters, { dbx = defaultDb, random = Math.random } = {}) {
  const excludedCodes = await listStrictGatingQuestionCodes(
    { queryAll: dbx.queryAll, queryOne: dbx.queryOne },
    'fm',
  );
  const where = quizRepository.buildDrawWhere({ ...filters, excludedCodes });
  const total = await quizRepository.countDrawCandidates(where, dbx);
  if (total === 0) throw quizError(404, { error: 'Aucune question disponible' });
  const picked = await quizRepository.pickDrawCandidateAt(where, Math.floor(random() * total), dbx);
  if (!picked) throw quizError(404, { error: 'Aucune question disponible' });
  return { question_code: picked.question_code };
}

/**
 * La bonne réponse n'est exposée qu'à qui gère le catalogue. Le catalogue est **public** :
 * sans ce filtre, `GET /api/quiz/questions` livrait `reponse_correcte` pour toutes les
 * questions actives, à n'importe qui. Le mélange des choix et l'empreinte HMAC du jeton de
 * présentation ne protègent alors plus rien — la solution s'obtient sans même ouvrir le
 * QCM. Même règle que le catalogue GL (`routes/gl/qcm.js`, permission `gl.content.manage`).
 */
function canSeeCatalogAnswers(auth) {
  return hasPermission(auth, QUIZ_MANAGE_PERMISSION);
}

/** Catalogue public filtré (recherche plein texte sur l'énoncé et les tags). */
async function listCatalogQuestions(filters, { canSeeAnswers = false } = {}, dbx = defaultDb) {
  let rows = await quizRepository.listActiveCatalogQuestions(filters, dbx);
  if (filters.q) {
    const needle = filters.q.toLowerCase();
    rows = rows.filter((row) => `${row.question} ${row.tags || ''}`.toLowerCase().includes(needle));
  }
  return {
    items: rows.map((row) => ({
      question_code: row.question_code,
      theme: row.theme,
      categorie_slug: row.categorie_slug,
      numero_dans_categorie: row.numero_dans_categorie,
      question: row.question,
      niveau: row.niveau,
      difficulte: row.difficulte,
      difficulte_label: difficultyLabel(row.difficulte),
      ...(canSeeAnswers ? { reponse_correcte: row.reponse_correcte } : {}),
    })),
  };
}

// ---------------------------------------------------------------------------------------
// Présentation signée et réponse
// ---------------------------------------------------------------------------------------

/**
 * Présente une question : choix mélangés et jeton signé (la bonne réponse n'y figure qu'en
 * empreinte HMAC).
 *
 * Contexte de validation (`?resourceType=&resourceRef=`) : gravé dans le jeton. Sans
 * contexte, une question réservée (sévérité `strict`) est refusée. Dans le flux de
 * validation, une question verrouillée pour cet élève (portée ressource ou « question
 * seule ») n'est pas présentée : 403 + état du verrou.
 *
 * @param {{ code: string, query: object, getAuth: () => Promise<object|null> }} input
 *   `getAuth` n'est appelé que dans le flux de validation, ou si la question a une légende
 *   de photo (elle n'est laissée dans la charge qu'à qui gère le catalogue).
 */
async function presentQuizQuestion({ code, query, getAuth }, dbx = defaultDb) {
  const row = await quizRepository.findActiveQuestion(code, dbx);
  if (!row) throw quizError(404, { error: 'Question introuvable' });

  const db = { queryAll: dbx.queryAll, queryOne: dbx.queryOne };
  const context = await resolvePresentContext(db, { product: 'fm', query, questionCode: code });
  if (context.error) throw quizError(context.status || 400, { error: context.error });
  const allowed = await assertPresentAllowed(db, {
    product: 'fm',
    questionCode: code,
    resource: context.resource,
  });
  if (!allowed.ok) {
    throw quizError(allowed.status || 403, {
      error: allowed.error,
      reserved_for: allowed.reserved_for,
    });
  }
  let userId = null;
  let auth;
  if (context.resource) {
    // P1 (audit du 19/11/2026) : la validation d'une fiche se fait avec un compte. Sans
    // compte, aucun verrou ne pouvait être posé et chaque présentation donnait un jeton
    // neuf : on écartait les mauvais choix un à un, sans conséquence.
    auth = await getAuth();
    userId = auth?.userId ? String(auth.userId) : null;
    if (!userId) throw quizError(401, { ...LOGIN_REQUIRED_BODY });
    const open = await assertQuestionOpen(db, {
      product: 'fm',
      userId,
      resource: context.resource,
      questionCode: code,
    });
    if (!open.ok) throw quizError(open.status, { error: open.error, cooldown: open.cooldown });
  }

  const glossaryTerms = glossaryTermsForQuestion(row, await loadGlossaryLookup());
  let presentation;
  try {
    presentation = presentQuestion(row, glossaryTerms, {
      ...QCM_OPTIONS,
      extraClaims: buildFmPresentationClaims(row, query),
      resource: context.resource,
      // Le jeton d'une présentation avec contexte est réservé à ce compte (P1).
      userId: context.resource ? userId : null,
    });
  } catch (err) {
    throw quizError(400, {
      error: publicErrorMessage(err, 'Présentation impossible', { context: 'quiz_present' }),
    });
  }
  // La légende de la photo est le plus souvent le nom du sujet photographié — donc la
  // réponse. `presentQuestion` (module commun avec G&L, inchangé) la renvoie : elle est
  // retirée ici de la charge ForetMap, et rendue par `…/answer` (cf. `revealedPhotoLegende`).
  // Exception : qui gère le catalogue la garde, pour l'aperçu « Présenter » du professeur —
  // même règle que `reponse_correcte` dans le catalogue. Le compte n'est relu que si la
  // question a une légende.
  presentation.photoUrl = await neutralPhotoUrl(row);
  const { photoLegende, ...withoutLegende } = presentation;
  if (!photoLegende) return withoutLegende;
  if (auth === undefined) auth = await getAuth();
  return canSeeCatalogAnswers(auth) ? presentation : withoutLegende;
}

/** Largeur demandée à Wikimedia pour la photo d'une question (celle de `QcmQuestionPhoto`). */
const QUESTION_PHOTO_WIDTH = 960;

/** Empreinte courte de l'adresse : change avec la photo, ne dit rien du fichier. */
function photoVersion(photoUrl) {
  return crypto.createHash('sha256').update(photoUrl).digest('hex').slice(0, 10);
}

/**
 * Adresse de photo servie à l'élève. Une image distante porte souvent le nom de l'espèce dans
 * son nom de fichier (`…/Apis_mellifera.jpg`), donc la réponse : elle est remplacée par
 * l'adresse neutre `…/questions/:code/photo`. En mode `external` (images chargées directement
 * chez le tiers), le serveur ne relaie rien et l'adresse reste telle quelle, sauf avec `always`
 * (projection au tableau : le nom du fichier ne doit jamais précéder la réponse).
 */
async function neutralPhotoUrl(row, { always = false } = {}) {
  const url = String(row.photo_url || '').trim();
  if (!/^https:\/\//i.test(url)) return row.photo_url || null;
  const mode = always ? null : await getSettingValue('privacy.external_assets_mode', 'local');
  if (mode === 'external') return row.photo_url;
  return `/api/quiz/questions/${encodeURIComponent(row.question_code)}/photo?v=${photoVersion(url)}`;
}

/**
 * Question projetée au tableau par le professeur. Aucun jeton de présentation : rien ne peut
 * être répondu, donc aucune tentative enregistrée. La bonne réponse, l'explication et la
 * légende de la photo n'y sont qu'avec `withAnswer` (bouton « Montrer la réponse »).
 *
 * L'ordre des choix est mélangé mais **stable** pour une question donnée : la « réponse B »
 * reste la B après un rechargement, et entre la question et sa réponse.
 */
async function projectQuizQuestion({ code, withAnswer = false }, dbx = defaultDb) {
  const row = await quizRepository.findActiveQuestion(code, dbx);
  if (!row) throw quizError(404, { error: 'Question introuvable' });
  const allowed = await assertPresentAllowed(
    { queryAll: dbx.queryAll, queryOne: dbx.queryOne },
    { product: 'fm', questionCode: code, resource: null },
  );
  if (!allowed.ok) {
    throw quizError(allowed.status, { error: 'Question réservée à la validation d’une fiche.' });
  }
  const rank = (choice) =>
    crypto.createHash('sha256').update(`${row.question_code}|${choice.text}`).digest('hex');
  const choices = buildCanonicalChoices(row).sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
  const correctLetter = String(row.reponse_correcte || '').toUpperCase();
  const correctChoiceId = choices.findIndex((choice) => choice.letter === correctLetter);
  if (choices.length < 2 || correctChoiceId < 0) {
    throw quizError(400, { error: 'Question incomplète : elle est à corriger au catalogue.' });
  }
  const question = {
    questionCode: row.question_code,
    question: row.question,
    choices: choices.map((choice, id) => ({ id, text: choice.text })),
    photoUrl: await neutralPhotoUrl(row, { always: true }),
    photoCredit: row.photo_credit || null,
    photoLicence: row.photo_licence || null,
  };
  if (!withAnswer) return question;
  return {
    ...question,
    correctChoiceId,
    explication: String(row.feedback_correct || '').trim() || null,
    photoLegende: row.photo_legende || null,
  };
}

/**
 * Photo distante d'une question active : adresses à essayer (vignette d'abord) et empreinte.
 * @returns {Promise<{ urls: string[], version: string }>}
 */
async function getQuestionPhotoSource(code, dbx = defaultDb) {
  const row = await quizRepository.findActiveQuestionPhoto(code, dbx);
  const url = String(row?.photo_url || '').trim();
  const urls = adressesImageDistante(url, QUESTION_PHOTO_WIDTH);
  if (!urls.length) throw quizError(404, { error: 'Photo introuvable' });
  return { urls, version: photoVersion(url) };
}

/**
 * Revendications ForetMap du jeton de présentation (migration `quiz_attempt_choice`) — aucune
 * ne révèle la bonne réponse :
 *   - `qfp` : HMAC de l'empreinte de version, lié au `jti` (l'empreinte elle-même dépend de
 *     la bonne réponse et serait calculable par l'élève : jamais en clair) ;
 *   - `pat` : instant de présentation en millisecondes (durée de réponse côté serveur) ;
 *   - `org` : `tirage` si le client annonce `?origine=tirage` ;
 *   - `ses` : séance annoncée par `?pedagoSession=` (vérifiée à la réponse).
 * `org` et `ses` sont des étiquettes statistiques déclarées par le client : elles ne
 * décident de rien, et une valeur inconnue est ignorée sans erreur.
 */
function buildFmPresentationClaims(row, query) {
  const fingerprint = computeQuestionFingerprint(row);
  const origin = String(query?.origine ?? '').trim() === PRESENT_ORIGIN_DRAW;
  const session = readPedagoSessionParam({ query: query || {} });
  return ({ jti }) => ({
    qfp: fingerprintClaim({ secret: JWT_SECRET, jti, fingerprint }),
    pat: Date.now(),
    ...(origin ? { org: PRESENT_ORIGIN_DRAW } : {}),
    ...(session ? { ses: session } : {}),
  });
}

/** Ordre affiché, en lettres d'origine (`CADB`), lu dans le jeton ; `null` si illisible. */
function presentedOrder(claims) {
  const letters = Array.isArray(claims?.choiceLetters) ? claims.choiceLetters : [];
  const order = letters.map((l) => String(l || '').toUpperCase()).join('');
  return /^[A-E]{2,5}$/.test(order) ? order : null;
}

/**
 * Temps de réponse mesuré côté serveur : maintenant − instant de présentation du jeton
 * (`pat`, repli `iat` en secondes), borné à [0, 15 min]. Aucune valeur du client n'entre.
 */
function measuredDurationMs(claims, now = Date.now()) {
  const pat = Number(claims?.pat);
  const iat = Number(claims?.iat);
  let presentedAt = null;
  if (Number.isFinite(pat) && pat > 0) presentedAt = pat;
  else if (Number.isFinite(iat) && iat > 0) presentedAt = iat * 1000;
  if (presentedAt == null) return null;
  return Math.min(MAX_ANSWER_DURATION_MS, Math.max(0, Math.round(now - presentedAt)));
}

/**
 * Contexte d'une tentative : `validation` (jeton portant une ressource) > `seance` (séance
 * annoncée ET confirmée active pour ce compte par `loadActivePedagoSession`) > `tirage`
 * (origine annoncée) > `libre`. Une séance non confirmée, ou une erreur de lecture, est
 * ignorée sans erreur.
 */
async function resolveAttemptContext(dbx, { result, claims, userId }) {
  if (result?.resource) return QUIZ_ATTEMPT_CONTEXTE.VALIDATION;
  const session = typeof claims?.ses === 'string' ? claims.ses : null;
  if (session && userId) {
    try {
      const active = await loadActivePedagoSession(userId, session, {
        queryOne: dbx.queryOne,
      });
      if (active) return QUIZ_ATTEMPT_CONTEXTE.SEANCE;
    } catch (_) {
      // Étiquette statistique : une panne de lecture ne bloque pas la réponse.
    }
  }
  if (claims?.org === PRESENT_ORIGIN_DRAW) return QUIZ_ATTEMPT_CONTEXTE.TIRAGE;
  return QUIZ_ATTEMPT_CONTEXTE.LIBRE;
}

/**
 * Colonnes « réponse choisie » d'une tentative (migration `quiz_attempt_choice`), toutes lues
 * dans le jeton vérifié — jamais dans le corps de la requête.
 */
async function buildAttemptChoiceColumns(dbx, { row, result, userId }) {
  const claims = result?.claims || {};
  return {
    choixLettre: result?.selectedLetter || null,
    ordrePresente: presentedOrder(claims),
    dureeMs: measuredDurationMs(claims),
    contexte: await resolveAttemptContext(dbx, { result, claims, userId }),
    questionEmpreinte: resolvePresentedFingerprint({
      secret: JWT_SECRET,
      jti: result?.jti,
      claim: claims.qfp,
      questionRow: row,
    }),
  };
}

/**
 * Légende de la photo rendue avec la réponse (elle n'est plus dans la présentation).
 *
 * Elle accompagne une bonne réponse, et une mauvaise réponse du quiz libre. Elle est tue
 * après une mauvaise réponse du parcours de validation d'une fiche (jeton portant un contexte
 * ressource) : la même question y est reposée, et la légende donnerait la réponse — même
 * règle que `correctChoiceId`, jamais livré sur une erreur.
 *
 * @returns {string|undefined}
 */
function revealedPhotoLegende(row, result) {
  if (!result.correct && result.resource) return undefined;
  const legende = String(row?.photo_legende || '').trim();
  return legende || undefined;
}

/**
 * Verrou de re-tentative ForetMap : ne s'active que dans le flux de validation « Marquer
 * comme acquis », c'est-à-dire avec un contexte ressource. Ce contexte vient du JETON de
 * présentation (gravé par `GET …/present?resourceType=&resourceRef=`) ; le corps de la
 * requête n'est honoré que si la sévérité effective de la ressource est `advisory`
 * (lib/learningGatingLockMode.js).
 */
async function maybeRegisterCooldown(dbx, { userId, questionCode, isCorrect, result, body }) {
  const db = { queryAll: dbx.queryAll, queryOne: dbx.queryOne, execute: dbx.execute };
  const context = await resolveAnswerContext(db, {
    product: 'fm',
    tokenResource: result?.resource || null,
    bodyResource: body || null,
  });
  if (!context) return null;
  return registerFmCooldownOnWrongIfGating(db, {
    userId,
    resourceType: context.type,
    resourceRef: context.ref,
    questionCode,
    isCorrect,
  });
}

/**
 * Vérifie la réponse, consomme le jeton et enregistre la tentative. Renvoie soit le corps
 * de la réponse, soit un refus attendu (`failure`) ; toute exception est traduite en 400
 * par l'appelant.
 */
async function checkAndRecordAnswer(row, { code, body, getAuth }, dbx) {
  const result = verifyPresentationAnswer(body?.presentationToken, code, body?.choiceId, {
    ...QCM_OPTIONS,
    includeClaims: true,
  });
  const auth = await getAuth();
  // P1 (audit du 19/11/2026) : une présentation avec contexte ne se répond qu'avec le compte
  // qui l'a ouverte. Refus AVANT de consommer le jeton.
  // Contexte « fourni » : gravé dans le jeton, ou envoyé dans le corps (sévérité `advisory`).
  const bodyHasContext = body?.resourceType != null || body?.resourceRef != null;
  if ((result.resource || bodyHasContext) && !auth?.userId) {
    return { failure: { status: 401, body: { ...LOGIN_REQUIRED_BODY } } };
  }
  if (result.resource) {
    if (!result.userId || result.userId !== String(auth.userId)) {
      return { failure: { status: 403, body: { ...OTHER_ACCOUNT_BODY } } };
    }
  }
  // Question verrouillée entre-temps (autre onglet, tolérance épuisée) : refus AVANT de
  // consommer le jeton et d'enregistrer la tentative.
  if (result.resource && auth?.userId) {
    const open = await assertQuestionOpen(
      { queryAll: dbx.queryAll, queryOne: dbx.queryOne },
      { product: 'fm', userId: auth.userId, resource: result.resource, questionCode: code },
    );
    if (!open.ok) {
      return {
        failure: { status: open.status, body: { error: open.error, cooldown: open.cooldown } },
      };
    }
  }
  // Usage unique du jeton : sans cela, le même `presentationToken` permettait d'essayer tous
  // les `choiceId` jusqu'à trouver la bonne réponse — y compris pour débloquer un
  // conditionnement (fiche / tutoriel) sans l'avoir apprise.
  const consumption = await consumePresentationJti(
    { execute: dbx.execute },
    { jti: result.jti, gameId: null, teamId: null, questionCode: code },
  );
  if (consumption === 'already_used') {
    return { failure: { status: 409, body: { error: 'Présentation déjà utilisée' } } };
  }
  const glossaryTerms = glossaryTermsForQuestion(row, await loadGlossaryLookup());

  if (auth?.userId) {
    await quizRepository.insertAttempt(
      {
        userId: auth.userId,
        questionCode: code,
        categorieSlug: row.categorie_slug,
        isCorrect: result.correct,
        ...(await buildAttemptChoiceColumns(dbx, { row, result, userId: auth.userId })),
      },
      dbx,
    );
    // Badges « Lecteur de terrain » / « Notion maîtrisée » (sans attendre, jamais bloquant).
    queueNatureRewards(auth.userId, { type: 'quiz', ref: code });
  }

  // Contexte ressource (présent uniquement depuis le flux « Marquer comme acquis ») : sur une
  // mauvaise réponse à une question bloquante, pose le verrou de re-tentative (cf. cooldown).
  const cooldown = auth?.userId
    ? await maybeRegisterCooldown(dbx, {
        userId: auth.userId,
        questionCode: code,
        isCorrect: result.correct,
        result,
        body,
      })
    : null;

  return {
    body: {
      correct: result.correct,
      feedback: resolveQcmAnswerFeedback(row, result),
      correctChoiceId: result.correct ? result.correctChoiceId : undefined,
      glossaryTerms: result.correct ? glossaryTerms : undefined,
      photoLegende: revealedPhotoLegende(row, result),
      cooldown: cooldown || undefined,
    },
  };
}

/**
 * Vérifie une réponse à une présentation signée.
 *
 * Contrat historique conservé : toute erreur survenue après le chargement de la question
 * (jeton invalide, choix invalide, mais aussi échec d'écriture) est renvoyée en 400 avec son
 * message.
 *
 * @param {{ code: string, body: object, getAuth: () => Promise<object|null> }} input
 *   `body` : corps de la requête (`presentationToken`, `choiceId`, contexte ressource
 *   éventuel pour la sévérité `advisory`)
 */
async function answerQuizQuestion({ code, body, getAuth }, dbx = defaultDb) {
  const row = await quizRepository.findActiveQuestion(code, dbx);
  if (!row) throw quizError(404, { error: 'Question introuvable' });
  let outcome;
  try {
    outcome = await checkAndRecordAnswer(row, { code, body, getAuth }, dbx);
  } catch (err) {
    throw quizError(400, {
      error: publicErrorMessage(err, 'Réponse invalide', { context: 'quiz_answer' }),
    });
  }
  if (outcome.failure) throw quizError(outcome.failure.status, outcome.failure.body);
  return outcome.body;
}

// ---------------------------------------------------------------------------------------
// Statistiques
// ---------------------------------------------------------------------------------------

/** Progression d'un compte : totaux, par catégorie, vingt dernières tentatives. */
async function getLearnerProgress(userId, dbx = defaultDb) {
  const summary = await quizRepository.loadLearnerAttemptSummary(userId, dbx);
  const byCategory = await quizRepository.listLearnerAttemptsByCategory(userId, dbx);
  const recent = await quizRepository.listLearnerRecentAttempts(userId, dbx);
  return {
    attempts: Number(summary?.attempts || 0),
    correct: Number(summary?.correct || 0),
    byCategory,
    recent,
  };
}

/** Tentatives agrégées par élève et par catégorie (vue enseignant). */
async function getAttemptStats(dbx = defaultDb) {
  const byStudent = await quizRepository.listAttemptsByStudent(dbx);
  const byCategory = await quizRepository.listAttemptsByCategory(dbx);
  return { byStudent, byCategory };
}

/** Composition du catalogue actif (thèmes, catégories, difficultés, liens glossaire). */
async function getCatalogStats(dbx = defaultDb) {
  const total = await quizRepository.countActiveQuestions(dbx);
  const byTheme = await quizRepository.countActiveQuestionsByTheme(dbx);
  const byCategory = await quizRepository.countActiveQuestionsPerCategory(dbx);
  const byDifficulte = await quizRepository.countActiveQuestionsByDifficulty(dbx);
  const glossaryLinks = await quizRepository.countApprovedGlossaryLinks(dbx);
  return {
    total: Number(total?.total || 0),
    glossaryLinks: Number(glossaryLinks?.total || 0),
    byTheme,
    byCategory,
    byDifficulte,
  };
}

/**
 * Taux de réussite par question, les plus ratées d'abord. Une question que tout le monde
 * rate est plus souvent mal formulée que difficile — et si elle est bloquante, elle bloque
 * toute une classe sans raison.
 */
async function getQuestionSuccessStats({ onlyGating, minAttempts }, dbx = defaultDb) {
  const db = { queryAll: dbx.queryAll };
  const base = await listFmQuestionStats(db, { onlyGating, minAttempts });
  // Statistiques d'items (version courante, réponse choisie) : mêmes fonctions que le
  // connecteur MCP (`foretmap_quiz stats`), SQL groupé.
  const analysis = await loadFmItemAnalysis(
    db,
    base.map((s) => s.question_code),
  );
  return {
    stats: base.map((s) => withItemSignals(s, analysis.get(s.question_code))),
    effet_position: await loadFmPositionEffect(db),
    min_attempts_for_flag: MIN_ATTEMPTS_FOR_FLAG,
    suspect_success_rate: SUSPECT_SUCCESS_RATE,
    seuils: ITEM_THRESHOLDS,
  };
}

// ---------------------------------------------------------------------------------------
// Administration du catalogue
// ---------------------------------------------------------------------------------------

/** Liste complète (catalogue admin). */
async function listAdminQuestions(options, dbx = defaultDb) {
  const items = await listAdminQuestionsCrud({ queryAll: dbx.queryAll }, options);
  return { items, total: items.length };
}

/** Prochain code libre `QFnnnn`. */
async function allocateQuestionCode(dbx = defaultDb) {
  return { question_code: await allocateNextQuizQuestionCode({ queryOne: dbx.queryOne }) };
}

/** Fiche admin d'une question (toutes colonnes, thème et nom de catégorie). */
async function getAdminQuestion(code, dbx = defaultDb) {
  const question = await loadAdminQuestionDetail({ queryOne: dbx.queryOne }, code);
  if (!question) throw quizError(404, { error: 'Question introuvable' });
  return { question };
}

/**
 * Photos des fiches liées à une question, proposées à la reprise dans l'éditeur : une entrée par
 * fiche, un même fichier une seule fois par fiche. Lecture seule.
 */
async function listQuestionPlantPhotos(code, dbx = defaultDb) {
  await getAdminQuestion(code, dbx);
  const plants = new Map();
  for (const row of await quizRepository.listLinkedPlantPhotos(code, dbx)) {
    if (!adressePhotoValide(row.url)) continue;
    if (!plants.has(row.plant_id)) {
      plants.set(row.plant_id, {
        plant_id: row.plant_id,
        name: row.name,
        second_name: row.second_name || null,
        scientific_name: row.scientific_name || null,
        photos: [],
      });
    }
    const { photos } = plants.get(row.plant_id);
    if (photos.some((photo) => photo.url === row.url)) continue;
    photos.push({
      id: row.id,
      kind: row.kind,
      url: row.url,
      credit: row.credit || null,
      licence: row.licence || null,
    });
  }
  return { plants: [...plants.values()] };
}

/**
 * Crée (`code` absent) ou met à jour une question, avec ses liens par mots-clés dans la
 * même transaction (service des liens). Les erreurs du socle (400 validation, 404, 409)
 * gardent leur statut ; toute autre erreur est renvoyée en 400 (contrat historique).
 *
 * Le corps peut porter `plant_ids`, `glossary_codes` et `tutorial_ids` : la question est
 * alors rattachée à ces ressources dans la même transaction (`lib/fmQuizCrud.js`,
 * `linkQuestionToResources`), et le résultat porte `links`.
 *
 * @param {object} body corps de la requête
 * @param {{ code?: string|null, withTransaction?: Function,
 *           actor?: { userType?: string|null, userId?: string|null } }} [options]
 * @returns {Promise<{ question: object, links?: object }>}
 */
async function saveQuestionWithLinks(
  body,
  { code = null, withTransaction = defaultDb.withTransaction, actor = undefined } = {},
) {
  const options = code
    ? { question_code: code, requireExisting: true, actor }
    : { requireNew: true, actor };
  try {
    const result = await upsertQuizQuestionInTransaction(withTransaction, body || {}, options);
    if (!result.links) return { question: result.question };
    // Un lien proposé qui devient approuvé peut réserver la question à une validation.
    invalidateStrictCodesCache();
    return { question: result.question, links: result.links };
  } catch (err) {
    const fallback = code ? 'Mise à jour impossible' : 'Création impossible';
    throw quizError(err.statusCode || 400, {
      error: publicErrorMessage(err, fallback, { context: 'quiz_save' }),
    });
  }
}

/** Comme `saveQuestionWithLinks`, en ne rendant que la question (signature historique). */
async function saveQuestion(body, options = {}) {
  return (await saveQuestionWithLinks(body, options)).question;
}

/** Classeur modèle d'import. */
async function buildTemplateWorkbook() {
  return buildFmQuizTemplateWorkbook();
}

/**
 * Classeur d'export filtré. `statut` : `all`, sinon `actif` (toute autre valeur).
 * @param {object} query `statut`, `theme`, `categorieSlug`
 */
async function buildExportWorkbook(query, dbx = defaultDb) {
  const statutRaw = String(query?.statut || 'actif').toLowerCase();
  const data = await loadFmQuizExportRows(
    { queryAll: dbx.queryAll },
    {
      statut: statutRaw === 'all' ? 'all' : 'actif',
      theme: normalizeOptionalString(query?.theme),
      categorieSlug: normalizeOptionalString(query?.categorieSlug),
    },
  );
  return buildFmQuizExportWorkbook(data);
}

/**
 * Import d'un classeur (catégories + questions), en simulation si `body.dryRun`.
 *
 * G4 (audit 2026-09) : même garde que les imports GL. L'import vide d'abord ses liens par
 * mots-clés de `resource_question_links` (origin='keyword', service des liens) puis les
 * reconstruit. Sans transaction, une interruption (kill LVE, exception) laissait le
 * catalogue de questions à jour et ces rattachements glossaire effacés.
 */
async function importQuestions(body, { withTransaction = defaultDb.withTransaction } = {}) {
  const dryRun = !!body?.dryRun;
  let parsed;
  try {
    parsed = await resolveImportRows(body || {});
  } catch (err) {
    throw quizError(400, {
      error: publicErrorMessage(err, 'Fichier import invalide', { context: 'quiz_import' }),
    });
  }
  const { categoryRows, questionRows } = parsed;
  if (!Array.isArray(questionRows) || questionRows.length === 0) {
    throw quizError(400, { error: 'Feuille questions vide ou absente' });
  }
  if (questionRows.length > MAX_IMPORT_ROWS) {
    throw quizError(400, { error: `Trop de lignes (max ${MAX_IMPORT_ROWS})` });
  }
  try {
    return await withTransaction(async (tx) =>
      applyFmQuizImport(
        { queryAll: tx.queryAll, execute: tx.execute },
        categoryRows || [],
        questionRows,
        {
          dryRun,
        },
      ),
    );
  } catch (err) {
    throw quizError(400, {
      error: publicErrorMessage(err, 'Import impossible', { context: 'quiz_import' }),
    });
  }
}

module.exports = {
  FM_QCM_JWT_KIND,
  LOGIN_REQUIRED_CODE,
  QUIZ_MANAGE_PERMISSION,
  difficultyLabel,
  quizError,
  isQuizError,
  resolveNotionFilter,
  parseCategoriesQuery,
  parseDrawQuery,
  parseCatalogQuery,
  loadGlossaryLookup,
  listCategories,
  drawQuestionCode,
  measuredDurationMs,
  presentedOrder,
  MAX_ANSWER_DURATION_MS,
  canSeeCatalogAnswers,
  listCatalogQuestions,
  presentQuizQuestion,
  projectQuizQuestion,
  revealedPhotoLegende,
  answerQuizQuestion,
  getLearnerProgress,
  getAttemptStats,
  getCatalogStats,
  getQuestionSuccessStats,
  listAdminQuestions,
  allocateQuestionCode,
  getAdminQuestion,
  getQuestionPhotoSource,
  listQuestionPlantPhotos,
  saveQuestion,
  saveQuestionWithLinks,
  buildTemplateWorkbook,
  buildExportWorkbook,
  importQuestions,
};
