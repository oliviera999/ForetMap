'use strict';

/**
 * Chargeurs idempotents des fichiers de données « Tenir à deux » (`data/gl/tenir/*.json`,
 * README du dossier = contrat des clés). Une fonction `importXxx(db, json, options)` par
 * fichier, testable sans CLI (`scripts/gl-import-tenir.js`, `lib/glTenirSync.js`).
 *
 * Règles communes :
 * - upsert sur la clé du fichier (`INSERT … ON DUPLICATE KEY UPDATE`) ; les lignes absentes
 *   du fichier passent `actif = 0`, jamais supprimées ; aucune table `gl_game_*` touchée ;
 * - `dryRun` : tout est validé, rien n'est écrit ;
 * - **tolérant par défaut** (simulation du 7 novembre 2026) : une ligne invalide est écartée et
 *   rapportée (`errors[]`, compteur `ecartees`), les lignes valides sont écrites ; une ligne
 *   écartée n'est jamais désactivée en base (elle reste telle qu'elle était) ;
 * - `strict` : ancien comportement « tout ou rien » (`refuse = true`, rien d'écrit à la
 *   première erreur) — c'est le mode de la CI de contenu ;
 * - une erreur de structure (clé racine absente) refuse le fichier dans les deux modes ;
 * - chaînes interdites et termes du tiers `secret` dans un champ visible des élèves sont des
 *   erreurs de ligne (garde-fous § 1 de la spec).
 */

const { isPresentableQuestionRow } = require('./glQcmQuestionQuery');
const { loadRawCatalog } = require('./glFeuilletZonesCatalog');
const { sortMarkersByPath } = require('./shared/glBoardPathCore');
const { TENIR_SPELL_EFFECTS, validateSpellEffect } = require('./glSpellEffects');
const { isQuestionTaxonomie } = require('./glUsageTenir');
const { RECIT_MOMENTS, planchePorteUneChose } = require('./shared/glRecitCore');

/**
 * Chaînes jamais visibles d'un élève : la liste vit dans le noyau partagé
 * `src/shared/glGardeFousCore.js` (source unique, miroir `lib/shared/`).
 */
const {
  FORBIDDEN_WORDS_CI,
  FORBIDDEN_WORDS_CS,
  findForbiddenString,
} = require('./shared/glGardeFousCore');

/** Termes du glossaire lore de niveau `secret` (terme + variantes), minuscules. */
async function loadSecretTerms(db) {
  let rows = [];
  try {
    rows = await db.queryAll(
      "SELECT terme, variantes FROM gl_lore_glossary_terms WHERE niveau = 'secret' AND statut = 'actif'",
    );
  } catch (_) {
    rows = [];
  }
  const out = [];
  for (const row of rows) {
    const terms = [row.terme, ...String(row.variantes || '').split(/[;,|]/)];
    for (const t of terms) {
      const s = String(t || '')
        .trim()
        .toLowerCase();
      if (s.length >= 4) out.push(s);
    }
  }
  return [...new Set(out)];
}

/** Premier terme secret contenu dans `text`, ou `null`. */
function findSecretTerm(text, secretTerms) {
  const s = String(text ?? '').toLowerCase();
  if (!s) return null;
  for (const term of secretTerms || []) if (s.includes(term)) return term;
  return null;
}

/** Vérifie un champ visible : chaîne interdite et terme secret → erreur poussée dans `errors`. */
function checkVisible(errors, where, field, value, secretTerms) {
  const forbidden = findForbiddenString(value);
  if (forbidden) errors.push(`${where} : chaîne interdite « ${forbidden} » dans ${field}`);
  const secret = findSecretTerm(value, secretTerms);
  if (secret) errors.push(`${where} : terme secret « ${secret} » dans ${field}`);
}

const PLATEAU_BIOMES = Object.freeze({
  1: ['jungle_afc', 'savane'],
  2: ['sahara', 'foret_mediterraneenne'],
  3: ['foret_caducifoliee', 'landes'],
  4: ['taiga', 'toundra', 'desert_froid'],
});

const EXCLUDED_FEUILLETS = new Set([
  'ep-I-02',
  'ep-I-13',
  'ep-III-06',
  'ep-I-16',
  'ep-I-17',
  'ep-III-01',
  'ep-I-03',
  'ep-I-04',
]);

const CATEGORIES = new Set(['biome', 'ecosystemes', 'faune', 'flore', 'geologie', 'perturbations']);

const OLU_MOMENTS = new Set([
  'ouverture',
  'jet',
  'question',
  'fouille',
  'tenir',
  'voile',
  'sort',
  'seuil',
  'peripetie',
  'bestiaire',
  'oiseau',
  'erreur',
  // E5 : bourses pleines d'une équipe (une fois par séance, écran d'équipe seulement).
  'bourse_pleine',
  // Défi de case (lot 2) : reçu, relevé, pas encore.
  'defi_case_recu',
  'defi_case_releve',
  'defi_case_pas_encore',
  // Lot 3 : un défi de la Trame réussi.
  'defi_trame_reussi',
  // Ensemble unifié (M8) : dite une seule fois par partie, à la première occurrence de `cle`.
  'premiere_fois',
  // Le tour au tableau (lot L1) : la main passe, une question posée, l'arrivée sur une case
  // (`{case}`), la sonde (par verdict), l'arrivée au camp.
  'main',
  'question_posee',
  'arrivee',
  'sonde',
  'camp',
  // Chantier « recette » (DEC-133) : la veillée, après « Tour terminé » (écran `veillee-1`).
  'veillee',
]);
/** `quand` d'une ligne (lot L1) : conditions sur l'évènement, `src/shared/glOluQuandCore.js`. */
const { validerQuand } = require('./shared/glOluQuandCore');
/** Variables d'une ligne d'Olu (`{case}` : nom de la case d'arrivée, moment `arrivee`). */
const OLU_VARIABLES_RE = /\{(equipe|n|biome|case)\}/g;
/** Clés d'évènement des lignes `premiere_fois` (`lib/glTenirOlu.js › PREMIERE_FOIS_CLES`). */
const { PREMIERE_FOIS_CLES } = require('./glTenirOlu');
const OLU_ID_MAX = 48;
const OLU_EXPRESSIONS = new Set([
  'neutre',
  'joie',
  'curieux',
  'surpris',
  'agace',
  'pensif',
  'explique',
  'peur',
]);

const SPELL_VOCAB = Object.freeze({
  peuple: ['any', 'gnome', 'unicorn', 'pacte', 'classe'],
  // Ensemble unifié (M1) : une seule monnaie. `coeurs`, `peuple`, `choix` et `pacte` ont quitté
  // le vocabulaire ; `cartes` reste pour le sort de classe sorti du grimoire (pas une bourse).
  ressource: ['gemmes', 'cartes'],
  fenetre: [
    'avant_jet',
    'apres_jet',
    'jeu',
    'jeu_avant_fouille',
    'activite',
    'seuil',
    'seuil_veillee',
    'fin_seance',
    'trimestre_3',
  ],
  limitePar: ['tour', 'seance', 'chapitre', 'trimestre', 'annee'],
  limitePortee: ['equipe', 'partie', 'eleve'],
  execution: ['auto', 'prof'],
  famille: ['commun', 'licornes', 'gnomes', 'pacte', 'travail', 'seuil', 'classe'],
});

/** Nombre maximal d'espèces liées à une zone de chasse (pistes de veillée). */
const ZONE_ESPECES_MAX = 3;

// ---------------------------------------------------------------------
// Rapport, lignes et arrêt avant écriture
// ---------------------------------------------------------------------

function report(fichier, { strict = false, dryRun = false } = {}) {
  return {
    fichier,
    count: 0,
    upserted: 0,
    desactives: 0,
    ecartees: 0,
    errors: [],
    warnings: [],
    dryRun: !!dryRun,
    strict: !!strict,
    refuse: false,
  };
}

/**
 * Erreurs d'une ligne. `keep()` : vrai si la ligne est valide ; sinon ses erreurs sont
 * reportées dans le rapport et la ligne est comptée écartée (en mode strict, `stopBeforeWrite`
 * refusera ensuite le fichier entier).
 */
function ligne(out) {
  const errors = [];
  return {
    errors,
    keep() {
      if (!errors.length) return true;
      for (const e of errors) out.errors.push(e);
      out.ecartees += 1;
      return false;
    },
  };
}

/** Refus de structure : rien n'est écrit, dans les deux modes. */
function refuse(out, message) {
  out.errors.push(message);
  out.refuse = true;
  return out;
}

/** Vrai s'il faut s'arrêter avant d'écrire (refus strict, structure, dry-run). */
function stopBeforeWrite(out) {
  if (out.strict && out.errors.length) out.refuse = true;
  return out.refuse || out.dryRun;
}

/** Contrôle inter-lignes (ordre à trou…) : erreur en strict, avertissement en tolérant. */
function pushCrossRow(out, message) {
  if (out.strict) out.errors.push(message);
  else out.warnings.push(message);
}

function asArray(json, key) {
  const v = json?.[key];
  return Array.isArray(v) ? v : null;
}

// ---------------------------------------------------------------------
// Géométrie
// ---------------------------------------------------------------------

/** Polygone normalisé valide : ≥ 3 points `[x, y]` dans [0, 1]. */
function isValidPolygon(polygone) {
  if (!Array.isArray(polygone) || polygone.length < 3) return false;
  return polygone.every(
    (pt) =>
      Array.isArray(pt) &&
      pt.length === 2 &&
      pt.every((v) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1),
  );
}

/** Centroïde (moyenne des sommets) d'un polygone normalisé. */
function polygonCentroid(polygone) {
  const pts = polygone.map(([x, y]) => [Number(x), Number(y)]);
  const sx = pts.reduce((a, p) => a + p[0], 0);
  const sy = pts.reduce((a, p) => a + p[1], 0);
  return { x: sx / pts.length, y: sy / pts.length };
}

/**
 * Rang de la case du chemin la plus proche d'un point normalisé (0-1) : index dans
 * `sortMarkersByPath(markers)` (coordonnées `x_pct`/`y_pct` en %).
 */
function nearestMarkerRank(markers, centre) {
  const sorted = sortMarkersByPath(markers);
  if (!sorted.length || !centre) return null;
  let best = null;
  let bestD = Infinity;
  sorted.forEach((m, idx) => {
    const dx = Number(m.x_pct) / 100 - centre.x;
    const dy = Number(m.y_pct) / 100 - centre.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = idx;
    }
  });
  return best;
}

async function loadChapterByPlateau(db, plateau) {
  return db.queryOne(
    'SELECT id FROM gl_chapters WHERE plateau_number = ? ORDER BY id ASC LIMIT 1',
    [plateau],
  );
}

async function loadPathMarkers(db, chapterId) {
  if (!chapterId) return [];
  return db.queryAll(
    'SELECT id, x_pct, y_pct, order_index FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC',
    [chapterId],
  );
}

/** Résout polygone inline ou `polygone_ref` (zones_feuillets.json, même feuillet). */
function resolveZonePolygon(zone, catalogById, errors, where) {
  if (zone.polygone != null) {
    if (!isValidPolygon(zone.polygone)) {
      errors.push(`${where} : polygone invalide (≥ 3 points dans [0,1])`);
      return null;
    }
    return zone.polygone.map(([x, y]) => [Number(x), Number(y)]);
  }
  if (zone.polygone_ref) {
    const ref = catalogById.get(String(zone.polygone_ref));
    if (!ref) {
      errors.push(`${where} : polygone_ref ${zone.polygone_ref} inconnu de zones_feuillets.json`);
      return null;
    }
    if (String(ref.feuillet_code) !== String(zone.feuillet_code)) {
      errors.push(`${where} : polygone_ref ${zone.polygone_ref} porte un autre feuillet`);
      return null;
    }
    if (!isValidPolygon(ref.polygone)) {
      errors.push(`${where} : polygone_ref ${zone.polygone_ref} sans polygone valide`);
      return null;
    }
    return ref.polygone.map(([x, y]) => [Number(x), Number(y)]);
  }
  return null;
}

/**
 * Calcule centroïde, `rang_case` et `geometrie_prete` d'une zone (utilisé à l'import et par
 * l'éditeur de polygones). `markers` : repères du chapitre.
 */
function computeZoneGeometry(polygone, markers) {
  if (!isValidPolygon(polygone)) {
    return { polygone: null, centre: null, rangCase: null, geometriePrete: 0 };
  }
  const centre = polygonCentroid(polygone);
  return {
    polygone,
    centre,
    rangCase: nearestMarkerRank(markers, centre),
    geometriePrete: 1,
  };
}

/**
 * Codes d'espèces d'une zone (`especes`, 1 à 3 codes `gl_species`) : `null` si absent.
 * Valide la forme ; l'existence en base est vérifiée par l'appelant.
 */
function parseZoneEspeces(raw, errors, where) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) {
    errors.push(`${where} : especes doit être une liste de codes`);
    return null;
  }
  const codes = [
    ...new Set(
      raw
        .map((c) =>
          String(c || '')
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    ),
  ];
  if (!codes.length || codes.length > ZONE_ESPECES_MAX) {
    errors.push(`${where} : especes attend 1 à ${ZONE_ESPECES_MAX} codes`);
    return null;
  }
  return codes;
}

/** Termes de glossaire d'une zone au plus (comme les espèces). */
const ZONE_GLOSSAIRE_MAX = 3;

/**
 * Codes de termes de glossaire d'une zone (`glossaire`, facultatif — ensemble unifié, M22) :
 * `null` si absent. Valide la forme ; l'existence en base est signalée par l'appelant, sans
 * refuser la zone (le glossaire peut ne pas être chargé sur la base du banc).
 */
function parseZoneGlossaire(raw, errors, where) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) {
    errors.push(`${where} : glossaire doit être une liste de codes`);
    return null;
  }
  const codes = [
    ...new Set(
      raw
        .map((c) =>
          String(c || '')
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    ),
  ];
  if (!codes.length || codes.length > ZONE_GLOSSAIRE_MAX) {
    errors.push(`${where} : glossaire attend 1 à ${ZONE_GLOSSAIRE_MAX} codes`);
    return null;
  }
  const mauvais = codes.find((c) => !/^GL\d{4}$/.test(c));
  if (mauvais) {
    errors.push(`${where} : code de glossaire invalide (${mauvais})`);
    return null;
  }
  return codes;
}

// ---------------------------------------------------------------------
// chasse-zones.json
// ---------------------------------------------------------------------

/**
 * `seulement` (zone_key) : « Revenir au contour du fichier » (audit du 01/12/2026, C22 ; géométrie
 * seule depuis l'audit du 02/12/2026, C27). Reprend le seul contour de cette zone depuis le
 * fichier (polygone, centre, case la plus proche, `geometrie_prete`), même dessinée ou effacée à
 * l'écran, et lève la marque `polygone_modifie_at` : voir `reprendreContourZone`. L'indice, la
 * question, l'ordre, l'activation et `polygone_ref` ne bougent pas ; ni les autres zones, ni la
 * désactivation des absentes, ni le contrôle d'ordre ne sont touchés.
 */
async function importChasseZones(
  db,
  json,
  { dryRun = false, strict = false, catalog = null, seulement = null } = {},
) {
  const out = report('chasse-zones', { strict, dryRun });
  const toutesZones = asArray(json, 'zones');
  if (!toutesZones) return refuse(out, 'chasse-zones : clé `zones[]` absente');
  out.count = toutesZones.length;
  const seul = seulement ? String(seulement).trim() : null;
  const catalogById = new Map((catalog || safeLoadRawCatalog()).map((z) => [String(z.zone_id), z]));
  if (seul)
    return reprendreContourZone(db, out, { zones: toutesZones, zoneKey: seul, catalogById });
  const zones = toutesZones;
  const secretTerms = await loadSecretTerms(db);
  const seenKeys = new Set();
  const seenQuestions = new Set();
  const ordresByPlateau = new Map();
  const chaptersByPlateau = new Map();
  const markersByPlateau = new Map();
  const speciesCache = new Map();
  const glossaireCache = new Map();
  const rows = [];
  const keysInFile = [];
  // Zones dont le polygone a été dessiné ou effacé à l'écran : l'écran l'emporte sur le fichier.
  const dessinees = await loadZonesDessineesEcran(db);

  for (const zone of zones) {
    const where = `zone ${zone?.zone_key || '?'}`;
    const row = ligne(out);
    const key = String(zone?.zone_key || '').trim();
    if (!/^cz-p[1-4]-\d{2}$/.test(key)) row.errors.push(`${where} : zone_key invalide`);
    if (seenKeys.has(key)) row.errors.push(`${where} : zone_key en double`);
    seenKeys.add(key);
    if (key) keysInFile.push(key);
    const plateau = Number(zone?.plateau);
    if (![1, 2, 3, 4].includes(plateau)) {
      row.errors.push(`${where} : plateau hors 1-4`);
      row.keep();
      continue;
    }
    const inactive = zone?.actif === false;
    const indice = String(zone?.indice || '');
    if (!indice || indice.length > 120) row.errors.push(`${where} : indice vide ou > 120`);
    checkVisible(row.errors, where, 'indice', indice, secretTerms);
    if (!CATEGORIES.has(String(zone?.theme_secours))) {
      row.errors.push(`${where} : theme_secours inconnu`);
    }
    const ordre = Number(zone?.ordre);
    if (!Number.isInteger(ordre) || ordre < 1) row.errors.push(`${where} : ordre invalide`);
    if (!ordresByPlateau.has(plateau)) ordresByPlateau.set(plateau, []);
    ordresByPlateau.get(plateau).push(ordre);

    // Feuillet : actif, même plateau, type feuillet|scene, jamais offert, hors exclusions.
    const feuilletCode = String(zone?.feuillet_code || '').trim();
    const feuillet = feuilletCode
      ? await db.queryOne(
          `SELECT feuillet_code, type, plateau_number, statut, offert_ouverture, offert_cloture, mode_apparition
             FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1`,
          [feuilletCode],
        )
      : null;
    if (!feuillet) row.errors.push(`${where} : feuillet_code ${feuilletCode} introuvable`);
    else {
      if (String(feuillet.statut) !== 'actif') row.errors.push(`${where} : feuillet inactif`);
      if (Number(feuillet.plateau_number) !== plateau) {
        // Une zone désactivée (en attente d'un autre feuillet, choix C7) est tolérée : elle est
        // écrite `actif = 0` et signalée ; une zone active, non.
        if (inactive) {
          out.warnings.push(
            `${where} : feuillet d'un autre plateau (p${feuillet.plateau_number}) — zone inactive, à ré-affecter`,
          );
        } else row.errors.push(`${where} : feuillet d'un autre plateau`);
      }
      if (!['feuillet', 'scene'].includes(String(feuillet.type))) {
        row.errors.push(`${where} : type de feuillet non dessinable (${feuillet.type})`);
      }
      if (Number(feuillet.offert_ouverture) === 1 || Number(feuillet.offert_cloture) === 1) {
        row.errors.push(`${where} : feuillet offert (ouverture/clôture)`);
      }
      if (String(feuillet.mode_apparition) === 'biome' || feuilletCode.startsWith('page-')) {
        row.errors.push(`${where} : page biome interdite`);
      }
      if (EXCLUDED_FEUILLETS.has(feuilletCode)) row.errors.push(`${where} : feuillet exclu`);
    }

    // Question fixe : présentable, catégorie = thème de secours, unique sur le jeu.
    const questionCode = String(zone?.question_code || '')
      .trim()
      .toUpperCase();
    const question = questionCode
      ? await db.queryOne(
          `SELECT question_code, biome_slug, categorie_slug, niveau, statut, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte
             FROM gl_qcm_questions WHERE question_code = ? LIMIT 1`,
          [questionCode],
        )
      : null;
    if (!question) row.errors.push(`${where} : question_code ${questionCode} introuvable`);
    else {
      if (!isPresentableQuestionRow(question)) {
        row.errors.push(`${where} : question ${questionCode} non présentable`);
      }
      if (String(question.categorie_slug) !== String(zone?.theme_secours)) {
        row.errors.push(`${where} : theme_secours ≠ catégorie de ${questionCode}`);
      }
      if (seenQuestions.has(questionCode)) {
        row.errors.push(`${where} : question ${questionCode} déjà utilisée par une autre zone`);
      }
      seenQuestions.add(questionCode);
    }

    // Espèces liées (pistes de veillée) : codes `gl_species` existants.
    const especes = parseZoneEspeces(zone?.especes, row.errors, where);
    if (especes) {
      for (const code of especes) {
        if (!speciesCache.has(code)) {
          const sp = await db.queryOne(
            'SELECT species_code FROM gl_species WHERE species_code = ? LIMIT 1',
            [code],
          );
          speciesCache.set(code, !!sp);
        }
        if (!speciesCache.get(code)) row.errors.push(`${where} : espèce ${code} introuvable`);
      }
    }

    // Termes de glossaire qui donnent la réponse (M22) : un terme absent de la base est
    // signalé, jamais bloquant — le lien ne s'affiche simplement pas.
    const glossaire = parseZoneGlossaire(zone?.glossaire, row.errors, where);
    if (glossaire) {
      for (const code of glossaire) {
        if (!glossaireCache.has(code)) {
          const terme = await db.queryOne(
            'SELECT glossary_code FROM gl_glossary_terms WHERE glossary_code = ? LIMIT 1',
            [code],
          );
          glossaireCache.set(code, !!terme);
        }
        if (!glossaireCache.get(code)) {
          out.warnings.push(`${where} : terme de glossaire ${code} introuvable`);
        }
      }
    }

    // Géométrie.
    const polygone = resolveZonePolygon(zone || {}, catalogById, row.errors, where);
    if (!chaptersByPlateau.has(plateau)) {
      const chapter = await loadChapterByPlateau(db, plateau);
      chaptersByPlateau.set(plateau, chapter ? Number(chapter.id) : null);
      markersByPlateau.set(plateau, await loadPathMarkers(db, chapter?.id));
    }
    const geo = computeZoneGeometry(polygone, markersByPlateau.get(plateau));
    if (!row.keep()) continue;
    const dessinee = dessinees.has(key);
    if (dessinee) out.warnings.push(`${where} : polygone dessiné à l'écran conservé`);
    else if (!geo.geometriePrete) {
      out.warnings.push(
        `${where} : sans géométrie (non chassable tant que le polygone n'est pas dessiné)`,
      );
    }
    rows.push({
      dessinee,
      zone_key: key,
      chapter_id: chaptersByPlateau.get(plateau),
      plateau,
      feuillet_code: feuilletCode,
      titre_prive: String(zone?.titre_prive || '').slice(0, 255),
      indice,
      polygone_json: geo.polygone ? JSON.stringify(geo.polygone) : null,
      polygone_ref: zone?.polygone_ref ? String(zone.polygone_ref) : null,
      centre_x: geo.centre ? geo.centre.x : null,
      centre_y: geo.centre ? geo.centre.y : null,
      rang_case: geo.rangCase,
      geometrie_prete: geo.geometriePrete,
      question_code: questionCode,
      theme_secours: String(zone?.theme_secours || ''),
      especes_json: especes ? JSON.stringify(especes) : null,
      glossaire_json: glossaire ? JSON.stringify(glossaire) : null,
      ordre,
      actif: inactive ? 0 : 1,
    });
  }

  for (const [plateau, ordres] of ordresByPlateau) {
    const sorted = [...ordres].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i += 1) {
      if (sorted[i] !== i + 1) {
        pushCrossRow(out, `plateau ${plateau} : ordre avec trou ou doublon (${sorted.join(',')})`);
        break;
      }
    }
  }

  if (stopBeforeWrite(out)) return out;

  for (const r of rows) {
    // Géométrie du fichier, sauf pour une zone dessinée ou effacée à l'écran (audit du
    // 30/11/2026, C18) : polygone, centre, rang et `geometrie_prete` restent ceux de l'écran.
    const geometrie = r.dessinee
      ? ''
      : `polygone_json = COALESCE(VALUES(polygone_json), polygone_json),
         centre_x = COALESCE(VALUES(centre_x), centre_x), centre_y = COALESCE(VALUES(centre_y), centre_y),
         rang_case = COALESCE(VALUES(rang_case), rang_case),
         geometrie_prete = GREATEST(VALUES(geometrie_prete), geometrie_prete),`;
    await db.execute(
      `INSERT INTO gl_chasse_zones
         (chapter_id, zone_key, plateau, feuillet_code, titre_prive, indice, polygone_json, polygone_ref,
          centre_x, centre_y, rang_case, geometrie_prete, question_code, theme_secours, especes_json,
          glossaire_json, ordre, actif, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         chapter_id = VALUES(chapter_id), plateau = VALUES(plateau), feuillet_code = VALUES(feuillet_code),
         titre_prive = VALUES(titre_prive), indice = VALUES(indice),
         polygone_ref = VALUES(polygone_ref),
         ${geometrie}
         question_code = VALUES(question_code), theme_secours = VALUES(theme_secours),
         especes_json = VALUES(especes_json), glossaire_json = VALUES(glossaire_json),
         ordre = VALUES(ordre), actif = VALUES(actif), updated_at = NOW()`,
      [
        r.chapter_id,
        r.zone_key,
        r.plateau,
        r.feuillet_code,
        r.titre_prive,
        r.indice,
        r.polygone_json,
        r.polygone_ref,
        r.centre_x,
        r.centre_y,
        r.rang_case,
        r.geometrie_prete,
        r.question_code,
        r.theme_secours,
        r.especes_json,
        r.glossaire_json,
        r.ordre,
        r.actif,
      ],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_chasse_zones', 'zone_key', keysInFile);
  return out;
}

/**
 * Codes de refus de « Revenir au contour du fichier » (audit du 02/12/2026, C27), posés sur
 * `out.code`. Le premier message d'erreur de chaque refus commence par un texte fixe :
 * `codeRepriseContour` retrouve le code depuis un rapport compacté (qui ne garde que les messages).
 */
const REPRISE_CONTOUR_MOTIFS = [
  ['ZONE_ABSENTE_FICHIER', / absente du fichier$/],
  ['ZONE_ABSENTE_BASE', / absente de la base$/],
  ['PLATEAU_DIFFERENT', / : plateau du fichier \(/],
  ['SANS_CONTOUR', / : aucun contour dans le fichier$/],
  ['CONTOUR_INVALIDE', / : (polygone|polygone_ref|zone_key) /],
];

/** Code de refus d'une reprise de contour (`out.code`, sinon déduit du premier message). */
function codeRepriseContour(rep) {
  if (rep?.code) return String(rep.code);
  const premier = String((rep?.errors || [])[0] || '');
  if (!premier) return null;
  const trouve = REPRISE_CONTOUR_MOTIFS.find(([, motif]) => motif.test(premier));
  return trouve ? trouve[0] : null;
}

/**
 * « Revenir au contour du fichier » pour une seule zone (audit du 02/12/2026, C27 : géométrie
 * seule). Valide uniquement ce qui sert au contour : zone présente dans le fichier, contour
 * présent et valide (`polygone` ou `polygone_ref` cohérent avec le feuillet **du fichier**), zone
 * présente en base, même plateau dans le fichier et en base. Écrit polygone, centre, case la plus
 * proche (repères du chapitre **en base**, comme `PUT …/polygone`) et `geometrie_prete`, et lève
 * `polygone_modifie_at`. L'indice, la question, l'ordre, `actif` et `polygone_ref` (§ 13.4,
 * point 7) ne sont ni validés ni écrits : un feuillet ou une question passés inactifs en prod ne
 * bloquent plus, et un indice corrigé en prod n'est plus écrasé. `dryRun` : rien n'est écrit.
 */
async function reprendreContourZone(db, out, { zones, zoneKey, catalogById }) {
  const echec = (code, message) => {
    out.code = code;
    out.ecartees += 1;
    return refuse(out, message);
  };
  const zone = zones.find((z) => String(z?.zone_key || '').trim() === zoneKey);
  if (!zone) return echec('ZONE_ABSENTE_FICHIER', `zone ${zoneKey} absente du fichier`);
  const where = `zone ${zoneKey}`;
  const enBase = await db.queryOne(
    'SELECT zone_key, chapter_id, plateau FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1',
    [zoneKey],
  );
  if (!enBase) return echec('ZONE_ABSENTE_BASE', `zone ${zoneKey} absente de la base`);
  const plateauFichier = Number(zone.plateau);
  if (plateauFichier !== Number(enBase.plateau)) {
    return echec(
      'PLATEAU_DIFFERENT',
      `${where} : plateau du fichier (p${zone.plateau}) différent du plateau en base (p${enBase.plateau})`,
    );
  }
  const errors = [];
  const polygone = resolveZonePolygon(zone, catalogById, errors, where);
  if (errors.length) {
    out.code = 'CONTOUR_INVALIDE';
    out.ecartees += 1;
    out.errors.push(...errors);
    out.refuse = true;
    return out;
  }
  if (!polygone) return echec('SANS_CONTOUR', `${where} : aucun contour dans le fichier`);
  const markers = await loadPathMarkers(db, enBase.chapter_id);
  const geo = computeZoneGeometry(polygone, markers);
  if (geo.rangCase == null) {
    out.warnings.push(`${where} : aucune case du chemin pour situer la zone (rang inconnu)`);
  }
  if (out.dryRun) return out;
  await db.execute(
    `UPDATE gl_chasse_zones SET polygone_json = ?, centre_x = ?, centre_y = ?, rang_case = ?,
            geometrie_prete = 1, polygone_modifie_at = NULL, updated_at = NOW()
      WHERE zone_key = ?`,
    [JSON.stringify(geo.polygone), geo.centre.x, geo.centre.y, geo.rangCase, zoneKey],
  );
  out.upserted = 1;
  return out;
}

/**
 * Vrai pour une colonne inconnue (`ER_BAD_FIELD_ERROR`, 1054) : base antérieure à la migration
 * qui l'ajoute. Les lectures de marques « modifié à l'écran » ne tolèrent que ce cas (audit du
 * 02/12/2026, C24).
 */
function isColonneAbsente(err) {
  return Boolean(err) && (err.code === 'ER_BAD_FIELD_ERROR' || Number(err.errno) === 1054);
}

/**
 * Zones dont le polygone a été dessiné ou effacé depuis l'écran (`polygone_modifie_at` posé,
 * migration 400) : la synchronisation ne réécrit pas leur géométrie. Colonne absente (base
 * antérieure à la migration 400) : aucune.
 */
async function loadZonesDessineesEcran(db) {
  try {
    const rows = await db.queryAll(
      'SELECT zone_key FROM gl_chasse_zones WHERE polygone_modifie_at IS NOT NULL',
    );
    return new Set(rows.map((r) => String(r.zone_key)));
  } catch (err) {
    // Seule la colonne absente rend un ensemble vide ; toute autre erreur remonte (C24).
    if (isColonneAbsente(err)) return new Set();
    throw err;
  }
}

function safeLoadRawCatalog() {
  try {
    const raw = loadRawCatalog();
    return Array.isArray(raw?.zones) ? raw.zones : [];
  } catch (_) {
    return [];
  }
}

/**
 * Passe `actif = 0` aux lignes absentes de `keys` (jamais de DELETE). `keys` porte toutes les
 * clés présentes dans le fichier, lignes écartées comprises : une ligne fautive n'est pas
 * désactivée pour autant.
 */
async function deactivateMissing(db, table, keyColumn, keys) {
  if (!keys.length) return 0;
  const marks = keys.map(() => '?').join(', ');
  const result = await db.execute(
    `UPDATE ${table} SET actif = 0 WHERE actif = 1 AND ${keyColumn} NOT IN (${marks})`,
    keys,
  );
  return Number(result?.affectedRows || 0);
}

/**
 * Écritures d'un fichier dans **une seule transaction** (audit du 19/11/2026, C12 ; mis en
 * commun pour les sorts et la Trame par l'audit du 30/11/2026, C14). Les contenus remplacés en
 * bloc (`DELETE` puis `INSERT`) ne s'affichent jamais à moitié : les lecteurs voient l'ancien
 * contenu jusqu'au commit, et un échec annule tout le fichier. Une base sans `withTransaction`
 * (transaction déjà ouverte par l'appelant, base factice d'un test) écrit directement.
 */
async function enTransaction(db, out, ecrire) {
  if (typeof db?.withTransaction !== 'function') return ecrire(db);
  const depart = {
    upserted: out.upserted,
    desactives: out.desactives,
    warnings: out.warnings.length,
  };
  return db.withTransaction((tx) => {
    // Rejouée après un interblocage : le rapport repart de son état initial.
    out.upserted = depart.upserted;
    out.desactives = depart.desactives;
    out.warnings.length = depart.warnings;
    return ecrire(tx);
  });
}

// ---------------------------------------------------------------------
// questions-lecture.json
// ---------------------------------------------------------------------

async function importQuestionsLecture(
  db,
  json,
  { dryRun = false, strict = false, zones = null } = {},
) {
  const out = report('questions-lecture', { strict, dryRun });
  const questions = asArray(json, 'questions');
  if (!questions) return refuse(out, 'questions-lecture : clé `questions[]` absente');
  out.count = questions.length;
  const secretTerms = await loadSecretTerms(db);
  const seen = new Set();
  const rows = [];
  const keysToKeep = [];
  for (const q of questions) {
    const key = String(q?.zone_key || '').trim();
    const where = `question de lecture ${key || '?'}`;
    const row = ligne(out);
    if (!key) row.errors.push(`${where} : zone_key manquante`);
    if (seen.has(key)) row.errors.push(`${where} : zone_key en double`);
    seen.add(key);
    // En `--dry-run` enchaîné, les zones ne sont pas encore en base : le fichier
    // `chasse-zones.json` passé en option fait foi.
    const zoneFromFile = Array.isArray(zones?.zones)
      ? zones.zones.find((z) => String(z?.zone_key) === key) || null
      : null;
    let zone =
      zoneFromFile ||
      (key
        ? await db.queryOne(
            'SELECT zone_key, feuillet_code, actif FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1',
            [key],
          )
        : null);
    // Hors `--dry-run`, le fichier ne suffit pas : une zone écartée par l'import de
    // `chasse-zones` (ligne invalide) n'existe pas en base et sa question casserait la clé
    // étrangère — on l'écarte avec le même avertissement (simulation du 8 novembre 2026).
    if (zone && zoneFromFile && !dryRun && key) {
      const enBase = await db.queryOne(
        'SELECT zone_key FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1',
        [key],
      );
      if (!enBase) zone = null;
    }
    if (!zone) {
      if (strict) row.errors.push(`${where} : zone inconnue (charger chasse-zones d'abord)`);
      else {
        out.warnings.push(`${where} : zone inconnue — question écartée`);
        out.ecartees += 1;
        if (key) keysToKeep.push(key);
        continue;
      }
    } else if (zone.actif === false || Number(zone.actif) === 0) {
      // Zone désactivée (C7) : sa question reste dans le fichier, mais ne se joue pas.
      out.warnings.push(`${where} : zone inactive — question désactivée`);
      out.ecartees += 1;
      continue;
    } else if (String(zone.feuillet_code) !== String(q?.feuillet_code)) {
      row.errors.push(`${where} : feuillet_code ≠ celui de la zone`);
    }
    const choix = q?.choix && typeof q.choix === 'object' ? q.choix : null;
    const letters = ['A', 'B', 'C', 'D'];
    if (!choix || !letters.every((l) => String(choix[l] || '').trim())) {
      row.errors.push(`${where} : 4 choix A-D non vides attendus`);
    } else {
      const values = letters.map((l) => String(choix[l]).trim().toLowerCase());
      if (new Set(values).size !== 4) row.errors.push(`${where} : choix en double`);
      for (const l of letters) checkVisible(row.errors, where, `choix ${l}`, choix[l], secretTerms);
    }
    const reponse = String(q?.reponse || '').toUpperCase();
    if (!letters.includes(reponse)) row.errors.push(`${where} : reponse hors A-D`);
    if (!String(q?.question || '').trim()) row.errors.push(`${where} : question vide`);
    checkVisible(row.errors, where, 'question', q?.question, secretTerms);
    checkVisible(row.errors, where, 'feedback_correct', q?.feedback_correct, secretTerms);
    checkVisible(row.errors, where, 'feedback_incorrect', q?.feedback_incorrect, secretTerms);
    // Retour propre à un mauvais choix (facultatif) : il prime sur le retour commun. Quand les
    // trois mauvais choix ont le leur, `feedback_incorrect` n'est plus exigé.
    const retours = {};
    if (q?.retours != null) {
      if (!q.retours || typeof q.retours !== 'object' || Array.isArray(q.retours)) {
        row.errors.push(`${where} : retours doit être un objet { lettre: texte }`);
      } else {
        for (const [rawLetter, rawText] of Object.entries(q.retours)) {
          const letter = String(rawLetter).toUpperCase();
          const text = String(rawText || '').trim();
          if (!letters.includes(letter)) row.errors.push(`${where} : retour hors A-D (${letter})`);
          else if (letter === reponse) {
            row.errors.push(`${where} : pas de retour pour la bonne lettre (feedback_correct)`);
          } else if (!text) row.errors.push(`${where} : retour ${letter} vide`);
          else if (!/^Pas encore/.test(text)) {
            row.errors.push(`${where} : le retour ${letter} doit commencer par « Pas encore »`);
          } else retours[letter] = text;
          checkVisible(row.errors, where, `retour ${letter}`, text, secretTerms);
        }
      }
    }
    const tousLesRetours = letters.filter((l) => l !== reponse).every((l) => retours[l]);
    const commun = String(q?.feedback_incorrect || '');
    if (commun ? !/^Pas encore/.test(commun) : !tousLesRetours) {
      row.errors.push(`${where} : feedback_incorrect doit commencer par « Pas encore »`);
    }
    if (key) keysToKeep.push(key);
    if (!row.keep()) continue;
    rows.push({
      zone_key: key,
      feuillet_code: String(q?.feuillet_code || ''),
      question: String(q?.question || ''),
      choix_json: JSON.stringify(choix || {}),
      reponse,
      feedback_correct: q?.feedback_correct || null,
      feedback_incorrect: q?.feedback_incorrect || null,
      retours_json: Object.keys(retours).length ? JSON.stringify(retours) : null,
    });
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_questions_lecture
         (zone_key, feuillet_code, question, choix_json, reponse, feedback_correct, feedback_incorrect,
          retours_json, actif, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())
       ON DUPLICATE KEY UPDATE feuillet_code = VALUES(feuillet_code), question = VALUES(question),
         choix_json = VALUES(choix_json), reponse = VALUES(reponse), feedback_correct = VALUES(feedback_correct),
         feedback_incorrect = VALUES(feedback_incorrect), retours_json = VALUES(retours_json),
         actif = 1, updated_at = NOW()`,
      [
        r.zone_key,
        r.feuillet_code,
        r.question,
        r.choix_json,
        r.reponse,
        r.feedback_correct,
        r.feedback_incorrect,
        r.retours_json,
      ],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(
    db,
    'gl_tenir_questions_lecture',
    'zone_key',
    keysToKeep,
  );
  return out;
}

// ---------------------------------------------------------------------
// qcm-feedbacks-zones.json
// ---------------------------------------------------------------------

const FEEDBACK_LETTERS = Object.freeze(['a', 'b', 'c', 'd', 'e']);

/**
 * Colonne de retour encore « d'origine » : vide, ou commençant par l'amorce « Non » des retours
 * générés. Une retouche d'auteur (tout autre texte) n'est jamais écrasée.
 */
const FEEDBACK_ORIGINE_SQL = (col) =>
  `(${col} IS NULL OR TRIM(${col}) = '' OR ${col} REGEXP '^[[:space:]]*Non([[:space:],.:!;]|$)')`;

/** Même règle que `FEEDBACK_ORIGINE_SQL`, côté JS (REGEXP MySQL insensible à la casse ici). */
function retourDOrigine(valeur) {
  const texte = String(valeur ?? '');
  return !texte.trim() || /^\s*Non([\s,.:!;]|$)/i.test(texte);
}

/**
 * Retours de mauvais choix des questions de zone (`feedbacks.<question_code>.<lettre>`).
 * Écriture **gardée** : une colonne n'est écrite que si elle est vide ou d'origine (amorce
 * « Non ») ; un retour du fichier non écrit parce que la colonne porte déjà un autre texte est
 * signalé par un avertissement. Le retour de la bonne lettre reste `NULL` (c'est
 * `feedback_correct` qui sert).
 * Le bloc `remplacement` (question du suricate) est la rédaction en prod depuis le 23/11/2026
 * (réécrite par le connecteur) ; la migration 344, gardée par l'ancien énoncé exact, posait la
 * précédente. Ici il est seulement relu (chaînes interdites, termes secrets).
 */
async function importQcmFeedbacksZones(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('qcm-feedbacks-zones', { strict, dryRun });
  const feedbacks =
    json?.feedbacks && typeof json.feedbacks === 'object' && !Array.isArray(json.feedbacks)
      ? json.feedbacks
      : null;
  if (!feedbacks) return refuse(out, 'qcm-feedbacks-zones : clé `feedbacks{}` absente');
  const codes = Object.keys(feedbacks);
  out.count = codes.length;
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  for (const code of codes) {
    const where = `retours de ${code}`;
    const row = ligne(out);
    const parLettre = feedbacks[code];
    if (!parLettre || typeof parLettre !== 'object' || Array.isArray(parLettre)) {
      row.errors.push(`${where} : objet { lettre: texte } attendu`);
      row.keep();
      continue;
    }
    const question = await db.queryOne(
      `SELECT question_code, reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e,
              feedback_a, feedback_b, feedback_c, feedback_d, feedback_e
         FROM gl_qcm_questions WHERE question_code = ? LIMIT 1`,
      [code],
    );
    if (!question) {
      // Corpus absent (base neuve, jeu d'exemple) : rien à écrire, ce n'est pas une erreur du
      // fichier. En strict, la CI de contenu tourne sur le corpus réel et le signale.
      if (strict) row.errors.push(`${where} : question inconnue`);
      else {
        out.warnings.push(`${where} : question inconnue — retours écartés`);
        out.ecartees += 1;
        continue;
      }
    }
    const bonne = String(question?.reponse_correcte || '').toLowerCase();
    const writes = [];
    for (const [rawLetter, rawText] of Object.entries(parLettre)) {
      const letter = String(rawLetter).toLowerCase();
      const text = String(rawText ?? '').trim();
      if (!FEEDBACK_LETTERS.includes(letter)) {
        row.errors.push(`${where} : lettre « ${rawLetter} » hors a-e`);
        continue;
      }
      if (!text) row.errors.push(`${where} : retour ${letter} vide`);
      if (/^non([\s,.:!;]|$)/i.test(text)) {
        row.errors.push(`${where} : le retour ${letter} commence par « Non »`);
      }
      if (question && letter === bonne) {
        row.errors.push(`${where} : ${letter} est la bonne réponse (son retour reste vide)`);
      }
      if (question && !String(question[`choix_${letter}`] || '').trim()) {
        row.errors.push(`${where} : la question n'a pas de choix ${letter}`);
      }
      checkVisible(row.errors, where, `retour ${letter}`, text, secretTerms);
      writes.push({ letter, text });
    }
    if (!row.keep()) continue;
    // Retour du fichier qui ne sera pas écrit : la colonne porte déjà un autre texte rédigé
    // (audit du 01/12/2026, C21). Signalé aussi à blanc et en strict, sans erreur.
    for (const w of writes) {
      const actuel = question?.[`feedback_${w.letter}`];
      if (question && !retourDOrigine(actuel) && String(actuel).trim() !== w.text) {
        out.warnings.push(`${where} : retour ${w.letter} non écrit, la colonne est déjà rédigée`);
      }
    }
    rows.push({ code, writes });
  }
  const remplacement = json?.remplacement;
  if (remplacement && typeof remplacement === 'object') {
    const where = `remplacement ${remplacement.question_code || '?'}`;
    const row = ligne(out);
    for (const [field, value] of Object.entries(remplacement)) {
      if (typeof value === 'string') checkVisible(row.errors, where, field, value, secretTerms);
    }
    row.keep();
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    let ecrits = 0;
    for (const w of r.writes) {
      const col = `feedback_${w.letter}`;
      const result = await db.execute(
        `UPDATE gl_qcm_questions SET ${col} = ?, updated_at = NOW()
          WHERE question_code = ? AND ${FEEDBACK_ORIGINE_SQL(col)}`,
        [w.text, r.code],
      );
      ecrits += Number(result?.affectedRows || 0);
    }
    if (ecrits > 0) out.upserted += 1;
  }
  return out;
}

// ---------------------------------------------------------------------
// questions-vives.json
// ---------------------------------------------------------------------

/**
 * Biomes joués sur les plateaux 1 à 4. Questions vives attendues par biome (ensemble unifié,
 * M9) : 15 pour les biomes des plateaux 1 et 2 (lot 2), 5 pour les autres.
 */
const BIOMES_JOUES = Object.freeze([
  'jungle_afc',
  'savane',
  'sahara',
  'foret_mediterraneenne',
  'foret_caducifoliee',
  'landes',
  'taiga',
  'toundra',
]);
const QUESTION_VIVE_CODE_RE = /^VQCM\d{4}$/;
const QUESTIONS_VIVES_PAR_BIOME = Object.freeze({
  jungle_afc: 15,
  savane: 15,
  sahara: 15,
  foret_mediterraneenne: 15,
  foret_caducifoliee: 5,
  landes: 5,
  taiga: 5,
  toundra: 5,
});

/** Premier numéro (dans une catégorie) réservé aux questions vives. */
const QUESTIONS_VIVES_NUMERO_MIN = 100001;

/**
 * Questions de case « vives » (`gl_qcm_questions`, codes `VQCM0001…`) : elles partent d'une
 * curiosité, jamais d'un nom à réciter. Dans le fichier, le premier choix est le bon et une
 * seule explication sert de retour (juste ou non) ; la présentation mélange les choix
 * (`lib/qcmChoices.js › presentQuestion`) et l'affichage écrit « Pas encore. » devant
 * l'explication sur une erreur.
 *
 * Idempotent sur `question_code`. À la création : `niveau = '6ème'`, `statut = 'actif'`,
 * `usage_tenir = 1`. À la mise à jour, `statut` et `usage_tenir` sont **gardés** (le prof peut
 * retirer une question du tirage sans que le prochain import la remette). Une question `VQCM`
 * absente du fichier passe `inactif`, jamais supprimée.
 */
async function importQuestionsVives(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('questions-vives', { strict, dryRun });
  const questions = asArray(json, 'questions');
  if (!questions) return refuse(out, 'questions-vives : clé `questions[]` absente');
  out.count = questions.length;
  const niveau = String(json?.niveau || '6ème').trim() || '6ème';
  const secretTerms = await loadSecretTerms(db);
  const categories = new Set(
    (await db.queryAll('SELECT slug FROM gl_qcm_categories')).map((r) => String(r.slug)),
  );
  const seen = new Set();
  const parBiome = new Map();
  const rows = [];
  const codesInFile = [];
  for (const q of questions) {
    const code = String(q?.question_code || '')
      .trim()
      .toUpperCase();
    const where = `question vive ${code || '?'}`;
    const row = ligne(out);
    if (!QUESTION_VIVE_CODE_RE.test(code)) row.errors.push(`${where} : code VQCM0001… attendu`);
    if (seen.has(code)) row.errors.push(`${where} : code en double`);
    seen.add(code);
    if (QUESTION_VIVE_CODE_RE.test(code)) codesInFile.push(code);
    const biome = String(q?.biome_slug || '').trim();
    if (!BIOMES_JOUES.includes(biome)) row.errors.push(`${where} : biome ${biome || '?'} non joué`);
    const categorie = String(q?.categorie_slug || '').trim();
    if (!categories.has(categorie)) {
      row.errors.push(`${where} : catégorie ${categorie || '?'} inconnue`);
    }
    const question = String(q?.question || '').trim();
    if (!question) row.errors.push(`${where} : question vide`);
    if (isQuestionTaxonomie(question)) {
      row.errors.push(`${where} : question de taxonomie (un nom à réciter)`);
    }
    const choix = Array.isArray(q?.choix) ? q.choix.map((c) => String(c ?? '').trim()) : [];
    if (choix.length < 4 || choix.length > 5 || choix.some((c) => !c)) {
      row.errors.push(`${where} : 4 ou 5 choix non vides attendus`);
    } else if (new Set(choix.map((c) => c.toLowerCase())).size !== choix.length) {
      row.errors.push(`${where} : choix en double`);
    }
    if (String(q?.reponse || '').toUpperCase() !== 'A') {
      row.errors.push(`${where} : le premier choix est le bon (reponse = "A")`);
    }
    const explication = String(q?.explication || '').trim();
    if (!explication) row.errors.push(`${where} : explication vide`);
    if (/^non([\s,.:!;]|$)/i.test(explication)) {
      row.errors.push(`${where} : l'explication commence par « Non »`);
    }
    checkVisible(row.errors, where, 'question', question, secretTerms);
    choix.forEach((c, i) => checkVisible(row.errors, where, `choix ${i + 1}`, c, secretTerms));
    checkVisible(row.errors, where, 'explication', explication, secretTerms);
    if (!row.keep()) continue;
    parBiome.set(biome, (parBiome.get(biome) || 0) + 1);
    rows.push({ code, biome, categorie, question, choix, explication });
  }
  for (const biome of BIOMES_JOUES) {
    const n = parBiome.get(biome) || 0;
    const attendu = QUESTIONS_VIVES_PAR_BIOME[biome];
    if (n !== attendu) {
      pushCrossRow(out, `questions-vives : ${n} question(s) pour ${biome} (${attendu} attendues)`);
    }
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    const existing = await db.queryOne(
      'SELECT question_code FROM gl_qcm_questions WHERE question_code = ? LIMIT 1',
      [r.code],
    );
    const choixCols = [0, 1, 2, 3, 4].map((i) => r.choix[i] || '');
    // Un retour par mauvais choix présent ; celui de la bonne lettre (A) reste vide.
    const feedbacks = [1, 2, 3, 4].map((i) => (r.choix[i] ? r.explication : null));
    if (existing) {
      await db.execute(
        `UPDATE gl_qcm_questions
            SET biome_slug = ?, categorie_slug = ?, question = ?,
                choix_a = ?, choix_b = ?, choix_c = ?, choix_d = ?, choix_e = ?,
                reponse_correcte = 'A', reponse_texte = ?, niveau = ?,
                feedback_correct = ?, feedback_a = NULL,
                feedback_b = ?, feedback_c = ?, feedback_d = ?, feedback_e = ?,
                updated_at = NOW()
          WHERE question_code = ?`,
        [
          r.biome,
          r.categorie,
          r.question,
          ...choixCols,
          r.choix[0],
          niveau,
          r.explication,
          ...feedbacks,
          r.code,
        ],
      );
    } else {
      // `numero_dans_categorie` est unique par (biome, catégorie). Les questions vives prennent
      // leurs numéros dans une plage réservée (au-delà de 100 000) : sur une base neuve, elles
      // arrivent avant le classeur de QCM, dont elles ne doivent jamais occuper les numéros.
      const max = await db.queryOne(
        'SELECT COALESCE(MAX(numero_dans_categorie), 0) AS n FROM gl_qcm_questions WHERE biome_slug = ? AND categorie_slug = ?',
        [r.biome, r.categorie],
      );
      await db.execute(
        `INSERT INTO gl_qcm_questions (
           question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
           choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte,
           niveau, statut, usage_tenir, feedback_correct, feedback_a,
           feedback_b, feedback_c, feedback_d, feedback_e, tags, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'A', ?, ?, 'actif', 1, ?, NULL, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          r.code,
          r.biome,
          r.categorie,
          Math.max(Number(max?.n || 0), QUESTIONS_VIVES_NUMERO_MIN - 1) + 1,
          r.question,
          ...choixCols,
          r.choix[0],
          niveau,
          r.explication,
          ...feedbacks,
          'question vive',
        ],
      );
    }
    out.upserted += 1;
  }
  // Questions vives retirées du fichier : inactives, jamais supprimées (les lignes écartées
  // gardent leur état).
  if (codesInFile.length) {
    const result = await db.execute(
      `UPDATE gl_qcm_questions SET statut = 'inactif', updated_at = NOW()
        WHERE question_code LIKE 'VQCM%' AND statut = 'actif'
          AND question_code NOT IN (${codesInFile.map(() => '?').join(', ')})`,
      codesInFile,
    );
    out.desactives = Number(result?.affectedRows || 0);
  }
  return out;
}

// ---------------------------------------------------------------------
// peripeties.json
// ---------------------------------------------------------------------

async function importPeripeties(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('peripeties', { strict, dryRun });
  const items = asArray(json, 'peripeties');
  if (!items) return refuse(out, 'peripeties : clé `peripeties[]` absente');
  out.count = items.length;
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const keysInFile = [];
  const seen = new Set();
  for (const p of items) {
    const id = String(p?.id || '').trim();
    const where = `péripétie ${id || '?'}`;
    const row = ligne(out);
    if (!id) row.errors.push(`${where} : id manquant`);
    if (seen.has(id)) row.errors.push(`${where} : id en double`);
    seen.add(id);
    if (id) keysInFile.push(id);
    const plateau = Number(p?.plateau);
    if (!PLATEAU_BIOMES[plateau]) row.errors.push(`${where} : plateau hors 1-4`);
    else if (!PLATEAU_BIOMES[plateau].includes(String(p?.biome_slug))) {
      row.errors.push(
        `${where} : biome_slug ${p?.biome_slug} incohérent avec le plateau ${plateau}`,
      );
    }
    if (!String(p?.texte || '').trim()) row.errors.push(`${where} : texte vide`);
    checkVisible(row.errors, where, 'texte', p?.texte, secretTerms);
    if (!row.keep()) continue;
    rows.push({
      id,
      plateau,
      biome_slug: String(p?.biome_slug || ''),
      texte: String(p?.texte || ''),
      passable: p?.passable === false ? 0 : 1,
    });
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_peripeties (id, plateau, biome_slug, texte, passable, actif)
       VALUES (?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE plateau = VALUES(plateau), biome_slug = VALUES(biome_slug),
         texte = VALUES(texte), passable = VALUES(passable), actif = 1`,
      [r.id, r.plateau, r.biome_slug, r.texte, r.passable],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_tenir_peripeties', 'id', keysInFile);
  return out;
}

// ---------------------------------------------------------------------
// titres.json
// ---------------------------------------------------------------------

const HONNEURS = ['eclaireurs', 'gardiens', 'passeurs', 'esprit'];
const SCEAUX = ['eclaireuses', 'mains'];
const BIOMES = ['tropiques', 'aride', 'tempere', 'grands_froids'];

/** Aplatit titres.json en lignes `gl_tenir_titres` (pur). */
function flattenTitres(json) {
  const rows = [];
  const biomes = json?.biomes && typeof json.biomes === 'object' ? json.biomes : {};
  const plateauOf = (biome) => Number(biomes?.[biome]?.plateau) || null;
  for (const h of HONNEURS) {
    const entry = json?.honneurs?.[h];
    if (!entry) continue;
    for (const biome of BIOMES) {
      if (!entry[biome]) continue;
      rows.push({
        code: `honneurs.${h}.${biome}`,
        famille: 'honneur',
        honneur: h,
        peuple: null,
        biome,
        plateau: plateauOf(biome),
        libelle: String(entry[biome]),
      });
    }
  }
  for (const s of SCEAUX) {
    const entry = json?.sceaux_peuple?.[s];
    if (!entry) continue;
    for (const biome of BIOMES) {
      if (!entry[biome]) continue;
      rows.push({
        code: `sceaux_peuple.${s}.${biome}`,
        famille: 'sceau_peuple',
        honneur: s,
        peuple: entry.peuple ? String(entry.peuple) : null,
        biome,
        plateau: plateauOf(biome),
        libelle: String(entry[biome]),
      });
    }
  }
  (Array.isArray(json?.missions) ? json.missions : []).forEach((libelle, idx) => {
    rows.push({
      code: `missions.${idx + 1}`,
      famille: 'mission',
      honneur: null,
      peuple: null,
      biome: null,
      plateau: null,
      libelle: String(libelle),
    });
  });
  (Array.isArray(json?.voyageur) ? json.voyageur : []).forEach((libelle, idx) => {
    rows.push({
      code: `voyageur.${idx + 1}`,
      famille: 'voyageur',
      honneur: null,
      peuple: null,
      biome: null,
      plateau: null,
      libelle:
        typeof libelle === 'string' ? libelle : String(libelle?.libelle || libelle?.nom || ''),
    });
  });
  return rows;
}

async function importTitres(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('titres', { strict, dryRun });
  const all = flattenTitres(json);
  out.count = all.length;
  const secretTerms = await loadSecretTerms(db);
  for (const h of HONNEURS) if (!json?.honneurs?.[h]) refuse(out, `titres : honneur ${h} absent`);
  for (const s of SCEAUX) if (!json?.sceaux_peuple?.[s]) refuse(out, `titres : sceau ${s} absent`);
  if (out.refuse) return out;
  const rows = [];
  for (const r of all) {
    const row = ligne(out);
    if (!r.libelle) row.errors.push(`titres : libellé vide pour ${r.code}`);
    checkVisible(row.errors, `titre ${r.code}`, 'libelle', r.libelle, secretTerms);
    if (row.keep()) rows.push(r);
  }
  const prefixe = ligne(out);
  checkVisible(prefixe.errors, 'titres', 'prefixe_double', json?.prefixe_double, secretTerms);
  const prefixeOk = prefixe.keep();
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_titres (code, famille, honneur, peuple, biome, plateau, libelle, actif)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE famille = VALUES(famille), honneur = VALUES(honneur), peuple = VALUES(peuple),
         biome = VALUES(biome), plateau = VALUES(plateau), libelle = VALUES(libelle), actif = 1`,
      [r.code, r.famille, r.honneur, r.peuple, r.biome, r.plateau, r.libelle],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(
    db,
    'gl_tenir_titres',
    'code',
    all.map((r) => r.code),
  );
  if (json?.prefixe_double && prefixeOk) {
    await db.execute(
      `INSERT INTO gl_settings (\`key\`, value_json, updated_by, updated_at)
       VALUES ('gameplay.tenir_titre_prefixe_double', ?, NULL, NOW())
       ON DUPLICATE KEY UPDATE updated_at = updated_at`,
      [JSON.stringify(String(json.prefixe_double))],
    );
  }
  return out;
}

// ---------------------------------------------------------------------
// missions.json
// ---------------------------------------------------------------------

async function importMissions(db, json, { dryRun = false, strict = false, titres = null } = {}) {
  const out = report('missions', { strict, dryRun });
  const items = asArray(json, 'missions');
  if (!items) return refuse(out, 'missions : clé `missions[]` absente');
  out.count = items.length;
  const secretTerms = await loadSecretTerms(db);
  let sceaux;
  if (titres && Array.isArray(titres.missions)) {
    sceaux = new Set(titres.missions.map(String));
  } else {
    const rows = await db.queryAll(
      "SELECT libelle FROM gl_tenir_titres WHERE famille = 'mission' AND actif = 1",
    );
    sceaux = new Set(rows.map((r) => String(r.libelle)));
  }
  const rows = [];
  const keysInFile = [];
  const seen = new Set();
  for (const m of items) {
    const id = String(m?.id || '').trim();
    const where = `mission ${id || '?'}`;
    const row = ligne(out);
    if (!id) row.errors.push(`${where} : id manquant`);
    if (seen.has(id)) row.errors.push(`${where} : id en double`);
    seen.add(id);
    if (id) keysInFile.push(id);
    if (!['cooperative', 'absurde', 'classe'].includes(String(m?.type))) {
      row.errors.push(`${where} : type inconnu`);
    }
    if (!sceaux.has(String(m?.titre_sceau))) {
      row.errors.push(`${where} : titre_sceau absent de titres.json › missions`);
    }
    checkVisible(row.errors, where, 'titre_sceau', m?.titre_sceau, secretTerms);
    // `texte` est papier (jamais servi aux élèves) : contrôlé pour le secret seulement.
    const secret = findSecretTerm(m?.texte, secretTerms);
    if (secret) row.errors.push(`${where} : terme secret « ${secret} » dans texte`);
    if (!row.keep()) continue;
    rows.push({
      id,
      texte: String(m?.texte || ''),
      type: String(m?.type || 'cooperative'),
      titre_sceau: String(m?.titre_sceau || ''),
    });
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_missions (id, texte, type, titre_sceau, actif) VALUES (?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE texte = VALUES(texte), type = VALUES(type), titre_sceau = VALUES(titre_sceau), actif = 1`,
      [r.id, r.texte, r.type, r.titre_sceau],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_tenir_missions', 'id', keysInFile);
  return out;
}

// ---------------------------------------------------------------------
// badges.json
// ---------------------------------------------------------------------

const BADGE_SOURCES = new Set([
  'carnet_personnel_pages',
  'feuillets_lus',
  'fouilles_chaudes',
  'pages_trouvees_operateur',
  'dons',
  'veillee_semaines',
  'especes_etudiees',
  'biomes_etudies',
  'chapitres_clos',
  'missions_reussies',
  'olu_corrections',
  'defis_trame',
  'defis_trame_retisser',
  'defis_trame_alteree',
  'defis_trame_fils',
  'defis_trame_reparer',
  'defis_trame_ranger',
]);

async function importBadges(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('badges', { strict, dryRun });
  const items = asArray(json, 'badges');
  if (!items) return refuse(out, 'badges : clé `badges[]` absente');
  out.count = items.length;
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const keysInFile = [];
  const seen = new Set();
  for (const b of items) {
    const code = String(b?.code || '').trim();
    const where = `badge ${code || '?'}`;
    const row = ligne(out);
    if (!code) row.errors.push(`${where} : code manquant`);
    if (seen.has(code)) row.errors.push(`${where} : code en double`);
    seen.add(code);
    if (code) keysInFile.push(code);
    const regle = b?.regle || {};
    if (!['compteur', 'serie_hebdo', 'saisie_prof', 'reserve'].includes(String(regle.type))) {
      row.errors.push(`${where} : regle.type inconnu`);
    }
    if (!BADGE_SOURCES.has(String(regle.source)))
      row.errors.push(`${where} : regle.source inconnue`);
    if (
      regle.type !== 'reserve' &&
      regle.type !== 'saisie_prof' &&
      !Number.isInteger(Number(regle.seuil))
    ) {
      row.errors.push(`${where} : seuil entier attendu`);
    }
    checkVisible(row.errors, where, 'nom', b?.nom, secretTerms);
    checkVisible(row.errors, where, 'critere', b?.critere, secretTerms);
    if (!row.keep()) continue;
    rows.push({
      code,
      nom: String(b?.nom || ''),
      critere: b?.critere || null,
      regle_type: String(regle.type || 'compteur'),
      seuil: regle.seuil == null ? null : Number(regle.seuil),
      source: regle.source ? String(regle.source) : null,
      icone: b?.icone ? String(b.icone) : null,
    });
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_badges (code, nom, critere, regle_type, seuil, source, icone, actif)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE nom = VALUES(nom), critere = VALUES(critere), regle_type = VALUES(regle_type),
         seuil = VALUES(seuil), source = VALUES(source), icone = VALUES(icone), actif = 1`,
      [r.code, r.nom, r.critere, r.regle_type, r.seuil, r.source, r.icone],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_tenir_badges', 'code', keysInFile);
  return out;
}

// ---------------------------------------------------------------------
// olu-lignes.json
// ---------------------------------------------------------------------

/**
 * `plateaux` d'une ligne d'Olu : `"tous"` (défaut) ou liste de plateaux 1-4. Renvoie la liste
 * triée, ou `null` pour « tous ». L'erreur du jour (moment `erreur`) est tirée sur le plateau de
 * la partie, avec repli sur `tous`.
 */
function parseOluPlateaux(raw, errors, where) {
  if (raw == null || raw === 'tous') return null;
  if (!Array.isArray(raw) || !raw.length) {
    errors.push(`${where} : plateaux attend "tous" ou une liste de plateaux 1-4`);
    return null;
  }
  const list = [...new Set(raw.map(Number))].sort((a, b) => a - b);
  if (list.some((p) => ![1, 2, 3, 4].includes(p))) {
    errors.push(`${where} : plateaux hors 1-4`);
    return null;
  }
  return list;
}

// ---------------------------------------------------------------------
// defis-cases.json
// ---------------------------------------------------------------------

const DEFI_DUREE_MIN_S = 10;
const DEFI_DUREE_MAX_S = 3600;

/**
 * Défis de case (lot 2, § 7) : `plateaux: { "1": [ { code, titre, consigne, preparation, critere,
 * notion, duree_s } ], … }` → `gl_tenir_defis_cases`. Clé d'upsert : `code`. Le `critere` n'est
 * jamais servi à un élève ; il est relu comme le reste (le prof le dit à voix haute).
 */
async function importDefisCases(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('defis-cases', { strict, dryRun });
  const plateaux =
    json?.plateaux && typeof json.plateaux === 'object' && !Array.isArray(json.plateaux)
      ? json.plateaux
      : null;
  if (!plateaux) return refuse(out, 'defis-cases : clé `plateaux{}` absente');
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const keysInFile = [];
  const seen = new Set();
  for (const [cle, liste] of Object.entries(plateaux)) {
    const plateau = Number(cle);
    if (![1, 2, 3, 4].includes(plateau) || !Array.isArray(liste)) {
      pushCrossRow(out, `defis-cases : plateau ${cle} inconnu ou sans liste`);
      continue;
    }
    liste.forEach((d, index) => {
      out.count += 1;
      const code = String(d?.code || '').trim();
      const where = `défi ${code || '?'}`;
      const row = ligne(out);
      if (!code || code.length > 64) row.errors.push(`${where} : code manquant ou > 64`);
      if (seen.has(code)) row.errors.push(`${where} : code en double`);
      seen.add(code);
      if (code) keysInFile.push(code);
      const titre = String(d?.titre || '').trim();
      const consigne = String(d?.consigne || '').trim();
      if (!titre || titre.length > 160) row.errors.push(`${where} : titre vide ou > 160`);
      if (!consigne) row.errors.push(`${where} : consigne vide`);
      const duree = Number(d?.duree_s);
      if (!Number.isInteger(duree) || duree < DEFI_DUREE_MIN_S || duree > DEFI_DUREE_MAX_S) {
        row.errors.push(`${where} : duree_s entier de ${DEFI_DUREE_MIN_S} à ${DEFI_DUREE_MAX_S}`);
      }
      for (const champ of ['titre', 'consigne', 'preparation', 'critere', 'notion']) {
        checkVisible(row.errors, where, champ, d?.[champ], secretTerms);
      }
      if (!row.keep()) return;
      rows.push({
        code,
        plateau,
        titre,
        consigne,
        preparation: d?.preparation ? String(d.preparation).trim() : null,
        critere: d?.critere ? String(d.critere).trim() : null,
        notion: d?.notion ? String(d.notion).trim().slice(0, 255) : null,
        duree_s: duree,
        ordre: index,
      });
    });
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_defis_cases (code, plateau, titre, consigne, preparation, critere, notion, duree_s, ordre, actif, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())
       ON DUPLICATE KEY UPDATE plateau = VALUES(plateau), titre = VALUES(titre), consigne = VALUES(consigne),
         preparation = VALUES(preparation), critere = VALUES(critere), notion = VALUES(notion),
         duree_s = VALUES(duree_s), ordre = VALUES(ordre), actif = 1, updated_at = NOW()`,
      [
        r.code,
        r.plateau,
        r.titre,
        r.consigne,
        r.preparation,
        r.critere,
        r.notion,
        r.duree_s,
        r.ordre,
      ],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_tenir_defis_cases', 'code', keysInFile);
  return out;
}

async function importOluLignes(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('olu-lignes', { strict, dryRun });
  const items = asArray(json, 'lignes');
  if (!items) return refuse(out, 'olu-lignes : clé `lignes[]` absente');
  out.count = items.length;
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const keysInFile = [];
  const seen = new Set();
  const clesVues = new Set();
  for (const l of items) {
    const id = String(l?.id || '').trim();
    const where = `ligne Olu ${id || '?'}`;
    const row = ligne(out);
    if (!id || id.length > OLU_ID_MAX) {
      row.errors.push(`${where} : id manquant ou > ${OLU_ID_MAX}`);
    }
    if (seen.has(id)) row.errors.push(`${where} : id en double`);
    seen.add(id);
    if (id) keysInFile.push(id);
    if (!OLU_MOMENTS.has(String(l?.moment))) row.errors.push(`${where} : moment inconnu`);
    if (!OLU_EXPRESSIONS.has(String(l?.expression)))
      row.errors.push(`${where} : expression inconnue`);
    const texte = String(l?.texte || '');
    if (!texte.trim() || texte.length > 255) row.errors.push(`${where} : texte vide ou > 255`);
    checkVisible(row.errors, where, 'texte', texte, secretTerms);
    checkVisible(row.errors, where, 'correction', l?.correction, secretTerms);
    const variables = [...texte.matchAll(OLU_VARIABLES_RE)].map((m) => m[1]);
    // Lot L1 : la ligne ne se dit que si l'évènement vérifie son `quand` (clés de `QUAND_CLES`).
    const quand = validerQuand(l?.quand);
    for (const e of quand.erreurs) row.errors.push(`${where} : ${e}`);
    if (l?.moment === 'erreur' && !String(l?.correction || '').trim()) {
      row.errors.push(`${where} : une erreur volontaire porte une correction`);
    }
    const plateaux = parseOluPlateaux(l?.plateaux, row.errors, where);
    // M8 : une ligne `premiere_fois` porte la clé de son évènement (une ligne par clé) et la
    // séance de l'escalier où la nouveauté s'ouvre ; les autres moments ne portent ni l'une ni
    // l'autre.
    const premiereFois = l?.moment === 'premiere_fois';
    const cle = premiereFois ? String(l?.cle || '').trim() : null;
    const seance = premiereFois ? Number(l?.seance_escalier ?? 0) : null;
    if (premiereFois) {
      if (!PREMIERE_FOIS_CLES.includes(cle)) row.errors.push(`${where} : cle inconnue`);
      if (clesVues.has(cle)) row.errors.push(`${where} : cle ${cle} en double`);
      clesVues.add(cle);
      if (!Number.isInteger(seance) || seance < 0 || seance > 6) {
        row.errors.push(`${where} : seance_escalier entier de 0 à 6`);
      }
    } else if (l?.cle != null || l?.seance_escalier != null) {
      row.errors.push(`${where} : cle et seance_escalier réservées au moment premiere_fois`);
    }
    if (!row.keep()) continue;
    rows.push({
      id,
      cle,
      seance_escalier: seance,
      moment: String(l?.moment || ''),
      expression: String(l?.expression || 'neutre'),
      texte,
      variables_json: JSON.stringify([...new Set(variables)]),
      correction: l?.correction ? String(l.correction).slice(0, 255) : null,
      plateaux_json: plateaux ? JSON.stringify(plateaux) : null,
      quand_json: quand.quand ? JSON.stringify(quand.quand) : null,
      // Ensemble unifié : une ligne `actif: false` reste au fichier, Olu ne la dit plus.
      actif: l?.actif === false ? 0 : 1,
    });
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_olu_lignes (id, moment, cle, seance_escalier, expression, texte, variables_json, correction, plateaux_json, quand_json, actif)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE moment = VALUES(moment), cle = VALUES(cle),
         seance_escalier = VALUES(seance_escalier), expression = VALUES(expression), texte = VALUES(texte),
         variables_json = VALUES(variables_json), correction = VALUES(correction),
         plateaux_json = VALUES(plateaux_json), quand_json = VALUES(quand_json), actif = VALUES(actif)`,
      [
        r.id,
        r.moment,
        r.cle,
        r.seance_escalier,
        r.expression,
        r.texte,
        r.variables_json,
        r.correction,
        r.plateaux_json,
        r.quand_json,
        r.actif,
      ],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_tenir_olu_lignes', 'id', keysInFile);
  // Les lignes « première fois » sont lues par le moteur : il les relira.
  require('./glTenirOlu').invalidatePremiereFoisCache();
  return out;
}

// ---------------------------------------------------------------------
// parures.json
// ---------------------------------------------------------------------

async function importParures(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('parures', { strict, dryRun });
  const items = asArray(json, 'parures');
  if (!items) return refuse(out, 'parures : clé `parures[]` absente');
  out.count = items.length;
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const keysInFile = [];
  const seen = new Set();
  for (const p of items) {
    const code = String(p?.code || '').trim();
    const where = `parure ${code || '?'}`;
    const row = ligne(out);
    if (!code) row.errors.push(`${where} : code manquant`);
    if (seen.has(code)) row.errors.push(`${where} : code en double`);
    seen.add(code);
    if (code) keysInFile.push(code);
    // Ensemble unifié (M19) : de 2 à 8 gemmes ; `rare` marque les plus chères (6 et plus).
    const prix = Number(p?.prix);
    if (!Number.isInteger(prix) || prix < 2 || prix > 8)
      row.errors.push(`${where} : prix hors 2-8`);
    if (p?.ressource != null && String(p.ressource) !== 'gemmes')
      row.errors.push(`${where} : une parure se paie en gemmes`);
    if (p?.rare != null && typeof p.rare !== 'boolean')
      row.errors.push(`${where} : rare doit être un booléen`);
    if (p?.rare === true && prix < 6) row.errors.push(`${where} : une parure rare coûte 6 ou plus`);
    if (!['calque', 'pastille'].includes(String(p?.type)))
      row.errors.push(`${where} : type inconnu`);
    if (p?.pelage != null && !['bestiaire', 'neon'].includes(String(p.pelage))) {
      row.errors.push(`${where} : pelage inconnu`);
    }
    checkVisible(row.errors, where, 'nom', p?.nom, secretTerms);
    checkVisible(row.errors, where, 'description', p?.description, secretTerms);
    if (!row.keep()) continue;
    rows.push({
      code,
      nom: String(p?.nom || ''),
      description: p?.description || null,
      prix,
      ressource: 'gemmes',
      rare: p?.rare === true ? 1 : 0,
      chapitre_min: Number(p?.chapitre_min) || 1,
      type: String(p?.type || 'pastille'),
      asset: p?.asset ? String(p.asset) : null,
      pelage: p?.pelage ? String(p.pelage) : null,
    });
  }
  // « Deux ou trois rares » : au-delà, le mot ne veut plus rien dire.
  if (rows.filter((r) => r.rare).length > 3) {
    pushCrossRow(out, 'parures : plus de trois parures rares');
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_parures (code, nom, description, prix, ressource, rare, chapitre_min, type, asset, pelage, actif)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE nom = VALUES(nom), description = VALUES(description), prix = VALUES(prix),
         ressource = VALUES(ressource), rare = VALUES(rare), chapitre_min = VALUES(chapitre_min),
         type = VALUES(type), asset = VALUES(asset), pelage = VALUES(pelage), actif = 1`,
      [
        r.code,
        r.nom,
        r.description,
        r.prix,
        r.ressource,
        r.rare,
        r.chapitre_min,
        r.type,
        r.asset,
        r.pelage,
      ],
    );
    out.upserted += 1;
  }
  out.desactives = await deactivateMissing(db, 'gl_tenir_parures', 'code', keysInFile);
  return out;
}

// ---------------------------------------------------------------------
// passeur-plateau4.json
// ---------------------------------------------------------------------

async function importPasseur(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('passeur-plateau4', { strict, dryRun });
  const plateaux = json?.plateaux && typeof json.plateaux === 'object' ? json.plateaux : null;
  if (!plateaux) return refuse(out, 'passeur : clé `plateaux` absente');
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const keptByPlateau = new Map();
  for (const [plateauKey, entry] of Object.entries(plateaux)) {
    const plateau = Number(plateauKey);
    if (![1, 2, 3, 4].includes(plateau)) {
      pushCrossRow(out, `passeur : plateau ${plateauKey} hors 1-4`);
      continue;
    }
    const pages = Array.isArray(entry?.pages) ? entry.pages : [];
    out.count += pages.length;
    const ordres = new Set();
    keptByPlateau.set(plateau, []);
    for (const page of pages) {
      const ordre = Number(page?.ordre);
      const where = `passeur p${plateau} ordre ${ordre}`;
      const row = ligne(out);
      if (!Number.isInteger(ordre) || ordre < 1 || ordres.has(ordre)) {
        row.errors.push(`${where} : ordre invalide ou en double`);
      }
      ordres.add(ordre);
      const code = String(page?.feuillet_code || '').trim();
      const feuillet = code
        ? await db.queryOne(
            'SELECT feuillet_code, plateau_number, statut FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
            [code],
          )
        : null;
      if (!feuillet) row.errors.push(`${where} : feuillet ${code} introuvable`);
      else if (Number(feuillet.plateau_number) !== plateau) {
        // Le Passeur (seul) accepte une page d'un plateau ANTÉRIEUR (choix C8 : `ep-VI-09`,
        // plateau 2 en base, lu au plateau 4) ; une page d'un plateau postérieur, non.
        if (Number(feuillet.plateau_number) < plateau) {
          out.warnings.push(
            `${where} : feuillet ${code} d'un plateau antérieur (p${feuillet.plateau_number}), accepté`,
          );
        } else row.errors.push(`${where} : feuillet d'un plateau postérieur`);
      }
      // Un titre qui nomme l'oiseau est toléré s'il est marqué `avertissement` (affiché sans titre).
      if (!page?.avertissement) checkVisible(row.errors, where, 'titre', page?.titre, secretTerms);
      else {
        const secret = findSecretTerm(page?.titre, secretTerms);
        if (secret) row.errors.push(`${where} : terme secret « ${secret} » dans titre`);
      }
      if (Number.isInteger(ordre)) keptByPlateau.get(plateau).push(ordre);
      if (!row.keep()) continue;
      rows.push({
        plateau,
        ordre,
        feuillet_code: code,
        ordre_voyage: page?.ordre_voyage != null ? Number(page.ordre_voyage) : null,
        titre: page?.titre ? String(page.titre) : null,
        biome_slug: page?.biome_slug ? String(page.biome_slug) : null,
        justification: page?.justification ? String(page.justification) : null,
        avertissement: page?.avertissement ? String(page.avertissement).slice(0, 255) : null,
      });
    }
    const sorted = [...ordres].sort((a, b) => a - b);
    if (sorted.some((o, i) => o !== i + 1))
      pushCrossRow(out, `passeur p${plateau} : ordre avec trou`);
  }
  if (stopBeforeWrite(out)) return out;
  for (const r of rows) {
    await db.execute(
      `INSERT INTO gl_tenir_passeur_pages (plateau, ordre, feuillet_code, ordre_voyage, titre, biome_slug, justification, avertissement, actif)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE feuillet_code = VALUES(feuillet_code), ordre_voyage = VALUES(ordre_voyage),
         titre = VALUES(titre), biome_slug = VALUES(biome_slug), justification = VALUES(justification),
         avertissement = VALUES(avertissement), actif = 1`,
      [
        r.plateau,
        r.ordre,
        r.feuillet_code,
        r.ordre_voyage,
        r.titre,
        r.biome_slug,
        r.justification,
        r.avertissement,
      ],
    );
    out.upserted += 1;
  }
  // Désactivation par plateau (clé composite) : les ordres présents dans le fichier restent.
  for (const [plateau, kept] of keptByPlateau) {
    if (!kept.length) continue;
    const result = await db.execute(
      `UPDATE gl_tenir_passeur_pages SET actif = 0 WHERE plateau = ? AND actif = 1 AND ordre NOT IN (${kept.map(() => '?').join(', ')})`,
      [plateau, ...kept],
    );
    out.desactives += Number(result?.affectedRows || 0);
  }
  return out;
}

// ---------------------------------------------------------------------
// sorts.json
// ---------------------------------------------------------------------

/** Chapitre de `plateau_number` ; « retour » = plateau 4 tant qu'aucun chapitre de retour n'existe. */
async function resolveChapterIdForOuverture(db, key) {
  const plateau = key === 'retour' ? 4 : Number(key);
  const row = await loadChapterByPlateau(db, plateau);
  return row ? Number(row.id) : null;
}

/**
 * Seul un sort de peuple `classe` payé en `cartes` (la Lumière, `SL050`) peut coûter 0 : il ne
 * passe pas par le pot de gemmes.
 */
function estSortGratuitPermis(spell) {
  return String(spell?.peuple) === 'classe' && String(spell?.ressource) === 'cartes';
}

/**
 * Valide une entrée de sort v2 (forme du fichier `sorts.json`) et renvoie l'effet retenu.
 * Partagée par le chargeur et par l'édition depuis l'interface (`lib/glSpellTenirEdit.js`),
 * qui passe `avecOuverture: false` : le chapitre d'ouverture se règle dans l'écran Chapitres.
 */
function validateSpellEntry(spell, errors, secretTerms, { avecOuverture = true } = {}) {
  const code = String(spell?.code || '').trim();
  const where = `sort ${code || '?'}`;
  if (!/^SL\d{3}$/.test(code)) errors.push(`${where} : code SL### attendu`);
  if (!String(spell?.nom || '').trim()) errors.push(`${where} : nom vide`);
  if (!SPELL_VOCAB.famille.includes(String(spell?.famille)))
    errors.push(`${where} : famille inconnue`);
  if (!SPELL_VOCAB.peuple.includes(String(spell?.peuple))) errors.push(`${where} : peuple inconnu`);
  if (!SPELL_VOCAB.ressource.includes(String(spell?.ressource)))
    errors.push(`${where} : ressource inconnue (une seule monnaie : gemmes)`);
  if (!SPELL_VOCAB.fenetre.includes(String(spell?.fenetre)))
    errors.push(`${where} : fenêtre inconnue`);
  if (!SPELL_VOCAB.execution.includes(String(spell?.execution)))
    errors.push(`${where} : execution inconnue`);
  if (!Number.isInteger(Number(spell?.cout)) || Number(spell.cout) < 0)
    errors.push(`${where} : coût invalide`);
  else if (Number(spell.cout) < 1 && !estSortGratuitPermis(spell)) {
    // Le moteur refuse un pot à 0 gemme (`SPELL_ZERO_COST`) : un tel sort serait proposé à
    // l'écran puis refusé au lancement (audit du 30/11/2026, S16).
    errors.push(
      `${where} : coût d'au moins 1 attendu (seul un sort de classe payé en cartes coûte 0)`,
    );
  }
  if (spell?.limite != null) {
    const l = spell.limite;
    if (!SPELL_VOCAB.limitePar.includes(String(l?.par)))
      errors.push(`${where} : limite.par inconnu`);
    if (!SPELL_VOCAB.limitePortee.includes(String(l?.portee)))
      errors.push(`${where} : limite.portee inconnue`);
    if (!Number.isInteger(Number(l?.n)) || Number(l.n) < 1)
      errors.push(`${where} : limite.n ≥ 1 attendu`);
  }
  const ouverture = spell?.chapitre_ouverture;
  if (avecOuverture && !(ouverture === 'retour' || [1, 2, 3, 4].includes(Number(ouverture)))) {
    errors.push(`${where} : chapitre_ouverture hors 1-4 / retour`);
  }
  checkVisible(errors, where, 'nom', spell?.nom, secretTerms);
  checkVisible(errors, where, 'effet_court', spell?.effet_court, secretTerms);
  checkVisible(errors, where, 'cible', spell?.cible, secretTerms);
  const effet = spell?.effet_auto_json ?? TENIR_SPELL_EFFECTS[code] ?? null;
  if (effet != null) {
    const problem = validateSpellEffect(effet);
    if (problem) errors.push(`${where} : effet_auto_json invalide (${problem})`);
    // Lettre et Mentorat (M23) : les textes lus par l'élève passent le crible ; `critere_prof`
    // et `relecture_prof` ne sortent que dans la file du prof.
    for (const champ of ['presentation', 'consigne', 'retour_pas_encore', 'retour_valide']) {
      checkVisible(errors, where, champ, effet?.[champ], secretTerms);
    }
    (Array.isArray(effet?.amorces) ? effet.amorces : []).forEach((a, i) => {
      checkVisible(errors, where, `amorce ${i + 1} (titre)`, a?.titre, secretTerms);
      checkVisible(errors, where, `amorce ${i + 1} (texte)`, a?.texte, secretTerms);
    });
  } else if (String(spell?.execution) === 'auto') {
    errors.push(`${where} : exécution auto sans effet_auto_json`);
  }
  return effet;
}

/**
 * Sorts réglés depuis l'interface (`modifie_interface_at` posé) : la synchronisation ne les
 * réécrit pas. Colonne absente (base antérieure à la migration 392) : aucun.
 *
 * `verrou` : lecture verrouillante (`FOR UPDATE`), à faire dans la transaction d'écriture de
 * l'import (audit du 01/12/2026, S22). Un réglage enregistré à l'écran avant elle est vu ; un
 * réglage enregistré pendant elle attend sa fin, puis s'applique par-dessus.
 */
async function loadSpellsModifiesInterface(db, { verrou = false } = {}) {
  try {
    const rows = await db.queryAll(
      `SELECT spell_code FROM gl_spells WHERE tenir_v2 = 1 AND modifie_interface_at IS NOT NULL${
        verrou ? ' FOR UPDATE' : ''
      }`,
    );
    return new Set(rows.map((r) => String(r.spell_code)));
  } catch (err) {
    // Audit du 02/12/2026, C24 : une erreur sur cette lecture verrouillante remonte au lieu
    // d'être avalée (l'avaler laissait l'import continuer hors transaction et réécrire les sorts
    // réglés à l'écran). `withTransaction` ne rejoue que l'interblocage (1213) ; un dépassement
    // d'attente de verrou (1205) annule l'import du fichier, que la synchronisation rapporte
    // alors `erreur` sans arrêter les fichiers suivants (audit du 03/12/2026, C32).
    if (isColonneAbsente(err)) return new Set();
    throw err;
  }
}

/**
 * `seulement` (code SL###) : recharge ce seul sort depuis le fichier, même s'il est marqué
 * « modifié depuis l'interface » (« Revenir à la version du fichier ») ; ni les autres sorts,
 * ni la mise en `propose` des absents, ni les rattachements aux chapitres ne sont touchés.
 */
async function importSorts(db, json, { dryRun = false, strict = false, seulement = null } = {}) {
  const out = report('sorts', { strict, dryRun });
  out.conserves = 0;
  const sorts = asArray(json, 'sorts');
  if (!sorts) return refuse(out, 'sorts : clé `sorts[]` absente');
  out.count = sorts.length;
  const seul = seulement ? String(seulement).trim().toUpperCase() : null;
  if (seul && !sorts.some((sp) => String(sp?.code || '').trim() === seul)) {
    return refuse(out, `sort ${seul} absent du fichier`);
  }
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const codesInFile = [];
  const seen = new Set();
  for (const spell of sorts) {
    const code = String(spell?.code || '').trim();
    const row = ligne(out);
    if (seen.has(code)) row.errors.push(`sort ${code} : code en double`);
    seen.add(code);
    if (code) codesInFile.push(code);
    const effet = validateSpellEntry(spell, row.errors, secretTerms);
    if (!row.keep()) continue;
    rows.push({
      code,
      nom: String(spell?.nom || ''),
      famille: String(spell?.famille || ''),
      peuple: String(spell?.peuple || 'any'),
      cout: Number(spell?.cout) || 0,
      ressource: String(spell?.ressource || 'gemmes'),
      fenetre: String(spell?.fenetre || 'jeu'),
      limite_json: spell?.limite ? JSON.stringify(spell.limite) : null,
      cible: spell?.cible ? String(spell.cible).slice(0, 120) : null,
      execution: String(spell?.execution || 'prof'),
      effet_court: spell?.effet_court ? String(spell.effet_court) : null,
      effet_auto_json: effet ? JSON.stringify(effet) : null,
      // `actif: false` : le sort reste en base (`propose`, non lançable) et n'est rattaché à
      // aucun chapitre — son histoire reste lisible, il sort du grimoire des parties.
      actif: spell?.actif !== false,
    });
  }
  const ouverture =
    json?.ouverture_par_chapitre && typeof json.ouverture_par_chapitre === 'object'
      ? json.ouverture_par_chapitre
      : {};
  const known = new Set(codesInFile);
  for (const [key, codes] of Object.entries(ouverture)) {
    if (!(key === 'retour' || [1, 2, 3, 4].includes(Number(key)))) {
      pushCrossRow(out, `ouverture_par_chapitre : clé ${key} inconnue`);
    }
    for (const c of Array.isArray(codes) ? codes : []) {
      if (!known.has(String(c)))
        pushCrossRow(out, `ouverture_par_chapitre.${key} : sort ${c} absent du fichier`);
    }
  }
  // Sorts écartés (erreur de validation en mode tolérant) : ni réécrits, ni retirés de leurs
  // chapitres (audit du 01/12/2026, C20). Leur code est dans le fichier, ils restent `officiel`.
  const gardes = new Set(rows.map((r) => r.code));
  const ecartes = seul ? [] : [...new Set(codesInFile.filter((c) => !gardes.has(c)))];
  for (const code of ecartes) {
    out.warnings.push(`sort ${code} écarté : rattachements aux chapitres conservés`);
  }
  if (stopBeforeWrite(out)) {
    // Rapport à blanc (ou refus) : la lecture hors transaction suffit à le dresser.
    if (!seul) noterSortsConserves(out, codesInFile, await loadSpellsModifiesInterface(db));
    return out;
  }
  // Tout le bloc d'écriture en une transaction (audit du 30/11/2026, C14) : les rattachements
  // aux chapitres (`DELETE` puis `INSERT`) ne restent jamais à moitié réécrits. Les marques
  // « modifié depuis l'interface » y sont relues sous verrou (S22).
  await enTransaction(db, out, (tx) =>
    ecrireSorts(tx, out, { rows, seul, codesInFile, ouverture, ecartes }),
  );
  return out;
}

/** Un sort réglé depuis l'interface garde ses réglages : ni réécrit, ni repassé en `propose`. */
function noterSortsConserves(out, codesInFile, modifies) {
  out.conserves = 0;
  for (const code of codesInFile) {
    if (!modifies.has(code)) continue;
    out.conserves += 1;
    out.warnings.push(`sort ${code} conservé : modifié depuis l'interface`);
  }
}

/** Écritures d'`importSorts`, dans la transaction ouverte par l'appelant. */
async function ecrireSorts(db, out, { rows, seul, codesInFile, ouverture, ecartes = [] }) {
  const modifies = seul ? new Set() : await loadSpellsModifiesInterface(db, { verrou: true });
  noterSortsConserves(out, codesInFile, modifies);
  for (const r of rows) {
    if (seul && r.code !== seul) continue;
    if (modifies.has(r.code)) continue;
    // caster_kind historique : `pacte` et `classe` gardent `any` (le peuple v2 fait foi).
    const casterKind = ['gnome', 'unicorn'].includes(r.peuple) ? r.peuple : 'any';
    const coutGemmes = r.ressource === 'gemmes' ? r.cout : 0;
    const coutCoeurs = 0;
    await db.execute(
      `INSERT INTO gl_spells
         (spell_code, category_slug, nom, cout_gemmes, cout_coeurs, cible, effet_court, statut,
          approval_mode, cast_scope, caster_kind, famille, peuple, cout, ressource, fenetre, limite_json,
          execution, effet_auto_json, tenir_v2, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'any', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW(), NOW())
       ON DUPLICATE KEY UPDATE nom = VALUES(nom), cout_gemmes = VALUES(cout_gemmes), cout_coeurs = VALUES(cout_coeurs),
         cible = VALUES(cible), effet_court = VALUES(effet_court), statut = VALUES(statut),
         approval_mode = VALUES(approval_mode), caster_kind = VALUES(caster_kind), famille = VALUES(famille),
         peuple = VALUES(peuple), cout = VALUES(cout), ressource = VALUES(ressource), fenetre = VALUES(fenetre),
         limite_json = VALUES(limite_json), execution = VALUES(execution), effet_auto_json = VALUES(effet_auto_json),
         tenir_v2 = 1, ${seul ? 'modifie_interface_at = NULL, ' : ''}updated_at = NOW()`,
      [
        r.code,
        spellCategoryFor(r.famille),
        r.nom,
        coutGemmes,
        coutCoeurs,
        r.cible,
        r.effet_court,
        r.actif ? 'officiel' : 'propose',
        r.execution === 'prof' ? 'mj_required' : 'auto',
        casterKind,
        r.famille,
        r.peuple,
        r.cout,
        r.ressource,
        r.fenetre,
        r.limite_json,
        r.execution,
        r.effet_auto_json,
      ],
    );
    out.upserted += 1;
  }
  if (seul) return;
  // Sorts v2 absents du fichier → `propose` (jamais supprimés). Un sort écarté reste tel quel ;
  // un sort réglé depuis l'interface aussi (il vit en base, pas dans le fichier).
  const marks = codesInFile.map(() => '?').join(', ');
  const keepMarks = [...modifies].map(() => '?').join(', ');
  const demoted = await db.execute(
    `UPDATE gl_spells SET statut = 'propose', updated_at = NOW()
      WHERE tenir_v2 = 1 AND statut = 'officiel' AND spell_code NOT IN (${marks})
        ${keepMarks ? `AND spell_code NOT IN (${keepMarks})` : ''}`,
    [...codesInFile, ...modifies],
  );
  out.desactives = Number(demoted?.affectedRows || 0);

  // Rattachements par chapitre : réécrits depuis `ouverture_par_chapitre` (cumulatifs : un sort
  // ouvert au chapitre 1 reste lançable aux chapitres 2, 3, 4). Seuls les sorts écrits comptent.
  const written = new Set(rows.filter((r) => r.actif).map((r) => r.code));
  const byChapter = new Map();
  const keysOrdered = ['1', '2', '3', '4', 'retour'];
  let cumulative = [];
  for (const key of keysOrdered) {
    const codes = Array.isArray(ouverture[key])
      ? ouverture[key].map(String).filter((c) => written.has(c))
      : [];
    cumulative = [...new Set([...cumulative, ...codes])];
    const chapterId = await resolveChapterIdForOuverture(db, key);
    if (!chapterId) {
      out.warnings.push(
        `ouverture_par_chapitre.${key} : aucun chapitre de plateau ${key === 'retour' ? 4 : key}`,
      );
      continue;
    }
    byChapter.set(chapterId, [...new Set([...(byChapter.get(chapterId) || []), ...cumulative])]);
  }
  // Un sort réglé ou créé depuis l'interface garde ses rattachements faits dans l'écran
  // Chapitres (un sort créé de toute pièce n'est pas dans `ouverture_par_chapitre`). Un sort
  // écarté garde les siens tels quels (C20).
  const gardes = [...new Set([...modifies, ...ecartes])];
  for (const [chapterId, codes] of byChapter) {
    await db.execute(
      `DELETE FROM gl_chapter_spells WHERE chapter_id = ?${
        gardes.length ? ` AND spell_code NOT IN (${gardes.map(() => '?').join(', ')})` : ''
      }`,
      [chapterId, ...gardes],
    );
    let idx = 0;
    for (const code of codes) {
      await db.execute(
        'INSERT INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE order_index = VALUES(order_index)',
        [chapterId, code, idx * 10],
      );
      idx += 1;
    }
  }
}

function spellCategoryFor(famille) {
  switch (String(famille)) {
    case 'travail':
    case 'seuil':
      return 'pedagogique';
    case 'classe':
    case 'pacte':
      return 'meta_social';
    default:
      return 'mouvement';
  }
}

// ---------------------------------------------------------------------
// reglages-defaut.json
// ---------------------------------------------------------------------

/** Réglages sortis de la mouture : ignorés et signalés, jamais une erreur. */
const REGLAGES_RETIRES = new Set(['max_health_points']);

const RAW_GAMEPLAY_KEYS = new Set([
  'max_power_points',
  'lore_feuillet_retrigger',
  'lore_gemme_costs_enabled',
  'lore_heart_rewards_enabled',
  'feuillet_zone_traversal_enabled',
]);

/** Clé `gameplay.*` d'une clé plate du fichier de réglages. */
function settingKeyForFlat(flat) {
  return RAW_GAMEPLAY_KEYS.has(flat) ? `gameplay.${flat}` : `gameplay.tenir_${flat}`;
}

async function importReglagesDefaut(
  db,
  json,
  { dryRun = false, strict = false, forcer = false } = {},
) {
  const out = report('reglages-defaut', { strict, dryRun });
  const defaut = json?.defaut && typeof json.defaut === 'object' ? json.defaut : null;
  if (!defaut) return refuse(out, 'reglages-defaut : clé `defaut` absente');
  const { validateGlSettingValue } = require('./glSettings');
  const { ALLOWED_GAMEPLAY_SETTINGS } = require('./gl/adminRouteHelpers');
  const entries = [];
  for (const [flat, value] of Object.entries(defaut)) {
    // Ensemble unifié (M1) : une seule monnaie. Le plafond des cœurs a quitté les réglages
    // « Tenir » ; un fichier qui le porterait encore le dit, sans bloquer ni rien écrire.
    if (REGLAGES_RETIRES.has(flat)) {
      out.warnings.push(`reglages-defaut : ${flat} est retiré (une seule monnaie), ignoré`);
      continue;
    }
    const key = settingKeyForFlat(flat);
    const row = ligne(out);
    if (!ALLOWED_GAMEPLAY_SETTINGS.has(key)) {
      row.errors.push(`reglages-defaut : clé ${flat} inconnue du registre`);
      row.keep();
      continue;
    }
    const checked = validateGlSettingValue(key, value);
    if (checked.error) {
      row.errors.push(`reglages-defaut : ${flat} — ${checked.error}`);
      row.keep();
      continue;
    }
    entries.push([key, checked.value]);
  }
  out.count = entries.length + out.ecartees;
  // Ensemble unifié (M8) : le profil `prologue` a disparu (l'escalier du chapitre 1 le
  // remplace) ; un fichier qui le porterait encore le dit, sans bloquer.
  if (json?.profils?.prologue) {
    pushCrossRow(
      out,
      'reglages-defaut : le profil prologue n’existe plus (escalier du chapitre 1)',
    );
  }
  if (stopBeforeWrite(out)) return out;
  for (const [key, value] of entries) {
    const sql = forcer
      ? `INSERT INTO gl_settings (\`key\`, value_json, updated_by, updated_at) VALUES (?, ?, NULL, NOW())
         ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`
      : `INSERT INTO gl_settings (\`key\`, value_json, updated_by, updated_at) VALUES (?, ?, NULL, NOW())
         ON DUPLICATE KEY UPDATE updated_at = updated_at`;
    const result = await db.execute(sql, [key, JSON.stringify(value)]);
    if (Number(result?.affectedRows || 0) > 0) out.upserted += 1;
  }
  try {
    require('./glSettings').invalidateGameplayCache();
  } catch (_) {
    /* registre sans cache en test */
  }
  return out;
}

// ---------------------------------------------------------------------
// recit-planches.json (chantier « pages », lot recit-1)
// ---------------------------------------------------------------------

/** Longueur du texte d'une planche : une ou deux phrases, lues du fond de la classe. */
const PLANCHE_TEXTE_MAX = 600;

async function importRecitPlanches(db, json, { dryRun = false, strict = false } = {}) {
  const out = report('recit-planches', { strict, dryRun });
  const items = asArray(json, 'planches');
  if (!items) return refuse(out, 'récit : clé `planches[]` absente');
  out.count = items.length;
  const secretTerms = await loadSecretTerms(db);
  const rows = [];
  const codes = [];
  const places = new Set();
  for (const p of items) {
    const code = String(p?.code || '').trim();
    const where = `planche ${code || '?'}`;
    const row = ligne(out);
    if (!code) row.errors.push(`${where} : code manquant`);
    if (codes.includes(code)) row.errors.push(`${where} : code en double`);
    if (code) codes.push(code);
    const plateau = Number(p?.plateau);
    if (![1, 2, 3, 4].includes(plateau)) row.errors.push(`${where} : plateau hors 1-4`);
    const moment = String(p?.moment || '');
    if (!RECIT_MOMENTS.includes(moment)) row.errors.push(`${where} : moment « ${moment} » inconnu`);
    const ordre = Number(p?.ordre);
    const place = `${plateau}:${moment}:${ordre}`;
    if (!Number.isInteger(ordre) || ordre < 1 || places.has(place)) {
      row.errors.push(`${where} : ordre invalide ou en double`);
    }
    places.add(place);
    if (!planchePorteUneChose(p)) {
      row.errors.push(`${where} : une scène ou une page, jamais les deux`);
    }
    const texte = String(p?.texte || '').trim();
    if (p?.scene && !texte) row.errors.push(`${where} : texte vide`);
    if (p?.feuillet_code && texte) row.errors.push(`${where} : une page n'a pas de texte à elle`);
    if (texte.length > PLANCHE_TEXTE_MAX) row.errors.push(`${where} : texte trop long`);
    checkVisible(row.errors, where, 'texte', texte, secretTerms);
    const feuilletCode = String(p?.feuillet_code || '').trim();
    if (feuilletCode) {
      const feuillet = await db.queryOne(
        "SELECT feuillet_code FROM gl_lore_feuillets WHERE feuillet_code = ? AND type <> 'copiste' LIMIT 1",
        [feuilletCode],
      );
      if (!feuillet) row.errors.push(`${where} : feuillet ${feuilletCode} introuvable`);
    }
    if (!row.keep()) continue;
    rows.push([
      code,
      plateau,
      moment,
      ordre,
      p.scene ? String(p.scene).trim() : null,
      feuilletCode || null,
      texte || null,
    ]);
  }
  if (stopBeforeWrite(out)) return out;
  await enTransaction(db, out, async (tx) => {
    for (const r of rows) {
      await tx.execute(
        `INSERT INTO gl_tenir_recit_planches (code, plateau, moment, ordre, scene, feuillet_code, texte, actif)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE plateau = VALUES(plateau), moment = VALUES(moment),
           ordre = VALUES(ordre), scene = VALUES(scene), feuillet_code = VALUES(feuillet_code),
           texte = VALUES(texte), actif = 1`,
        r,
      );
      out.upserted += 1;
    }
    out.desactives = await deactivateMissing(tx, 'gl_tenir_recit_planches', 'code', codes);
  });
  return out;
}

// ---------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------

const IMPORTERS = Object.freeze({
  'reglages-defaut': importReglagesDefaut,
  sorts: importSorts,
  'chasse-zones': importChasseZones,
  'questions-lecture': importQuestionsLecture,
  'qcm-feedbacks-zones': importQcmFeedbacksZones,
  'questions-vives': importQuestionsVives,
  peripeties: importPeripeties,
  titres: importTitres,
  missions: importMissions,
  badges: importBadges,
  'olu-lignes': importOluLignes,
  parures: importParures,
  'passeur-plateau4': importPasseur,
  // Récit en planches (chantier « pages », lot recit-1).
  'recit-planches': importRecitPlanches,
  // Lot 2 : défis de case (16 défis, 4 par plateau).
  'defis-cases': importDefisCases,
  // Lot 3 : défis de la Trame (réseaux trophiques, fils cachés, réparer) ; ensemble unifié
  // (M21) : ranger (« Le bon rôle », « Le bon pays ») et les fils de l'adaptation.
  ...require('./glTrameImport')({
    report,
    ligne,
    refuse,
    stopBeforeWrite,
    pushCrossRow,
    checkVisible,
    loadSecretTerms,
    deactivateMissing,
    enTransaction,
    PLATEAU_BIOMES,
    BIOMES_JOUES,
  }),
});

/** Ordre de chargement de `--fichier tous`. */
const IMPORT_ORDER = Object.freeze(Object.keys(IMPORTERS));

/** Table alimentée par chaque fichier (comptes de l'écran d'administration). */
const IMPORT_TABLES = Object.freeze({
  'reglages-defaut': null,
  sorts: { table: 'gl_spells', where: "tenir_v2 = 1 AND statut = 'officiel'" },
  'chasse-zones': { table: 'gl_chasse_zones', where: 'actif = 1' },
  'questions-lecture': { table: 'gl_tenir_questions_lecture', where: 'actif = 1' },
  // Retours écrits dans `gl_qcm_questions` (pas de table propre) : pas de compte.
  'qcm-feedbacks-zones': null,
  'questions-vives': {
    table: 'gl_qcm_questions',
    where: "question_code LIKE 'VQCM%' AND statut = 'actif'",
  },
  peripeties: { table: 'gl_tenir_peripeties', where: 'actif = 1' },
  titres: { table: 'gl_tenir_titres', where: 'actif = 1' },
  missions: { table: 'gl_tenir_missions', where: 'actif = 1' },
  badges: { table: 'gl_tenir_badges', where: 'actif = 1' },
  'olu-lignes': { table: 'gl_tenir_olu_lignes', where: 'actif = 1' },
  parures: { table: 'gl_tenir_parures', where: 'actif = 1' },
  'passeur-plateau4': { table: 'gl_tenir_passeur_pages', where: 'actif = 1' },
  'recit-planches': { table: 'gl_tenir_recit_planches', where: 'actif = 1' },
  'defis-cases': { table: 'gl_tenir_defis_cases', where: 'actif = 1' },
  'trame-reseaux': { table: 'gl_trame_reseaux', where: 'actif = 1' },
  'trame-fils': { table: 'gl_trame_fils_liens', where: '1 = 1' },
  'trame-reparer': { table: 'gl_trame_mesures', where: 'actif = 1' },
  // Ensemble unifié (M21) : « Le bon rôle », « Le bon pays », « Les fils de l'adaptation ».
  'trame-ranger': { table: 'gl_trame_ranger_jeux', where: 'actif = 1' },
  'trame-adaptations': { table: 'gl_trame_adaptation_jeux', where: 'actif = 1' },
});

module.exports = {
  FORBIDDEN_WORDS_CI,
  FORBIDDEN_WORDS_CS,
  PLATEAU_BIOMES,
  BIOMES_JOUES,
  EXCLUDED_FEUILLETS,
  ZONE_ESPECES_MAX,
  IMPORTERS,
  IMPORT_ORDER,
  IMPORT_TABLES,
  findForbiddenString,
  findSecretTerm,
  loadSecretTerms,
  checkVisible,
  enTransaction,
  SPELL_VOCAB,
  validateSpellEntry,
  estSortGratuitPermis,
  spellCategoryFor,
  isValidPolygon,
  polygonCentroid,
  nearestMarkerRank,
  computeZoneGeometry,
  codeRepriseContour,
  parseZoneEspeces,
  parseOluPlateaux,
  flattenTitres,
  settingKeyForFlat,
  importChasseZones,
  importQuestionsLecture,
  importQcmFeedbacksZones,
  importDefisCases,
  importQuestionsVives,
  importPeripeties,
  importTitres,
  importMissions,
  importBadges,
  importOluLignes,
  importParures,
  importPasseur,
  importRecitPlanches,
  importSorts,
  importReglagesDefaut,
};
