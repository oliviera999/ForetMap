const express = require('express');
const { queryAll, queryOne, execute, withTransaction } = require('../../database');
const {
  recordGlQcmAttemptForReader,
  registerGlCooldownOnWrongIfGating,
} = require('../../lib/learningGatingRuntime');
const { voyageurGainFor } = require('../../lib/glVoyageur');
const { requireGlPermission, hasGlPermission } = require('../../middleware/requireGlAuth');
const {
  resolveImportRows,
  applyQcmImport,
  MAX_IMPORT_ROWS,
  buildQcmTemplateWorkbook,
  buildQcmExportWorkbook,
  loadQcmExportRows,
  combineKeywords,
} = require('../../lib/glQcmImport');
const {
  loadAdminQuestionDetail,
  allocateNextGlQcmQuestionCode,
  listAdminQuestions,
  upsertGlQcmQuestion,
} = require('../../lib/glQcmCrud');
const { presentQuestion, verifyPresentationAnswer } = require('../../lib/qcmChoices');
const { resoudreRetour } = require('../../lib/glRetourQcm');
const { listGlQuestionStats } = require('../../lib/gl/qcmQuestionStats');
const { listGlNotions } = require('../../lib/gl/notionsProgramme');
const { consumeFreePresentationJti } = require('../../lib/qcmPresentationUse');
const { sendSafeError } = require('../../lib/safeErrorResponse');
const { glEditRevision, withGlEditRevision } = require('../../lib/glEditRevision');
const {
  resolvePresentContext,
  assertPresentAllowed,
  resolveAnswerContext,
  assertQuestionOpen,
  listStrictGatingQuestionCodes,
} = require('../../lib/learningGatingLockMode');
const { buildGlossaryLookupMap, matchGlossaryTermsForSpecies } = require('../../lib/glossaryMatch');
const { normalizeOptionalString } = require('../../lib/shared/httpHelpers');
const { normalizeQuestionCode } = require('../../lib/shared/questionRouteHelpers');
const { validate } = require('../../lib/validate');
const { glQcmPoolPreviewQuerySchema } = require('../../lib/glQuerySchemas');
const { parseBiomeSlugsFromQuery, loadBiomesForChapterIds } = require('../../lib/glChapterBiomes');
const { previewQuestionPool } = require('../../lib/glMarkerQuestionPool');
const { normalizeQuestionPool } = require('../../lib/glMarkerEventConfig');
const { handleQuestionDraw } = require('../../lib/gl/questionDrawShared');
const { pick } = require('../../lib/glRandom');
const asyncHandler = require('../../lib/asyncHandler');
const {
  isGlDiscoveryGuest,
  bodyHasResourceContext,
  GL_LOGIN_REQUIRED_BODY,
} = require('../../lib/gl/discoveryGuest');
const {
  GUEST_BLOCKED_BODY,
  listGuestQuizCodes,
  isGuestQuizQuestion,
} = require('../../lib/gl/guestShowcase');
const normalizeBiomeSlug = normalizeOptionalString;

const router = express.Router();

const QUESTION_SELECT = `
  SELECT question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
         choix_a, choix_b, choix_c, choix_d, choix_e,
         reponse_correcte, reponse_texte, niveau, difficulte, difficulte_label,
         notes_pedagogiques, tags, mots_cles,
         photo_url, photo_url_hd, photo_description_url, photo_filename, photo_credit,
         photo_licence, photo_licence_url, photo_legende, photo_sujet,
         wikipedia_title, wikipedia_url, photo_method, statut,
         feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e
    FROM gl_qcm_questions
`;

const { getNamedMemoryTtlCache } = require('../../lib/memoryTtlCache');

const glGlossaryLookupCache = getNamedMemoryTtlCache('gl-glossary-lookup', {
  ttlMs: 60_000,
  maxEntries: 4,
});

async function loadGlossaryLookup() {
  const cached = glGlossaryLookupCache.get('actif');
  if (cached) return cached;
  const rows = await queryAll(
    `SELECT glossary_code, terme, variantes, categorie, definition_courte
       FROM gl_glossary_terms WHERE statut = 'actif'`,
  );
  const map = buildGlossaryLookupMap(rows);
  glGlossaryLookupCache.set('actif', map);
  return map;
}

async function enrichQuestionWithGlossary(questionRow, glossaryByKey) {
  if (!questionRow) return [];
  return matchGlossaryTermsForSpecies(combineKeywords(questionRow), glossaryByKey);
}

async function loadActiveQuestion(code) {
  return queryOne(`${QUESTION_SELECT} WHERE question_code = ? AND statut = 'actif' LIMIT 1`, [
    code,
  ]);
}

/** GET /api/gl/qcm/categories */
router.get(
  '/qcm/categories',
  requireGlPermission('gl.read'),
  asyncHandler(async (_req, res) => {
    const items = await queryAll(
      `SELECT slug, nom, emoji, description, order_index
       FROM gl_qcm_categories
      ORDER BY order_index ASC, nom ASC`,
    );
    return res.json(items);
  }),
);

/** GET /api/gl/qcm/questions — liste filtrée (ordre canonique). */
router.get(
  '/qcm/questions',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    // D6 (audit du 28/12/2026) : la liste entière n'a pas d'usage dans la vitrine.
    if (isGlDiscoveryGuest(req.glAuth)) return res.status(403).json({ ...GUEST_BLOCKED_BODY });
    const biomeSlug = normalizeBiomeSlug(req.query?.biomeSlug);
    const categorieSlug = normalizeOptionalString(req.query?.categorieSlug);
    const q = normalizeOptionalString(req.query?.q);

    const params = [];
    let sql = `${QUESTION_SELECT} WHERE statut = 'actif'`;
    if (biomeSlug) {
      sql += ' AND biome_slug = ?';
      params.push(biomeSlug);
    }
    if (categorieSlug) {
      sql += ' AND categorie_slug = ?';
      params.push(categorieSlug);
    }
    sql += ' ORDER BY biome_slug ASC, categorie_slug ASC, numero_dans_categorie ASC';

    let rows = await queryAll(sql, params);
    if (q) {
      const needle = q.toLowerCase();
      rows = rows.filter((row) => {
        const hay = `${row.question} ${row.tags || ''} ${row.mots_cles || ''}`.toLowerCase();
        return hay.includes(needle);
      });
    }

    const glossaryByKey = await loadGlossaryLookup();
    // La bonne réponse n'est exposée qu'au staff (gestion de contenu) : sinon un joueur
    // (gl.read) récupère la solution de toutes les questions et triche.
    const canSeeAnswers = hasGlPermission(req.glAuth, 'gl.content.manage');
    const items = await Promise.all(
      rows.map(async (row) => {
        const item = {
          question_code: row.question_code,
          biome_slug: row.biome_slug,
          categorie_slug: row.categorie_slug,
          numero_dans_categorie: row.numero_dans_categorie,
          question: row.question,
          niveau: row.niveau,
          difficulte: row.difficulte,
          difficulte_label: row.difficulte_label,
          glossaryTerms: await enrichQuestionWithGlossary(row, glossaryByKey),
        };
        if (canSeeAnswers) item.reponse_correcte = row.reponse_correcte;
        return item;
      }),
    );

    return res.json({ items });
  }),
);

function parseCsvQuery(value) {
  const raw = normalizeOptionalString(value);
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** GET /api/gl/qcm/pool-preview — aperçu pool questions pour config repère (admin). */
// O7 — chapterId/difficulteMin/difficulteMax via le schéma partagé glQcmPoolPreviewQuerySchema
// (coercition permissive, jamais de 400 issu du schéma) ; le 400 « biomeSlugs ou chapterId
// requis » historique reste décidé par le handler, condition inchangée. Les filtres texte/CSV
// restent lus manuellement sur req.query.
router.get(
  '/qcm/pool-preview',
  requireGlPermission('gl.content.manage'),
  validate({ query: glQcmPoolPreviewQuerySchema }),
  asyncHandler(async (req, res) => {
    let biomeSlugs = parseBiomeSlugsFromQuery(req.query);
    const chapterId = req.validatedQuery?.chapterId;
    if (chapterId != null && Number.isFinite(chapterId)) {
      const biomesMap = await loadBiomesForChapterIds({ queryAll }, [chapterId]);
      const chapterBiomes = biomesMap.get(chapterId) || [];
      const chapterSlugs = chapterBiomes.map((b) => b.slug);
      biomeSlugs = biomeSlugs.length > 0 ? biomeSlugs : chapterSlugs;
    }
    if (biomeSlugs.length === 0) {
      return res.status(400).json({ error: 'biomeSlugs ou chapterId requis' });
    }

    const pool = normalizeQuestionPool({
      biomeMode: 'custom',
      biomeSlugs,
      categorieSlugs: parseCsvQuery(req.query?.categorieSlugs || req.query?.categorieSlug),
      niveaux: parseCsvQuery(req.query?.niveaux || req.query?.niveau),
      difficulteMin: req.validatedQuery?.difficulteMin,
      difficulteMax: req.validatedQuery?.difficulteMax,
      searchQuery: normalizeOptionalString(req.query?.q) || '',
      selectedQuestionCodes: parseCsvQuery(req.query?.selectedQuestionCodes),
    });

    const items = await previewQuestionPool({ queryAll }, { pool, chapterBiomeSlugs: biomeSlugs });
    return res.json({ items, total: items.length });
  }),
);

/**
 * GET /api/gl/qcm/draw — tirage aléatoire dans un pool biome(s)/catégorie. Un visiteur sans
 * compte tire dans le lot d'essai, quels que soient les biomes demandés (D3, audit 28/12/2026).
 */
router.get(
  '/qcm/draw',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    if (isGlDiscoveryGuest(req.glAuth)) {
      const codes = await listGuestQuizCodes({ queryAll, queryOne });
      if (codes.length === 0) return res.status(404).json({ error: 'Aucune question disponible' });
      return res.json({ question_code: pick(codes) });
    }
    const biomeSlugs = parseBiomeSlugsFromQuery(req.query);
    return handleQuestionDraw({ queryAll }, req, res, {
      table: 'gl_qcm_questions',
      scopeColumn: 'biome_slug',
      scopeSlugs: biomeSlugs,
      emptyScopeError: 'biomeSlug ou biomeSlugs requis',
      excludeCodes: await listStrictGatingQuestionCodes({ queryAll, queryOne }, 'gl'),
    });
  }),
);

/** GET /api/gl/qcm/questions/:code/present — mélange les choix à chaque appel. */
router.get(
  '/qcm/questions/:code/present',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const code = normalizeQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });

    const row = await loadActiveQuestion(code);
    if (!row) return res.status(404).json({ error: 'Question introuvable' });

    // O2 (audit « Découvrir sans compte », 14/12/2026) : la validation d'une ressource se fait
    // avec un compte. Un invité de découverte change de jeton à volonté : il remettait le délai
    // après erreur à zéro et laissait un verrou en base à chaque essai.
    if (isGlDiscoveryGuest(req.glAuth)) {
      if (bodyHasResourceContext(req.query)) {
        return res.status(401).json({ ...GL_LOGIN_REQUIRED_BODY });
      }
      // D3 : hors du lot d'essai, un visiteur retrouvait la réponse de n'importe quelle question.
      if (!(await isGuestQuizQuestion({ queryAll, queryOne }, code))) {
        return res.status(403).json({ ...GUEST_BLOCKED_BODY });
      }
    }

    // Contexte de validation gravé dans le jeton ; question réservée (`strict`) refusée hors flux.
    const db = { queryAll, queryOne };
    const context = await resolvePresentContext(db, {
      product: 'gl',
      query: req.query,
      questionCode: code,
    });
    if (context.error) return res.status(context.status || 400).json({ error: context.error });
    const allowed = await assertPresentAllowed(db, {
      product: 'gl',
      questionCode: code,
      resource: context.resource,
    });
    if (!allowed.ok) {
      return res
        .status(allowed.status || 403)
        .json({ error: allowed.error, reserved_for: allowed.reserved_for });
    }
    // Question verrouillée pour ce lecteur dans le flux de validation : 403 + état du verrou.
    if (context.resource) {
      const open = await assertQuestionOpen(db, {
        product: 'gl',
        glAuth: req.glAuth,
        resource: context.resource,
        questionCode: code,
      });
      if (!open.ok)
        return res.status(open.status).json({ error: open.error, cooldown: open.cooldown });
    }

    const glossaryByKey = await loadGlossaryLookup();
    const glossaryTerms = await enrichQuestionWithGlossary(row, glossaryByKey);

    try {
      const presentation = presentQuestion(row, glossaryTerms, { resource: context.resource });
      return res.json(presentation);
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Présentation impossible',
        req,
        context: 'gl.qcm.present',
      });
    }
  }),
);

/** POST /api/gl/qcm/questions/:code/answer — validation sans score partie. */
router.post(
  '/qcm/questions/:code/answer',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const code = normalizeQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });

    const row = await loadActiveQuestion(code);
    if (!row) return res.status(404).json({ error: 'Question introuvable' });

    try {
      const result = verifyPresentationAnswer(
        req.body?.presentationToken,
        code,
        req.body?.choiceId,
      );
      // O2 : contexte de ressource (jeton ou corps) sans compte → refus AVANT de consommer le
      // jeton, sans rien écrire (même contrat que ForêtMap).
      if (isGlDiscoveryGuest(req.glAuth)) {
        if (result.resource || bodyHasResourceContext(req.body)) {
          return res.status(401).json({ ...GL_LOGIN_REQUIRED_BODY });
        }
        // D3 : une présentation obtenue avec un compte ne se corrige pas avec un jeton anonyme.
        if (!(await isGuestQuizQuestion({ queryAll, queryOne }, code))) {
          return res.status(403).json({ ...GUEST_BLOCKED_BODY });
        }
      }
      // Question verrouillée entre-temps : refus AVANT de consommer le jeton et d'enregistrer.
      if (result.resource) {
        const open = await assertQuestionOpen(
          { queryAll, queryOne },
          { product: 'gl', glAuth: req.glAuth, resource: result.resource, questionCode: code },
        );
        if (!open.ok) {
          return res.status(open.status).json({ error: open.error, cooldown: open.cooldown });
        }
      }
      // Usage unique du jeton, même hors partie : sans cela, le même `presentationToken`
      // permettait d'essayer tous les `choiceId` jusqu'à trouver la bonne réponse. La
      // consommation force un nouveau tirage (choix remélangés) à chaque tentative, ce qui
      // défait le brute-force. La clé primaire (jti) arbitre l'unicité (game_id NULL hors
      // partie, cf. migration 197).
      // Invité : usage unique tenu en mémoire, rien n'est écrit en base (GL8).
      const consumption = await consumeFreePresentationJti(
        { execute },
        { glAuth: req.glAuth, jti: result.jti, questionCode: code },
      );
      if (consumption === 'already_used') {
        return res.status(409).json({ error: 'Présentation déjà utilisée' });
      }
      const glossaryByKey = await loadGlossaryLookup();
      const glossaryTerms = await enrichQuestionWithGlossary(row, glossaryByKey);
      // Tentative par lecteur, enregistree meme conditionnement eteint : une bonne reponse
      // donnee aujourd'hui doit compter le jour ou l'interrupteur sera allume (audit F3).
      const dbHandle = { queryAll, queryOne, execute };
      const attempt = await recordGlQcmAttemptForReader(dbHandle, {
        glAuth: req.glAuth,
        dataset: 'qcm',
        questionCode: code,
        isCorrect: result.correct,
        choixLettre: result.selectedLetter,
        questionRow: row,
      });
      const voyageurGain = attempt?.firstCorrect
        ? await voyageurGainFor(req.glAuth, ['qcm'])
        : null;
      // Contexte ressource : celui du JETON (flux « Marquer comme acquis ») ; le corps n'est
      // honoré qu'en sévérité `advisory` (lib/learningGatingLockMode.js).
      const context = await resolveAnswerContext(dbHandle, {
        product: 'gl',
        tokenResource: result.resource,
        bodyResource: req.body,
      });
      const cooldown = context
        ? await registerGlCooldownOnWrongIfGating(dbHandle, {
            glAuth: req.glAuth,
            resourceType: context.type,
            resourceRef: context.ref,
            questionCode: code,
            isCorrect: result.correct,
          })
        : null;
      return res.json({
        correct: result.correct,
        feedback: resoudreRetour(row, result),
        correctChoiceId: result.correct ? result.correctChoiceId : undefined,
        glossaryTerms: result.correct ? glossaryTerms : undefined,
        cooldown: cooldown || undefined,
        voyageurGain: voyageurGain || undefined,
      });
    } catch (err) {
      // AP2 : seul un refus métier (jeton, choix) renvoie son message ; une panne → 500.
      return sendSafeError(res, err, {
        fallbackMessage: 'Réponse invalide',
        req,
        context: 'gl.qcm.answer',
      });
    }
  }),
);

/** GET /api/gl/admin/qcm/stats */
router.get(
  '/admin/qcm/stats',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const total = await queryOne(
      `SELECT COUNT(*) AS total FROM gl_qcm_questions WHERE statut = 'actif'`,
    );
    const byBiome = await queryAll(
      `SELECT biome_slug, COUNT(*) AS effectif
       FROM gl_qcm_questions WHERE statut = 'actif'
      GROUP BY biome_slug ORDER BY effectif DESC`,
    );
    const byCategory = await queryAll(
      `SELECT categorie_slug, COUNT(*) AS effectif
       FROM gl_qcm_questions WHERE statut = 'actif'
      GROUP BY categorie_slug ORDER BY effectif DESC`,
    );
    const byDifficulte = await queryAll(
      `SELECT difficulte, COUNT(*) AS effectif
       FROM gl_qcm_questions WHERE statut = 'actif'
      GROUP BY difficulte ORDER BY difficulte ASC`,
    );
    const glossaryLinks = await queryOne(
      `SELECT COUNT(*) AS total FROM gl_resource_question_links
        WHERE question_dataset = 'qcm' AND resource_type = 'glossary' AND status = 'approved'`,
    );
    return res.json({
      total: Number(total?.total || 0),
      glossaryLinks: Number(glossaryLinks?.total || 0),
      byBiome,
      byCategory,
      byDifficulte,
    });
  }),
);

/** GET /api/gl/admin/qcm/question-stats — réussite et choix par question, suspectes d'abord. */
router.get(
  '/admin/qcm/question-stats',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => res.json(await listGlQuestionStats({ queryAll }, 'qcm'))),
);

/** GET /api/gl/admin/qcm/import/template — modèle XLSX (feuilles categories + questions). */
router.get(
  '/admin/qcm/import/template',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const buffer = await buildQcmTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="foretmap-gl-modele-qcm.xlsx"');
    return res.send(buffer);
  }),
);

/** GET /api/gl/admin/qcm/export — export XLSX ré-importable. */
router.get(
  '/admin/qcm/export',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : 'actif';
    const biomeSlug = normalizeBiomeSlug(req.query?.biomeSlug);
    const categorieSlug = normalizeOptionalString(req.query?.categorieSlug);
    const data = await loadQcmExportRows({ queryAll }, { statut, biomeSlug, categorieSlug });
    const buffer = await buildQcmExportWorkbook(data);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="foretmap-gl-export-qcm.xlsx"');
    return res.send(buffer);
  }),
);

/** POST /api/gl/admin/qcm/import */
router.post(
  '/admin/qcm/import',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    let parsed;
    try {
      parsed = await resolveImportRows(req.body || {});
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Fichier import invalide',
        trustPlainErrors: true,
        req,
      });
    }
    const { categoryRows, questionRows } = parsed;
    if (!Array.isArray(questionRows) || questionRows.length === 0) {
      return res.status(400).json({ error: 'Feuille questions vide ou absente' });
    }
    if (questionRows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de lignes (max ${MAX_IMPORT_ROWS})` });
    }
    try {
      // G4 (audit 2026-09) : l'import écrit en transaction — une interruption ne
      // laisse pas un catalogue partiellement écrit (liens glossaire régénérés inclus).
      const report = await withTransaction(async (tx) =>
        applyQcmImport(
          { queryAll: tx.queryAll, execute: tx.execute },
          categoryRows || [],
          questionRows,
          {
            dryRun,
          },
        ),
      );
      return res.json({ report });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Import impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

/** GET /api/gl/admin/qcm/notions — notions du programme travaillées par les questions actives. */
router.get(
  '/admin/qcm/notions',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => res.json(await listGlNotions({ queryAll }))),
);

/** GET /api/gl/admin/qcm/questions — liste complète (catalogue admin). */
router.get(
  '/admin/qcm/questions',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const items = await listAdminQuestions(
      { queryAll },
      {
        biomeSlug: req.query?.biomeSlug,
        categorieSlug: req.query?.categorieSlug,
        niveau: req.query?.niveau,
        usageTenir: req.query?.usageTenir,
        notionId: req.query?.notionId,
        q: req.query?.q,
        statut: req.query?.statut,
        sort: req.query?.sort,
      },
    );
    return res.json({ items, total: items.length });
  }),
);

/** GET /api/gl/admin/qcm/questions/next-code */
router.get(
  '/admin/qcm/questions/next-code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const question_code = await allocateNextGlQcmQuestionCode({ queryOne });
    return res.json({ question_code });
  }),
);

/** GET /api/gl/admin/qcm/questions/:code */
router.get(
  '/admin/qcm/questions/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = normalizeQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const edit_revision = await glEditRevision('gl_qcm_questions', code);
    const question = await loadAdminQuestionDetail({ queryAll, queryOne }, code);
    if (!question) return res.status(404).json({ error: 'Question introuvable' });
    return res.json({ question, edit_revision });
  }),
);

/** POST /api/gl/admin/qcm/questions */
router.post(
  '/admin/qcm/questions',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const result = await upsertGlQcmQuestion({ queryAll, queryOne, execute }, req.body || {}, {
        requireNew: true,
      });
      const { question } = result;
      const edit_revision = await glEditRevision('gl_qcm_questions', question.question_code);
      return res.status(201).json({ ok: true, created: true, question, edit_revision });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Création impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

/** PUT /api/gl/admin/qcm/questions/:code */
router.put(
  '/admin/qcm/questions/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = normalizeQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    try {
      const saved = await withGlEditRevision('gl_qcm_questions', code, req.body, (body, tx) =>
        upsertGlQcmQuestion(tx, body, { question_code: code, requireExisting: true }),
      );
      if (saved.error) return res.status(saved.error.status).json(saved.error.body);
      const { question } = saved.result;
      return res.json({ ok: true, created: false, question, edit_revision: saved.edit_revision });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Mise à jour impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

module.exports = {
  router,
  loadActiveQuestion,
  enrichQuestionWithGlossary,
  loadGlossaryLookup,
  presentQuestion,
  verifyPresentationAnswer,
  glQcmPoolPreviewQuerySchema, // exporté pour test no-DB du contrat O7
};
