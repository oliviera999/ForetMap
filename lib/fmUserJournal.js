'use strict';

/**
 * Carnet utilisateur ForetMap — miroir du carnet personnel GL (`lib/glPlayerJournal.js`),
 * isolé (tables `user_journal_*`, pas de `gl_*`).
 */

const { queryOne, queryAll, execute } = require('../database');
const { getSettingValue } = require('./settings');
const {
  normalizeResourceType,
  normalizeResourceRef,
  FORETMAP_RESOURCE_TYPES,
} = require('./shared/resourceQuestionGatingCore');
const {
  truncatePlainText,
  pickImageUrl,
  makeEmbedCard,
  createJournalEmbedExtractor,
  countJournalChars,
  checkNewJournalEmbeds,
  normalizeArticleTitle,
} = require('./shared/journalCore');
const { placeholders } = require('./shared/httpHelpers');
const {
  PERSONAL_RESOURCE_TYPES,
  PERSONAL_RESOURCE_LABELS,
  isPersonalResourceType,
  loadPersonalResources,
  searchPersonalResources,
} = require('./fmJournalPersonalResources');

const JOURNAL_ASSET_PREFIX = 'user-journal';
const EMBED_TYPES = new Set([
  'plant',
  'glossary',
  'tutorial',
  'module_stub',
  ...PERSONAL_RESOURCE_TYPES,
]);
const MODULE_STUB_REFS = new Set(['plants', 'glossary', 'tutorials', 'foodweb', 'visit', 'quiz']);
/**
 * Éléments que l'élève peut mettre dans son carnet. Liste propre au carnet : les types « qui
 * s'apprennent » (`FORETMAP_RESOURCE_TYPES`) servent aussi au contrôle par questions, où une zone,
 * une observation ou une clé n'ont rien à faire.
 */
const IMPORT_TYPES = new Set([...FORETMAP_RESOURCE_TYPES, ...PERSONAL_RESOURCE_TYPES]);

const MODULE_STUB_TITLES = {
  plants: 'Biodiversité',
  glossary: 'Glossaire',
  tutorials: 'Tutoriels',
  foodweb: 'Réseau trophique',
  visit: 'Visite',
  quiz: 'Quiz',
};

const EMBED_LABELS = {
  plant: 'Espèce',
  glossary: 'Glossaire',
  tutorial: 'Tutoriel',
  module_stub: 'Module',
  ...PERSONAL_RESOURCE_LABELS,
};

/** Accepte les encarts neutres et l’ancien format GL (compat markdown partagé). */
const extractJournalEmbeds = createJournalEmbedExtractor({
  tagRe: /<aside\b[^>]*class="[^"]*(?:journal-embed|gl-journal-embed)[^"]*"[^>]*>/gi,
  typeAttrs: [/data-embed-type=["']([^"']+)["']/i, /data-gl-embed-type=["']([^"']+)["']/i],
  refAttrs: [/data-ref=["']([^"']+)["']/i, /data-gl-ref=["']([^"']+)["']/i],
});

let observationMigrationPromise = null;

function userJournalUploadPrefix(userId) {
  return `${JOURNAL_ASSET_PREFIX}/${String(userId)}`;
}

function journalAssetFileUrl(assetId) {
  return `/api/user-journal/assets/${Number(assetId)}/file`;
}

function isAllowedJournalImageUrl(url, userId) {
  const s = String(url || '').trim();
  const prefix = `/uploads/${userJournalUploadPrefix(userId)}/`;
  if (s.startsWith(prefix) && !s.includes('..')) return true;
  // Chemins legacy observations/… migrés sans copie disque
  if (s.startsWith('/uploads/observations/') && !s.includes('..')) return true;
  // Route API authentifiée (illustrations privées, y compris après réécriture)
  if (/^\/api\/user-journal\/assets\/\d+\/file$/.test(s)) return true;
  return false;
}

/** Remplace les URL `/uploads/…` d'illustrations par la route API autorisée. */
function rewriteJournalImageUrls(bodyMarkdown, assets) {
  let out = String(bodyMarkdown || '');
  if (!out || !Array.isArray(assets)) return out;
  for (const asset of assets) {
    const path = String(asset.asset_path || '');
    if (!path || path.includes('..')) continue;
    const publicUrl = `/uploads/${path}`;
    if (!out.includes(publicUrl)) continue;
    out = out.split(publicUrl).join(journalAssetFileUrl(asset.id));
  }
  return out;
}

function stripDisallowedImageUrls(bodyMarkdown, userId) {
  const text = String(bodyMarkdown || '');
  return text
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i);
      const src = srcMatch ? srcMatch[1] : '';
      if (isAllowedJournalImageUrl(src, userId)) return tag;
      return '';
    })
    .replace(/!\[[^\]]*]\([^)]+\)/g, (mdImg) => {
      const urlMatch = mdImg.match(/\(([^)]+)\)/);
      const url = urlMatch ? urlMatch[1].trim() : '';
      if (isAllowedJournalImageUrl(url, userId)) return mdImg;
      return '';
    });
}

async function getUserJournalLimits() {
  const maxCharsRaw = Number(await getSettingValue('observations.journal_max_chars', 0));
  const maxAssetsRaw = Number(await getSettingValue('observations.journal_max_assets', 0));
  return {
    maxChars: Number.isFinite(maxCharsRaw) && maxCharsRaw > 0 ? maxCharsRaw : 0,
    maxAssets: Number.isFinite(maxAssetsRaw) && maxAssetsRaw > 0 ? maxAssetsRaw : 0,
  };
}

async function countArticleAssets(articleId) {
  const row = await queryOne(
    'SELECT COUNT(*) AS n FROM user_journal_article_assets WHERE article_id = ?',
    [Number(articleId)],
  );
  return Number(row?.n) || 0;
}

/**
 * Contrôle d'un encart ; `missing` : bien formé, mais élément supprimé, archivé ou hors d'accès
 * de l'auteur (`req`) — la même réponse, pour ne pas révéler qu'il existe.
 */
async function checkJournalEmbed(embed, req = null) {
  if (!EMBED_TYPES.has(embed.type)) {
    return { error: `Type d’encart inconnu : ${embed.type}` };
  }
  if (isPersonalResourceType(embed.type)) {
    const found = await loadPersonalResources(req, embed.type, [embed.ref], { ownOnly: true });
    if (found.has(embed.ref)) return { ok: true };
    return { error: `${EMBED_LABELS[embed.type]} introuvable : ${embed.ref}`, missing: true };
  }
  if (embed.type === 'module_stub') {
    if (!MODULE_STUB_REFS.has(embed.ref)) {
      return { error: `Référence module inconnue : ${embed.ref}` };
    }
    return { ok: true };
  }
  if (embed.type === 'plant') {
    const plantId = Number(embed.ref);
    if (!Number.isFinite(plantId) || plantId <= 0) {
      return { error: 'Identifiant d’espèce invalide' };
    }
    const row = await queryOne('SELECT id FROM plants WHERE id = ? LIMIT 1', [plantId]);
    if (!row) return { error: `Espèce introuvable : ${embed.ref}`, missing: true };
    return { ok: true };
  }
  if (embed.type === 'glossary') {
    const row = await queryOne(
      "SELECT glossary_code FROM glossary_terms WHERE glossary_code = ? AND statut = 'actif' LIMIT 1",
      [embed.ref],
    );
    if (!row) return { error: `Terme glossaire introuvable : ${embed.ref}`, missing: true };
    return { ok: true };
  }
  if (embed.type === 'tutorial') {
    const tutorialId = Number(embed.ref);
    if (!Number.isFinite(tutorialId) || tutorialId <= 0) {
      return { error: 'Identifiant de tutoriel invalide' };
    }
    const row = await queryOne('SELECT id FROM tutorials WHERE id = ? AND is_active = 1 LIMIT 1', [
      tutorialId,
    ]);
    if (!row) return { error: `Tutoriel introuvable : ${embed.ref}`, missing: true };
  }
  return { ok: true };
}

/**
 * Résout titres + cartes enrichies pour les encarts journal (batch par type).
 * Clés `type|ref`. Refs introuvables ou hors d'accès du lecteur omises (repli client).
 * @param {Array<{ type: string, ref: string }>} embeds
 * @param {import('express').Request|null} [req] lecteur : sans lui, ni zone, ni observation, ni clé
 * @returns {Promise<{ titles: Record<string, string>, cards: Record<string, object> }>}
 */
async function resolveJournalEmbedCards(embeds, req = null) {
  const cards = {};
  const wanted = Object.fromEntries([...IMPORT_TYPES].map((type) => [type, new Set()]));
  for (const e of Array.isArray(embeds) ? embeds : []) {
    const type = String(e?.type || '')
      .trim()
      .toLowerCase();
    const ref = String(e?.ref || '').trim();
    if (!EMBED_TYPES.has(type) || !ref) continue;
    if (type === 'module_stub') {
      if (MODULE_STUB_REFS.has(ref)) {
        const card = makeEmbedCard({
          title: MODULE_STUB_TITLES[ref] || ref,
          label: EMBED_LABELS.module_stub,
          imageUrl: null,
          excerpt: null,
        });
        if (card) cards[`module_stub|${ref}`] = card;
      }
      continue;
    }
    if (wanted[type]) wanted[type].add(ref);
  }

  const plantIds = [...wanted.plant]
    .map((r) => Number(r))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (plantIds.length) {
    const placeholders = plantIds.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT id, name, description, habitat, photo, photo_species
         FROM plants WHERE id IN (${placeholders})`,
      plantIds,
    );
    for (const r of rows) {
      const card = makeEmbedCard({
        title: r.name,
        label: EMBED_LABELS.plant,
        imageUrl: pickImageUrl(r.photo, r.photo_species),
        excerpt: truncatePlainText(r.description) || truncatePlainText(r.habitat),
      });
      if (card) cards[`plant|${r.id}`] = card;
    }
  }

  const glossaryCodes = [...wanted.glossary];
  if (glossaryCodes.length) {
    const placeholders = glossaryCodes.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT glossary_code, terme, definition_courte, definition_complete
         FROM glossary_terms WHERE statut = 'actif' AND glossary_code IN (${placeholders})`,
      glossaryCodes,
    );
    for (const r of rows) {
      const card = makeEmbedCard({
        title: r.terme,
        label: EMBED_LABELS.glossary,
        imageUrl: null,
        excerpt: truncatePlainText(r.definition_courte) || truncatePlainText(r.definition_complete),
      });
      if (card) cards[`glossary|${r.glossary_code}`] = card;
    }
  }

  const tutorialIds = [...wanted.tutorial]
    .map((r) => Number(r))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (tutorialIds.length) {
    const placeholders = tutorialIds.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT id, title, summary, html_content, cover_image_url
         FROM tutorials WHERE is_active = 1 AND id IN (${placeholders})`,
      tutorialIds,
    );
    for (const r of rows) {
      const card = makeEmbedCard({
        title: r.title,
        label: EMBED_LABELS.tutorial,
        imageUrl: pickImageUrl(r.cover_image_url),
        excerpt: truncatePlainText(r.summary) || truncatePlainText(r.html_content),
      });
      if (card) cards[`tutorial|${r.id}`] = card;
    }
  }

  for (const type of PERSONAL_RESOURCE_TYPES) {
    for (const item of (await loadPersonalResources(req, type, wanted[type])).values()) {
      const card = makeEmbedCard({ ...item, label: EMBED_LABELS[type] });
      if (card) cards[`${type}|${item.ref}`] = card;
    }
  }

  const titles = {};
  for (const [key, card] of Object.entries(cards)) {
    titles[key] = card.title;
  }
  return { titles, cards };
}

async function resolveJournalEmbedTitles(embeds, req = null) {
  const { titles } = await resolveJournalEmbedCards(embeds, req);
  return titles;
}

/**
 * Valide le corps d'un article.
 * @param {string} bodyMarkdown
 * @param {string} userId
 * @param {object} [options]
 * @param {string|null} [options.previousBody] texte enregistré : ses encarts ne sont pas recontrôlés
 * @param {boolean} [options.tolerateMissingEmbeds] brouillon hors ligne (`checkNewJournalEmbeds`)
 * @param {import('express').Request|null} [options.req] auteur : zones, observations et clés sont
 *   contrôlées avec ses droits
 */
async function validateArticleBody(
  bodyMarkdown,
  userId,
  { previousBody = null, tolerateMissingEmbeds = false, req = null } = {},
) {
  const limits = await getUserJournalLimits();
  const cleaned = stripDisallowedImageUrls(bodyMarkdown, userId);
  const charCount = countJournalChars(cleaned);
  if (limits.maxChars > 0 && charCount > limits.maxChars) {
    return { error: `Texte trop long (${charCount} / ${limits.maxChars} caractères)` };
  }
  const embeds = extractJournalEmbeds(cleaned);
  const embedCheck = await checkNewJournalEmbeds(embeds, (e) => checkJournalEmbed(e, req), {
    previousEmbeds: extractJournalEmbeds(previousBody),
    tolerateMissing: tolerateMissingEmbeds,
  });
  if (embedCheck.error) return embedCheck;
  return { ok: true, bodyMarkdown: cleaned, charCount, limits };
}

function mapAsset(a) {
  return {
    id: Number(a.id),
    url: journalAssetFileUrl(a.id),
    mimeType: a.mime_type || null,
    byteSize: Number(a.byte_size) || 0,
    createdAt: a.created_at,
  };
}

function serializeArticle(row, assets, zoneName = null) {
  const rawBody = row?.body_markdown != null ? String(row.body_markdown) : '';
  const bodyMarkdown = rewriteJournalImageUrls(rawBody, assets);
  return {
    id: Number(row.id),
    title: row?.title != null ? String(row.title) : '',
    bodyMarkdown,
    zoneId: row?.zone_id != null ? String(row.zone_id) : null,
    zoneName: zoneName || row?.zone_name || null,
    pinned: !!row?.pinned,
    createdAt: row?.created_at || null,
    updatedAt: row?.updated_at || null,
    usage: {
      charCount: countJournalChars(bodyMarkdown),
      assetCount: assets.length,
    },
    assets: assets.map(mapAsset),
  };
}

async function getArticleAssets(articleId) {
  return queryAll(
    `SELECT id, asset_path, mime_type, byte_size, created_at
       FROM user_journal_article_assets
      WHERE article_id = ?
      ORDER BY id ASC`,
    [Number(articleId)],
  );
}

async function getArticleOwned(articleId, userId) {
  return queryOne(
    `SELECT id, user_id, title, body_markdown, zone_id, pinned, created_at, updated_at
       FROM user_journal_articles
      WHERE id = ? AND user_id = ? LIMIT 1`,
    [Number(articleId), String(userId)],
  );
}

async function getArticleDto(articleId) {
  const row = await queryOne(
    `SELECT a.id, a.title, a.body_markdown, a.zone_id, a.pinned, a.created_at, a.updated_at,
            z.name AS zone_name
       FROM user_journal_articles a
       LEFT JOIN zones z ON z.id = a.zone_id
      WHERE a.id = ? LIMIT 1`,
    [Number(articleId)],
  );
  if (!row) return null;
  const assets = await getArticleAssets(Number(articleId));
  return serializeArticle(row, assets, row.zone_name);
}

async function getArticlesForUser(userId) {
  const uid = String(userId);
  await migrateObservationLogsOnce();
  const limits = await getUserJournalLimits();
  const rows = await queryAll(
    `SELECT a.id, a.title, a.body_markdown, a.zone_id, a.pinned, a.created_at, a.updated_at,
            z.name AS zone_name
       FROM user_journal_articles a
       LEFT JOIN zones z ON z.id = a.zone_id
      WHERE a.user_id = ?
      ORDER BY a.created_at DESC, a.id DESC`,
    [uid],
  );
  const assetsByArticle = new Map();
  if (rows.length) {
    const ids = rows.map((r) => Number(r.id));
    const assets = await queryAll(
      `SELECT id, article_id, asset_path, mime_type, byte_size, created_at
         FROM user_journal_article_assets
        WHERE article_id IN (${ids.map(() => '?').join(', ')})
        ORDER BY id ASC`,
      ids,
    );
    for (const a of assets) {
      const key = Number(a.article_id);
      if (!assetsByArticle.has(key)) assetsByArticle.set(key, []);
      assetsByArticle.get(key).push(a);
    }
  }
  return {
    userId: uid,
    limits: { maxChars: limits.maxChars, maxAssets: limits.maxAssets },
    articles: rows.map((r) =>
      serializeArticle(r, assetsByArticle.get(Number(r.id)) || [], r.zone_name),
    ),
  };
}

/** Titre actuel des éléments « qui s'apprennent » : table, clé et colonne du titre. */
const LEARNABLE_TITLE_QUERIES = {
  plant: 'SELECT id AS ref, name AS title FROM plants WHERE id IN',
  glossary:
    'SELECT glossary_code AS ref, terme AS title FROM glossary_terms WHERE glossary_code IN',
  tutorial: 'SELECT id AS ref, title FROM tutorials WHERE id IN',
};

/** Clé de rapprochement : la base compare les codes du glossaire sans la casse. */
const titleKey = (ref) => String(ref).trim().toLowerCase();

/** Titres actuels d'un type, une requête quel que soit le nombre d'éléments. */
async function loadLearnableTitles(type, refs) {
  const list = type === 'glossary' ? refs : refs.map(Number).filter(Number.isFinite);
  if (!list.length) return new Map();
  const rows = await queryAll(`${LEARNABLE_TITLE_QUERIES[type]} (${placeholders(list)})`, list);
  return new Map(rows.map((r) => [titleKey(r.ref), String(r.title || '').trim()]));
}

async function resolveResourceTitle(resourceType, resourceRef) {
  const type = normalizeResourceType(resourceType, FORETMAP_RESOURCE_TYPES);
  const ref = normalizeResourceRef(resourceRef);
  if (!type || !ref) return null;
  return (await loadLearnableTitles(type, [ref])).get(titleKey(ref)) || null;
}

async function resourceExists(resourceType, resourceRef) {
  const type = normalizeResourceType(resourceType, FORETMAP_RESOURCE_TYPES);
  const ref = normalizeResourceRef(resourceRef);
  if (!type || !ref) return false;
  if (type === 'plant') {
    const row = await queryOne('SELECT id FROM plants WHERE id = ? LIMIT 1', [Number(ref)]);
    return !!row;
  }
  if (type === 'glossary') {
    const row = await queryOne(
      "SELECT glossary_code FROM glossary_terms WHERE glossary_code = ? AND statut = 'actif' LIMIT 1",
      [ref],
    );
    return !!row;
  }
  if (type === 'tutorial') {
    const row = await queryOne('SELECT id FROM tutorials WHERE id = ? AND is_active = 1 LIMIT 1', [
      Number(ref),
    ]);
    return !!row;
  }
  return false;
}

/**
 * Ressource « apprise / découverte » selon les tables FM existantes :
 * plant → user_plant_observation_events ; glossary → learning_acknowledgements ;
 * tutorial → user_tutorial_reads.
 */
async function hasLearnedResource(userId, resourceType, resourceRef) {
  const type = normalizeResourceType(resourceType, FORETMAP_RESOURCE_TYPES);
  const ref = normalizeResourceRef(resourceRef);
  const uid = String(userId);
  if (!type || !ref || !uid) return false;
  if (type === 'plant') {
    const row = await queryOne(
      `SELECT 1 AS ok FROM user_plant_observation_events
        WHERE user_id = ? AND plant_id = ? LIMIT 1`,
      [uid, Number(ref)],
    );
    return !!row;
  }
  if (type === 'glossary') {
    const row = await queryOne(
      `SELECT 1 AS ok FROM learning_acknowledgements
        WHERE user_id = ? AND target_type = 'glossary' AND target_code = ? LIMIT 1`,
      [uid, ref],
    );
    return !!row;
  }
  if (type === 'tutorial') {
    const row = await queryOne(
      `SELECT 1 AS ok FROM user_tutorial_reads
        WHERE user_id = ? AND tutorial_id = ? LIMIT 1`,
      [uid, Number(ref)],
    );
    return !!row;
  }
  return false;
}

/**
 * Éléments ajoutés au carnet de `userId`, tels que le lecteur (`req`) a le droit de les voir.
 *
 * Titre actuel si l'élément lui est accessible. Sinon : l'élève relit dans son propre carnet le
 * titre gardé à l'ajout ; un autre lecteur ne voit qu'un nom de type (« Observation »), car ce
 * titre dit ce qu'il n'a pas le droit de lire ailleurs. `available` : la fiche s'ouvre encore.
 *
 * @param {string} userId
 * @param {{ req?: import('express').Request|null }} [options]
 */
async function getUserJournalImports(userId, { req = null } = {}) {
  await migrateObservationLogsOnce();
  const rows = await queryAll(
    `SELECT id, resource_type, resource_ref, title, pinned, created_at
       FROM user_journal_imports
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC`,
    [String(userId)],
  );
  const refsOf = (type) =>
    rows.filter((r) => r.resource_type === type).map((r) => String(r.resource_ref));
  const learnable = new Map();
  const personal = new Map();
  await Promise.all([
    ...FORETMAP_RESOURCE_TYPES.map(async (type) => {
      learnable.set(type, await loadLearnableTitles(type, refsOf(type)));
    }),
    ...PERSONAL_RESOURCE_TYPES.map(async (type) => {
      personal.set(type, await loadPersonalResources(req, type, refsOf(type)));
    }),
  ]);
  const ownReader = String(req?.auth?.userId || '') === String(userId);
  return rows.map((r) => {
    const type = r.resource_type;
    const dto = {
      id: Number(r.id),
      resourceType: type,
      resourceRef: r.resource_ref,
      title: r.title != null ? String(r.title) : '',
      available: true,
      mapId: null,
      pinned: !!r.pinned,
      createdAt: r.created_at,
    };
    if (!isPersonalResourceType(type)) {
      dto.title = learnable.get(type)?.get(titleKey(r.resource_ref)) || dto.title;
      return dto;
    }
    const item = personal.get(type).get(String(r.resource_ref));
    if (item) return { ...dto, title: item.title, mapId: item.mapId };
    return { ...dto, title: ownReader ? dto.title : EMBED_LABELS[type], available: false };
  });
}

async function getUserJournalImportRefs(userId) {
  const rows = await queryAll(
    `SELECT resource_type, resource_ref
       FROM user_journal_imports
      WHERE user_id = ?`,
    [String(userId)],
  );
  return rows.map((r) => ({
    resourceType: r.resource_type,
    resourceRef: String(r.resource_ref),
  }));
}

async function setArticlePinned(articleId, userId, pinned) {
  const result = await execute(
    'UPDATE user_journal_articles SET pinned = ? WHERE id = ? AND user_id = ?',
    [pinned ? 1 : 0, Number(articleId), String(userId)],
  );
  return Number(result?.affectedRows) || 0;
}

async function setImportPinned(importId, userId, pinned) {
  const result = await execute(
    'UPDATE user_journal_imports SET pinned = ? WHERE id = ? AND user_id = ?',
    [pinned ? 1 : 0, Number(importId), String(userId)],
  );
  return Number(result?.affectedRows) || 0;
}

/**
 * `observation_logs.created_at` est un `DATETIME(3)` depuis la migration 254 ; il remonte
 * donc déjà en objet `Date`, que cette fonction laisse passer tel quel.
 *
 * Elle reste nécessaire pour les reprises : un export antérieur à la migration porte encore
 * la chaîne ISO-8601 UTC (`2026-09-13T12:37:27.071Z`) ou, plus rarement, la forme locale
 * `2026-04-05 18:04:00`. Passer l'une ou l'autre telle quelle à l'INSERT vers
 * `user_journal_articles.created_at` échouait en `ER_TRUNCATED_WRONG_VALUE`, et la reprise
 * renvoyait un 500 sur `GET /api/user-journal/me` dès qu'une observation restait à migrer.
 *
 * On repasse donc par un `Date`, que `mysql2` sérialise comme le repli `new Date()` juste à
 * côté. Une valeur illisible retombe sur maintenant plutôt que de bloquer toute la reprise.
 */
function legacyTimestampToDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? new Date() : value;
  if (value == null || value === '') return new Date();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

async function migrateObservationLogsOnce() {
  if (observationMigrationPromise) return observationMigrationPromise;
  observationMigrationPromise = (async () => {
    try {
      const pending = await queryAll(
        `SELECT o.id, o.student_id, o.zone_id, o.content, o.image_path, o.created_at
           FROM observation_logs o
          WHERE NOT EXISTS (
            SELECT 1 FROM user_journal_observation_map m WHERE m.observation_id = o.id
          )
          ORDER BY o.id ASC
          LIMIT 500`,
      );
      for (const o of pending) {
        const result = await execute(
          `INSERT INTO user_journal_articles
             (user_id, title, body_markdown, zone_id, pinned, created_at, updated_at)
           VALUES (?, NULL, ?, ?, 0, ?, ?)`,
          [
            o.student_id,
            o.content != null ? String(o.content) : '',
            o.zone_id || null,
            legacyTimestampToDate(o.created_at),
            legacyTimestampToDate(o.created_at),
          ],
        );
        const articleId = result.insertId;
        await execute(
          `INSERT INTO user_journal_observation_map (observation_id, article_id, created_at)
           VALUES (?, ?, NOW())`,
          [o.id, articleId],
        );
        if (o.image_path) {
          await execute(
            `INSERT INTO user_journal_article_assets
               (article_id, user_id, asset_path, mime_type, byte_size, created_at)
             VALUES (?, ?, ?, 'image/jpeg', 0, ?)`,
            [articleId, o.student_id, o.image_path, legacyTimestampToDate(o.created_at)],
          );
        }
      }
      if (pending.length >= 500) {
        observationMigrationPromise = null;
      }
    } catch (err) {
      observationMigrationPromise = null;
      throw err;
    }
  })();
  return observationMigrationPromise;
}

async function searchJournalEmbeds(type, q, limit = 20, req = null) {
  const t = String(type || '')
    .trim()
    .toLowerCase();
  const query = String(q || '').trim();
  const lim = Math.min(Math.max(Number(limit) || 20, 1), 50);
  if (!EMBED_TYPES.has(t) || t === 'module_stub') return [];
  if (query.length < 1) return [];
  const like = '%' + query.replace(/[%_]/g, '') + '%';
  if (isPersonalResourceType(t)) {
    const found = await searchPersonalResources(req, t, like, lim);
    return found.map(({ ref, title }) => ({ type: t, ref, title }));
  }
  if (t === 'plant') {
    // Noms reconnus de la fiche (autres noms et variantes, `plant_name_aliases`, migration
    // 304) au lieu de `plants.second_name` (audit du 25/09/2026, § 3.5 — temps 1).
    const rows = await queryAll(
      `SELECT id AS ref, name AS title FROM plants
        WHERE name LIKE ? OR scientific_name LIKE ?
           OR EXISTS (SELECT 1 FROM plant_name_aliases a WHERE a.plant_id = plants.id AND a.alias LIKE ?)
        ORDER BY name ASC LIMIT ` + lim,
      [like, like, like],
    );
    return rows.map((r) => ({ type: 'plant', ref: String(r.ref), title: String(r.title || '') }));
  }
  if (t === 'glossary') {
    const rows = await queryAll(
      "SELECT glossary_code AS ref, terme AS title FROM glossary_terms WHERE statut = 'actif' AND (terme LIKE ? OR glossary_code LIKE ?) ORDER BY terme ASC LIMIT " +
        lim,
      [like, like],
    );
    return rows.map((r) => ({
      type: 'glossary',
      ref: String(r.ref),
      title: String(r.title || ''),
    }));
  }
  if (t === 'tutorial') {
    const rows = await queryAll(
      'SELECT id AS ref, title FROM tutorials WHERE is_active = 1 AND title LIKE ? ORDER BY title ASC LIMIT ' +
        lim,
      [like],
    );
    return rows.map((r) => ({
      type: 'tutorial',
      ref: String(r.ref),
      title: String(r.title || ''),
    }));
  }
  return [];
}

module.exports = {
  legacyTimestampToDate,
  JOURNAL_ASSET_PREFIX,
  EMBED_TYPES,
  MODULE_STUB_REFS,
  MODULE_STUB_TITLES,
  IMPORT_TYPES,
  extractJournalEmbeds,
  countJournalChars,
  normalizeArticleTitle,
  userJournalUploadPrefix,
  journalAssetFileUrl,
  isAllowedJournalImageUrl,
  rewriteJournalImageUrls,
  stripDisallowedImageUrls,
  getUserJournalLimits,
  countArticleAssets,
  validateArticleBody,
  getArticleOwned,
  getArticleDto,
  getArticleAssets,
  getArticlesForUser,
  getUserJournalImports,
  getUserJournalImportRefs,
  setArticlePinned,
  setImportPinned,
  resolveJournalEmbedTitles,
  resolveJournalEmbedCards,
  searchJournalEmbeds,
  hasLearnedResource,
  resourceExists,
  resolveResourceTitle,
  migrateObservationLogsOnce,
};
