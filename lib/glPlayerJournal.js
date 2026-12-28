'use strict';

const { queryOne, queryAll, execute } = require('../database');
const { getGameplaySettings } = require('./glSettings');
const { resolveResourceTitle } = require('./glLearnableResources');
const { nomDuMonde } = require('./shared/glMondeCore');
const { SPELL_LISIBLE_SQL } = require('./glChapterSpells');
const { isRecitProfSeul } = require('./glChapterStoryAccess');
const { photoAAfficher } = require('./glSpeciesPhoto');
const { stripUploadSignaturesInText } = require('./uploadsSignedUrls');
const {
  truncatePlainText,
  pickImageUrl,
  makeEmbedCard,
  createJournalEmbedExtractor,
  countJournalChars,
  journalExcerpt,
  checkNewJournalEmbeds,
  normalizeArticleTitle,
} = require('./shared/journalCore');

const JOURNAL_ASSET_PREFIX = 'gl-player-journal';
/** Adresse d'une illustration : la route contrôle les droits, le fichier n'est jamais direct. */
const ASSET_FILE_URL_RE = /\/api\/gl\/player-journal\/assets\/(\d+)\/file/g;
const FEED_MAX_ARTICLES = 100;
const FEED_EXCERPT_CHARS = 400;
const EMBED_TYPES = new Set(['spell', 'species', 'glossary', 'chapter', 'module_stub']);
const MODULE_STUB_REFS = new Set(['narrative']);

const MODULE_STUB_TITLES = {
  narrative: 'Module narratif (à venir)',
};

const EMBED_LABELS = {
  spell: 'Sort',
  species: 'Espèce',
  glossary: 'Glossaire',
  chapter: 'Monde',
  module_stub: 'Module',
};

const MONDE_INCONNU = 'Ce monde n’est pas dans ton voyage : retire-le de ton article.';

const extractJournalEmbeds = createJournalEmbedExtractor({
  tagRe: /<aside\b[^>]*class="[^"]*gl-journal-embed[^"]*"[^>]*>/gi,
  typeAttrs: [/data-gl-embed-type=["']([^"']+)["']/i],
  refAttrs: [/data-gl-ref=["']([^"']+)["']/i],
});

function playerJournalUploadPrefix(playerId) {
  return `${JOURNAL_ASSET_PREFIX}/${Number(playerId)}`;
}

function isAllowedJournalImageUrl(url, playerId) {
  const s = String(url || '').trim();
  const prefix = `/uploads/${playerJournalUploadPrefix(playerId)}/`;
  return s.startsWith(prefix) && !s.includes('..');
}

function journalAssetFileUrl(assetId) {
  return `/api/gl/player-journal/assets/${Number(assetId)}/file`;
}

/**
 * Une illustration est écrite `/uploads/<asset_path>` en base (forme de tous les textes, anciens
 * compris) et `/api/gl/player-journal/assets/<id>/file` pour le client, où la route contrôle les
 * droits. `playerAssets` : les illustrations du joueur propriétaire. Une adresse qui n'en fait
 * pas partie n'est jamais traduite : citer l'image d'un autre joueur n'ouvre rien.
 */
function journalImageUrlsForClient(bodyMarkdown, playerAssets) {
  const idByPath = new Map(playerAssets.map((a) => [String(a.asset_path), Number(a.id)]));
  return stripUploadSignaturesInText(bodyMarkdown).replace(
    /\/uploads\/(gl-player-journal\/[A-Za-z0-9._~%/-]+)/g,
    (url, path) => (idByPath.has(path) ? journalAssetFileUrl(idByPath.get(path)) : url),
  );
}

/**
 * Texte reçu du client, prêt à enregistrer : adresses de route rendues à leur forme de base,
 * signatures retirées (anciennes adresses encore ouvertes dans un navigateur), et toute image qui
 * n'appartient pas au joueur supprimée.
 */
function stripDisallowedImageUrls(bodyMarkdown, playerId, playerAssets = []) {
  const pathById = new Map(playerAssets.map((a) => [Number(a.id), String(a.asset_path)]));
  const text = stripUploadSignaturesInText(String(bodyMarkdown || '')).replace(
    ASSET_FILE_URL_RE,
    (url, id) => (pathById.has(Number(id)) ? `/uploads/${pathById.get(Number(id))}` : url),
  );
  return text
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i);
      const src = srcMatch ? srcMatch[1] : '';
      if (isAllowedJournalImageUrl(src, playerId)) return tag;
      return '';
    })
    .replace(/!\[[^\]]*]\([^)]+\)/g, (mdImg) => {
      const urlMatch = mdImg.match(/\(([^)]+)\)/);
      const url = urlMatch ? urlMatch[1].trim() : '';
      if (isAllowedJournalImageUrl(url, playerId)) return mdImg;
      return '';
    });
}

async function getPlayerJournalLimits() {
  const settings = await getGameplaySettings();
  // 0 = illimité (aucun plafond explicite). Les plafonds éventuels s'appliquent
  // par article (nombre de caractères / d'illustrations d'un même article).
  const maxChars = Number(settings.playerJournalMaxChars);
  const maxAssets = Number(settings.playerJournalMaxAssets);
  return {
    maxChars: Number.isFinite(maxChars) && maxChars > 0 ? maxChars : 0,
    maxAssets: Number.isFinite(maxAssets) && maxAssets > 0 ? maxAssets : 0,
  };
}

async function countArticleAssets(articleId) {
  const row = await queryOne(
    'SELECT COUNT(*) AS n FROM gl_player_journal_article_assets WHERE article_id = ?',
    [Number(articleId)],
  );
  return Number(row?.n) || 0;
}

/**
 * Monde (alias `c` de `gl_chapters`) déjà atteint par un joueur : une de ses parties hors brouillon
 * s'y joue, ou se joue plus loin (même règle que `loadPlayerMaxPlateau`, `lib/gl/loreAudience.js`).
 * Un paramètre : l'identifiant du joueur.
 */
const MONDE_ATTEINT_SQL = `EXISTS (
  SELECT 1
    FROM gl_team_members m
    JOIN gl_games g ON g.id = m.game_id AND g.status <> 'draft'
    JOIN gl_chapters joue ON joue.id = g.chapter_id
   WHERE m.player_id = ? AND (joue.id = c.id OR joue.plateau_number >= c.plateau_number))`;

/** Le joueur a-t-il déjà atteint ce monde ? */
async function mondeAtteintParLeJoueur(playerId, chapterId) {
  const row = await queryOne(
    `SELECT c.id FROM gl_chapters c WHERE c.id = ? AND ${MONDE_ATTEINT_SQL} LIMIT 1`,
    [chapterId, Number(playerId)],
  );
  return !!row;
}

/** Borne des mondes pour ce lecteur : un joueur, les siens ; `null` (prof), tous. */
function mondesLisibles(playerId) {
  return playerId == null
    ? { sql: '1 = 1', params: [] }
    : { sql: MONDE_ATTEINT_SQL, params: [Number(playerId)] };
}

/**
 * Contrôle d'un encart ; `missing` : bien formé, mais élément supprimé. Un monde que le joueur n'a
 * pas atteint répond comme un monde inconnu.
 */
async function checkJournalEmbed(embed, playerId) {
  if (!EMBED_TYPES.has(embed.type)) {
    return { error: `Type d’encart inconnu : ${embed.type}` };
  }
  if (embed.type === 'module_stub') {
    if (!MODULE_STUB_REFS.has(embed.ref)) {
      return { error: `Référence module inconnue : ${embed.ref}` };
    }
    return { ok: true };
  }
  if (embed.type === 'spell') {
    const row = await queryOne('SELECT spell_code FROM gl_spells WHERE spell_code = ? LIMIT 1', [
      embed.ref,
    ]);
    if (!row) return { error: `Sort introuvable : ${embed.ref}`, missing: true };
    return { ok: true };
  }
  if (embed.type === 'species') {
    const row = await queryOne(
      'SELECT species_code FROM gl_species WHERE species_code = ? LIMIT 1',
      [embed.ref],
    );
    if (!row) return { error: `Espèce introuvable : ${embed.ref}`, missing: true };
    return { ok: true };
  }
  if (embed.type === 'glossary') {
    const row = await queryOne(
      'SELECT glossary_code FROM gl_glossary_terms WHERE glossary_code = ? LIMIT 1',
      [embed.ref],
    );
    if (!row) return { error: `Terme glossaire introuvable : ${embed.ref}`, missing: true };
    return { ok: true };
  }
  if (embed.type === 'chapter') {
    const chapterId = Number(embed.ref);
    if (!Number.isFinite(chapterId) || chapterId <= 0) {
      return { error: MONDE_INCONNU };
    }
    if (!(await mondeAtteintParLeJoueur(playerId, chapterId))) {
      return { error: MONDE_INCONNU, missing: true };
    }
  }
  return { ok: true };
}

/**
 * Résout titres + cartes enrichies pour les encarts `gl-journal-embed` (batch par type).
 * Clés `type|ref`. Refs introuvables omises (repli client), fiche archivée ou sort retiré compris :
 * l'article garde son encart et s'enregistre toujours (`checkNewJournalEmbeds`), sans le contenu.
 * @param {Array<{ type: string, ref: string }>} embeds
 * @param {number|null} [playerId] joueur qui lit : ses mondes atteints seulement ; `null` : le prof
 * @returns {{ titles: Record<string, string>, cards: Record<string, object> }}
 */
async function resolveJournalEmbedCards(embeds, playerId = null) {
  const cards = {};
  const wanted = { spell: new Set(), species: new Set(), glossary: new Set(), chapter: new Set() };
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

  const spellRefs = [...wanted.spell];
  if (spellRefs.length) {
    const placeholders = spellRefs.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT spell_code, nom, effet_court, effet_detaille
         FROM gl_spells s WHERE spell_code IN (${placeholders}) AND ${SPELL_LISIBLE_SQL}`,
      spellRefs,
    );
    for (const r of rows) {
      const card = makeEmbedCard({
        title: r.nom,
        label: EMBED_LABELS.spell,
        imageUrl: null,
        excerpt: truncatePlainText(r.effet_court) || truncatePlainText(r.effet_detaille),
      });
      if (card) cards[`spell|${r.spell_code}`] = card;
    }
  }

  const speciesRefs = [...wanted.species];
  if (speciesRefs.length) {
    const placeholders = speciesRefs.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT species_code, nom_commun, description_courte, photo_url, photo_locale
         FROM gl_species WHERE statut = 'actif' AND species_code IN (${placeholders})`,
      speciesRefs,
    );
    for (const r of rows) {
      const card = makeEmbedCard({
        title: r.nom_commun,
        label: EMBED_LABELS.species,
        imageUrl: pickImageUrl(photoAAfficher(r)),
        excerpt: truncatePlainText(r.description_courte),
      });
      if (card) cards[`species|${r.species_code}`] = card;
    }
  }

  const glossaryRefs = [...wanted.glossary];
  if (glossaryRefs.length) {
    const placeholders = glossaryRefs.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT glossary_code, terme, definition_courte, definition_complete
         FROM gl_glossary_terms WHERE statut = 'actif' AND glossary_code IN (${placeholders})`,
      glossaryRefs,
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

  const chapterRefs = [...wanted.chapter]
    .map((r) => Number(r))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (chapterRefs.length) {
    const mondes = mondesLisibles(playerId);
    const placeholders = chapterRefs.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT c.id, c.slug, c.title, c.plateau_number, c.map_image_url, c.story_markdown
         FROM gl_chapters c WHERE c.id IN (${placeholders}) AND ${mondes.sql}`,
      [...chapterRefs, ...mondes.params],
    );
    for (const r of rows) {
      const card = makeEmbedCard({
        title: nomDuMonde(r.title, r.plateau_number),
        label: EMBED_LABELS.chapter,
        imageUrl: pickImageUrl(r.map_image_url),
        // Épilogue réservé au prof : pas d'extrait du récit dans le journal d'un élève.
        excerpt: isRecitProfSeul(r.slug) ? '' : truncatePlainText(r.story_markdown),
      });
      if (card) cards[`chapter|${r.id}`] = card;
    }
  }

  const titles = {};
  for (const [key, card] of Object.entries(cards)) {
    titles[key] = card.title;
  }
  return { titles, cards };
}

// Résout le TITRE réel de chaque encart (dérivé des cartes). Map `type|ref` → titre.
async function resolveJournalEmbedTitles(embeds) {
  const { titles } = await resolveJournalEmbedCards(embeds);
  return titles;
}

// Valide le corps markdown d'un article (plafond de caractères éventuel, encarts,
// URLs d'images restreintes au préfixe du joueur). Le corps peut être vide
// (article « média seul »). `previousBody` : texte enregistré, dont les encarts ne sont
// pas recontrôlés. `tolerateMissingEmbeds` : brouillon écrit sans réseau, dont un élément cité
// a pu disparaître depuis (`checkNewJournalEmbeds`).
async function validateArticleBody(
  bodyMarkdown,
  playerId,
  { previousBody = null, tolerateMissingEmbeds = false } = {},
) {
  const limits = await getPlayerJournalLimits();
  const cleaned = stripDisallowedImageUrls(bodyMarkdown, playerId, await getPlayerAssets(playerId));
  const charCount = countJournalChars(cleaned);
  // maxChars = 0 → illimité : aucun plafond de caractères n'est appliqué.
  if (limits.maxChars > 0 && charCount > limits.maxChars) {
    return { error: `Texte trop long (${charCount} / ${limits.maxChars} caractères)` };
  }
  const embeds = extractJournalEmbeds(cleaned);
  const embedCheck = await checkNewJournalEmbeds(embeds, (e) => checkJournalEmbed(e, playerId), {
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

/**
 * DTO d'un article. `playerAssets` : toutes les illustrations du joueur, car un article peut citer
 * une image déposée dans un autre de ses articles.
 */
function serializeArticle(row, playerAssets) {
  const bodyMarkdown = row?.body_markdown != null ? String(row.body_markdown) : '';
  const assets = playerAssets.filter((a) => Number(a.article_id) === Number(row.id));
  return {
    id: Number(row.id),
    title: row?.title != null ? String(row.title) : '',
    bodyMarkdown: journalImageUrlsForClient(bodyMarkdown, playerAssets),
    pinned: !!row?.pinned,
    chapterId: row?.chapter_id != null ? Number(row.chapter_id) : null,
    chapterTitle: row?.chapter_title != null ? String(row.chapter_title) : null,
    chapterPlateau: row?.chapter_plateau != null ? Number(row.chapter_plateau) : null,
    createdAt: row?.created_at || null,
    updatedAt: row?.updated_at || null,
    usage: {
      charCount: countJournalChars(bodyMarkdown),
      assetCount: assets.length,
    },
    assets: assets.map(mapAsset),
  };
}

/** Colonnes et jointure d'un article avec son monde ; source unique des lectures du DTO. */
const ARTICLE_SELECT = `SELECT a.id, a.player_id, a.title, a.body_markdown, a.pinned, a.created_at,
            a.updated_at, a.chapter_id, c.title AS chapter_title, c.plateau_number AS chapter_plateau
       FROM gl_player_journal_articles a
       LEFT JOIN gl_chapters c ON c.id = a.chapter_id`;

/** Monde (chapitre) de la partie en cours la plus récente du joueur ; `null` hors partie. */
async function mondeCourantDuJoueur(playerId) {
  const row = await queryOne(
    `SELECT g.chapter_id
       FROM gl_team_members m
       JOIN gl_games g ON g.id = m.game_id
      WHERE m.player_id = ? AND g.status IN ('live', 'paused')
      ORDER BY g.id DESC
      LIMIT 1`,
    [Number(playerId)],
  );
  return row?.chapter_id != null ? Number(row.chapter_id) : null;
}

/**
 * Monde retenu par un nouvel article. Le serveur fait foi : le monde de la partie en cours. Un
 * brouillon écrit sans réseau porte le monde connu au moment de l'écriture (`null` : hors
 * partie) ; il n'est suivi que si le joueur a vraiment atteint ce monde.
 * @param {number} playerId
 * @param {unknown} [mondeDuBrouillon] `undefined` : article écrit avec le réseau, ou monde inconnu
 * @returns {Promise<number|null>}
 */
async function mondeDuNouvelArticle(playerId, mondeDuBrouillon) {
  if (mondeDuBrouillon === null) return null;
  const propose = Number(mondeDuBrouillon);
  if (Number.isInteger(propose) && propose > 0) {
    if (await mondeAtteintParLeJoueur(playerId, propose)) return propose;
  }
  return mondeCourantDuJoueur(playerId);
}

/** Illustrations d'un joueur, tous articles confondus. */
async function getPlayerAssets(playerId) {
  return queryAll(
    `SELECT id, article_id, asset_path, mime_type, byte_size, created_at
       FROM gl_player_journal_article_assets
      WHERE player_id = ?
      ORDER BY id ASC`,
    [Number(playerId)],
  );
}

// Article possédé par un joueur (contrôle d'appartenance), sans les médias.
async function getArticleOwned(articleId, playerId) {
  return queryOne(
    `SELECT id, player_id, title, body_markdown, pinned, created_at, updated_at
       FROM gl_player_journal_articles
      WHERE id = ? AND player_id = ? LIMIT 1`,
    [Number(articleId), Number(playerId)],
  );
}

// DTO complet d'un article (avec médias), sans contrôle d'appartenance.
async function getArticleDto(articleId) {
  const row = await queryOne(
    `${ARTICLE_SELECT}
      WHERE a.id = ? LIMIT 1`,
    [Number(articleId)],
  );
  if (!row) return null;
  return serializeArticle(row, await getPlayerAssets(row.player_id));
}

// Liste de tous les articles d'un joueur (du plus récent au plus ancien), médias inclus.
async function getArticlesForPlayer(playerId) {
  const pid = Number(playerId);
  const limits = await getPlayerJournalLimits();
  const rows = await queryAll(
    `${ARTICLE_SELECT}
      WHERE a.player_id = ?
      ORDER BY a.created_at DESC, a.id DESC`,
    [pid],
  );
  const playerAssets = rows.length ? await getPlayerAssets(pid) : [];
  return {
    playerId: pid,
    limits: { maxChars: limits.maxChars, maxAssets: limits.maxAssets },
    articles: rows.map((r) => serializeArticle(r, playerAssets)),
  };
}

/**
 * Derniers articles des classes lisibles par le prof (`where` : `journalClassWhere`), du plus
 * récent au plus ancien. Un article sans titre, sans texte et sans illustration n'y figure pas.
 * Le corps n'est pas envoyé : un extrait en texte suffit à la vue d'ensemble.
 */
async function getJournalFeed(where, classId = null) {
  const rows = await queryAll(
    `SELECT a.id, a.player_id, a.title, a.body_markdown, a.pinned, a.created_at, a.updated_at,
            p.pseudo, p.first_name, p.last_name, p.class_id, c.name AS class_name,
            (SELECT COUNT(*) FROM gl_player_journal_article_assets x
              WHERE x.article_id = a.id) AS asset_count
       FROM gl_player_journal_articles a
       INNER JOIN gl_players p ON p.id = a.player_id AND p.is_active = 1
       INNER JOIN gl_classes c ON c.id = p.class_id AND c.is_active = 1
      WHERE ${where.sql}
        ${classId == null ? '' : 'AND c.id = ?'}
        AND (a.title REGEXP '[^[:space:]]'
             OR a.body_markdown REGEXP '[^[:space:]]'
             OR EXISTS (SELECT 1 FROM gl_player_journal_article_assets y
                         WHERE y.article_id = a.id))
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ${FEED_MAX_ARTICLES}`,
    classId == null ? where.params : [...where.params, classId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    playerId: Number(r.player_id),
    pseudo: r.pseudo,
    firstName: r.first_name,
    lastName: r.last_name,
    classId: Number(r.class_id),
    className: r.class_name,
    title: r.title || '',
    excerpt: journalExcerpt(r.body_markdown, FEED_EXCERPT_CHARS),
    assetCount: Number(r.asset_count) || 0,
    pinned: !!r.pinned,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

// Éléments du site importés dans le carnet (ordre chronologique décroissant).
// A.4 — le titre est **résolu à l'affichage** (titre courant de la ressource) pour
// refléter un éventuel renommage de la source, avec **repli sur le titre figé** si la
// ressource est introuvable (supprimée) ou non résolvable. Résolutions en parallèle.
async function getPlayerJournalImports(playerId) {
  const rows = await queryAll(
    `SELECT id, resource_type, resource_ref, title, pinned, created_at
       FROM gl_player_journal_imports
      WHERE player_id = ?
      ORDER BY created_at DESC, id DESC`,
    [Number(playerId)],
  );
  const db = { queryOne };
  const fresh = await Promise.all(
    rows.map((r) => resolveResourceTitle(db, r.resource_type, r.resource_ref).catch(() => null)),
  );
  return rows.map((r, i) => {
    const current = fresh[i] != null ? String(fresh[i]).trim() : '';
    const stored = r.title != null ? String(r.title) : '';
    return {
      id: Number(r.id),
      resourceType: r.resource_type,
      resourceRef: r.resource_ref,
      title: current || stored,
      pinned: !!r.pinned,
      createdAt: r.created_at,
    };
  });
}

// Références légères des éléments déjà importés (type + ref uniquement), pour permettre
// à l'UI d'afficher « déjà dans mon journal » sans charger tout le carnet (articles, titres).
async function getPlayerJournalImportRefs(playerId) {
  const rows = await queryAll(
    `SELECT resource_type, resource_ref
       FROM gl_player_journal_imports
      WHERE player_id = ?`,
    [Number(playerId)],
  );
  return rows.map((r) => ({
    resourceType: r.resource_type,
    resourceRef: String(r.resource_ref),
  }));
}

// Épingle / désépingle un article du joueur. `player_id` dans le WHERE garantit
// l'appartenance ; renvoie le nombre de lignes affectées (0 → entrée introuvable
// pour ce joueur, à traduire en 404 côté route).
async function setArticlePinned(articleId, playerId, pinned) {
  const result = await execute(
    'UPDATE gl_player_journal_articles SET pinned = ? WHERE id = ? AND player_id = ?',
    [pinned ? 1 : 0, Number(articleId), Number(playerId)],
  );
  return Number(result?.affectedRows) || 0;
}

// Épingle / désépingle un import du joueur (même contrat d'ownership que ci-dessus).
async function setImportPinned(importId, playerId, pinned) {
  const result = await execute(
    'UPDATE gl_player_journal_imports SET pinned = ? WHERE id = ? AND player_id = ?',
    [pinned ? 1 : 0, Number(importId), Number(playerId)],
  );
  return Number(result?.affectedRows) || 0;
}

// Le joueur a-t-il marqué cette ressource comme « apprise / lue / découverte » ?
async function hasLearnedResource(playerId, resourceType, resourceRef) {
  const row = await queryOne(
    `SELECT 1 AS ok FROM gl_learning_acknowledgements
      WHERE reader_user_type = 'gl_player' AND reader_user_id = ?
        AND target_type = ? AND target_code = ? LIMIT 1`,
    [String(Number(playerId)), String(resourceType), String(resourceRef)],
  );
  return !!row;
}

/** Texte comparable d'une recherche : sans accents ni majuscules. */
const sansAccents = (texte) => String(texte).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Recherche d'encarts par nom. `playerId` : comme pour `resolveJournalEmbedCards`. */
async function searchJournalEmbeds(type, q, limit = 20, playerId = null) {
  const t = String(type || '')
    .trim()
    .toLowerCase();
  const query = String(q || '').trim();
  const lim = Math.min(Math.max(Number(limit) || 20, 1), 50);
  if (!EMBED_TYPES.has(t) || t === 'module_stub') return [];
  if (query.length < 1) return [];
  const like = '%' + query.replace(/[%_]/g, '') + '%';
  if (t === 'spell') {
    const rows = await queryAll(
      `SELECT s.spell_code AS ref, s.nom AS title FROM gl_spells s
        WHERE (s.nom LIKE ? OR s.spell_code LIKE ?) AND ${SPELL_LISIBLE_SQL}
        ORDER BY s.nom ASC LIMIT ${lim}`,
      [like, like],
    );
    return rows.map((r) => ({ type: 'spell', ref: String(r.ref), title: String(r.title || '') }));
  }
  if (t === 'species') {
    const rows = await queryAll(
      "SELECT species_code AS ref, nom_commun AS title FROM gl_species WHERE statut = 'actif' AND (nom_commun LIKE ? OR species_code LIKE ?) ORDER BY nom_commun ASC LIMIT " +
        lim,
      [like, like],
    );
    return rows.map((r) => ({ type: 'species', ref: String(r.ref), title: String(r.title || '') }));
  }
  if (t === 'glossary') {
    const rows = await queryAll(
      "SELECT glossary_code AS ref, terme AS title FROM gl_glossary_terms WHERE statut = 'actif' AND (terme LIKE ? OR glossary_code LIKE ?) ORDER BY terme ASC LIMIT " +
        lim,
      [like, like],
    );
    return rows.map((r) => ({
      type: 'glossary',
      ref: String(r.ref),
      title: String(r.title || ''),
    }));
  }
  if (t === 'chapter') {
    // Quelques mondes au plus : cherchés sur le nom affiché (« Deuxième monde · … »).
    const mondes = mondesLisibles(playerId);
    const rows = await queryAll(
      `SELECT c.id, c.title, c.plateau_number FROM gl_chapters c WHERE ${mondes.sql}
        ORDER BY c.plateau_number IS NULL, c.plateau_number ASC, c.id ASC`,
      mondes.params,
    );
    return rows
      .map((r) => ({
        type: 'chapter',
        ref: String(r.id),
        title: nomDuMonde(r.title, r.plateau_number),
      }))
      .filter((r) => sansAccents(r.title).includes(sansAccents(query)))
      .slice(0, lim);
  }
  return [];
}

module.exports = {
  JOURNAL_ASSET_PREFIX,
  EMBED_TYPES,
  extractJournalEmbeds,
  countJournalChars,
  normalizeArticleTitle,
  playerJournalUploadPrefix,
  isAllowedJournalImageUrl,
  stripDisallowedImageUrls,
  getPlayerJournalLimits,
  countArticleAssets,
  validateArticleBody,
  mondeDuNouvelArticle,
  getArticleOwned,
  getArticleDto,
  mapAsset,
  getArticlesForPlayer,
  getJournalFeed,
  getPlayerJournalImports,
  getPlayerJournalImportRefs,
  setArticlePinned,
  setImportPinned,
  resolveJournalEmbedTitles,
  resolveJournalEmbedCards,
  searchJournalEmbeds,
  hasLearnedResource,
};
