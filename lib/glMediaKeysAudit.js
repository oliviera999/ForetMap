'use strict';

const fs = require('fs');
const path = require('path');
const { biomeAssetSlug, listCanonicalBiomeSlugs } = require('./glBiomesRegistry');

const {
  chapterRecitRefs,
  findSuspectRecitKeys,
} = require('../src/gl/utils/glChapterRecitConvention.js');

const FEUILLET_CODES = [
  'ep-V-03',
  'ep-V-07',
  'ep-VI-08',
  'ep-VII-07',
  'ep-VIII-04',
  'les-deux-voleurs',
];

/** Scènes de récit par chapitre (pays 1–5) + prologue — convention partagée. */
const CHAPTER_RECIT_REFS = chapterRecitRefs();

/** Images que l'intro montre (`data/gl/intro.default.json`), une fois chacune. */
const INTRO_IMAGE_KEYS = [
  'intro_01_la-boite',
  'intro_03_le-carnet-de-selene',
  'intro_04_le-miroir-passage',
  'intro_05_selene-au-seuil',
  'intro_06_le-corbeau-messager',
  'intro_07_salle-de-classe',
  'intro_08_le-carnet-dans-la-savane',
  'intro_09_la-traversee-des-biomes',
];

const AUDIO_SLOT_DEFS = [
  { slot: 'intro', prefix: 'intro_', kind: 'audio' },
  ...Array.from({ length: 5 }, (_, index) => ({
    slot: `plateau-${index + 1}`,
    prefix: `plateau-${index + 1}_`,
    kind: 'audio',
  })),
];

/**
 * Les milieux du voyage, qui doivent avoir au moins une musique. La clé se cherche comme dans le jeu
 * (`resolvePlateauAudioSlug.js`) : `plateau-N_*` d'abord, puis le nom d'origine du fichier.
 */
const MILIEUX_AVEC_MUSIQUE = [
  { ref: 'monde 1, jungle', biome: 'jungle_afc' },
  { ref: 'monde 1, savane', biome: 'savane' },
  { ref: 'monde 2, Sahara', biome: 'sahara' },
  { ref: 'monde 2, Méditerranée', biome: 'foret_mediterraneenne' },
  { ref: 'monde 3, forêt', biome: 'foret_caducifoliee' },
  { ref: 'monde 3, landes', biome: 'landes' },
  { ref: 'monde 4, taïga', biome: 'taiga' },
  { ref: 'monde 4, toundra en été', biome: 'toundra_ete' },
  { ref: 'monde 4, toundra en hiver', biome: 'toundra_hiver' },
];

/**
 * Images de la table de jeu, de « Mon sac » et des plumes (docs/GL_TABLE_DE_JEU.md, § 4, lots
 * ecrans-8 et ecrans-9). Toutes facultatives : chaque clé a un repli dessiné en CSS. L'audit les
 * range donc dans `optionalMissing`, jamais dans `missing` (le code de sortie du script reste 0).
 * `plaque_laiton` n'a aucun emploi ; `icone_oiseau`, `icone_seuil`, `icone_gemme`,
 * `icone_plume` et `pierre_vierge` ne sont appelées nulle part : hors liste.
 */
const TABLE_DE_JEU_IMAGE_KEYS = [
  { category: 'table-matiere', slug: 'table_bois' },
  { category: 'table-matiere', slug: 'cadre_gnome' },
  { category: 'table-matiere', slug: 'cadre_licorne' },
  { category: 'table-matiere', slug: 'gemme_verre' },
  { category: 'table-icone', slug: 'icone_voile' },
  { category: 'table-icone', slug: 'icone_sac' },
  { category: 'table-icone', slug: 'icone_chemin' },
  { category: 'table-icone', slug: 'icone_carnet' },
  { category: 'table-icone', slug: 'icone_nature' },
  { category: 'table-icone', slug: 'icone_caravane' },
  { category: 'table-icone', slug: 'icone_comprendre' },
  { category: 'table-symbole', slug: 'symbole_depart' },
  { category: 'table-symbole', slug: 'symbole_question' },
  { category: 'table-symbole', slug: 'symbole_peripetie' },
  { category: 'table-symbole', slug: 'symbole_souffle' },
  { category: 'table-symbole', slug: 'symbole_trame' },
  { category: 'table-symbole', slug: 'symbole_defi' },
  { category: 'table-symbole', slug: 'symbole_raccourci' },
  { category: 'table-symbole', slug: 'symbole_frontiere' },
  { category: 'table-symbole', slug: 'symbole_camp' },
  { category: 'table-symbole', slug: 'symbole_recit' },
  { category: 'table-symbole', slug: 'symbole_etape' },
  { category: 'table-symbole', slug: 'socle' },
  { category: 'table-plume', slug: 'plume_froid' },
  { category: 'table-plume', slug: 'plume_tiede' },
  { category: 'table-plume', slug: 'plume_chaud' },
  { category: 'table-plume', slug: 'plume_page' },
  { category: 'table-olu', slug: 'olu_portrait' },
  { category: 'mon-sac', slug: 'sac_gnome_ferme' },
  { category: 'mon-sac', slug: 'sac_gnome_ouvert' },
  { category: 'mon-sac', slug: 'sac_licorne_ferme' },
  { category: 'mon-sac', slug: 'sac_licorne_ouvert' },
  { category: 'mon-sac', slug: 'veillee_toile' },
];

function feuilletPrefix(code) {
  return `recit_feuillet-action_${String(code || '')
    .trim()
    .toLowerCase()}_`;
}

function loadKeysIndexFromFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const jsonStart = raw.indexOf('{');
  const parsed = JSON.parse(jsonStart >= 0 ? raw.slice(jsonStart) : raw);
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function isAudioRelativePath(relativePath) {
  return String(relativePath || '')
    .replace(/\\/g, '/')
    .includes('/audio/');
}

function isImageRelativePath(relativePath) {
  const rel = String(relativePath || '').replace(/\\/g, '/');
  return rel.includes('/image/') || rel.includes('/video/');
}

function auditGlMediaKeys(keyIndex, options = {}) {
  const index = keyIndex && typeof keyIndex === 'object' ? keyIndex : {};
  const keys = Object.keys(index);
  const keySet = new Set(keys);
  const resolvePlateauBoardSlug =
    options.resolvePlateauBoardSlug ||
    require('../src/gl/utils/resolvePlateauBoardSlug.js').resolvePlateauBoardSlug;

  const expected = [];

  for (let n = 1; n <= 5; n += 1) {
    const slug = resolvePlateauBoardSlug(n, keys, index);
    expected.push({
      category: 'plateau-board',
      ref: `plateau ${n}`,
      slug: slug || `plateau-${n}_*`,
      required: true,
    });
  }

  for (const biomeSlug of listCanonicalBiomeSlugs()) {
    for (const kind of ['biome', 'realiste', 'biocenose']) {
      for (const saison of [null, 'ete', 'hiver']) {
        if (biomeSlug !== 'toundra' && saison) continue;
        const slug = biomeAssetSlug(biomeSlug, kind, saison);
        if (!slug) continue;
        expected.push({
          category: `biome-${kind}`,
          ref: `${biomeSlug}${saison ? ` (${saison})` : ''}`,
          slug,
          required: kind === 'biocenose',
        });
      }
    }
  }

  for (const code of FEUILLET_CODES) {
    const prefix = feuilletPrefix(code);
    const match = keys.find((k) => k.startsWith(prefix));
    expected.push({ category: 'feuillet', ref: code, slug: match || `${prefix}*`, required: true });
  }

  // Scènes de récit de chapitre : optionnelles (auditées seulement si présentes).
  const chapterRecitKeys = new Set();
  for (const { ref, prefix } of CHAPTER_RECIT_REFS) {
    const matches = keys.filter((k) => k.startsWith(prefix)).sort();
    for (const k of matches) chapterRecitKeys.add(k);
    if (matches.length) {
      expected.push({ category: 'chapitre-recit', ref, slug: matches[0], required: false });
    }
  }

  for (const introKey of INTRO_IMAGE_KEYS) {
    expected.push({ category: 'intro', ref: introKey, slug: introKey, required: true });
  }

  const { musiquesDuMilieu } = require('../src/gl/utils/resolvePlateauAudioSlug.js');
  for (const { ref, biome } of MILIEUX_AVEC_MUSIQUE) {
    const { cles, attendue } = musiquesDuMilieu(biome, index);
    for (const slug of cles.length ? cles : [attendue]) {
      expected.push({ category: 'audio-plateau', ref, slug, required: true });
    }
  }

  // Fond canonique du plateau 4 (public/gl/boards/README.md) : sans lui, le plateau 4 retombe
  // sur le premier `plateau-4_*`, l'ancien fond « taïga & désert froid ».
  expected.push({
    category: 'plateau-fond',
    ref: 'plateau 4 (fond canonique)',
    slug: 'plateau-4_fond',
    required: false,
  });

  for (const { category, slug } of TABLE_DE_JEU_IMAGE_KEYS) {
    expected.push({ category, ref: `GL_${slug}`, slug, required: false });
  }

  const wiredSlugs = new Set(
    expected.filter((e) => e.slug && !e.slug.endsWith('*')).map((e) => e.slug),
  );

  const ok = [];
  const missing = [];
  const optionalMissing = [];

  for (const row of expected) {
    if (!row.slug || row.slug.endsWith('*')) {
      missing.push(row);
      continue;
    }
    const entry = index[row.slug];
    const isAudioRow = row.category.startsWith('audio');
    const pathOk =
      entry?.relativePath &&
      (isAudioRow
        ? isAudioRelativePath(entry.relativePath)
        : isImageRelativePath(entry.relativePath));

    if (keySet.has(row.slug) && (!isAudioRow || pathOk)) {
      ok.push(row);
      wiredSlugs.add(row.slug);
    } else if (row.required) {
      missing.push(row);
    } else {
      optionalMissing.push(row);
    }
  }

  const audioSlots = {};
  for (const { slot, prefix } of AUDIO_SLOT_DEFS) {
    const match =
      keys
        .filter((key) => key.startsWith(prefix) && isAudioRelativePath(index[key]?.relativePath))
        .sort()[0] || null;
    audioSlots[slot] = match;
  }

  // Toutes les scènes d'un chapitre sont considérées branchées (résolues par `chapterIllustrations`).
  for (const k of chapterRecitKeys) wiredSlugs.add(k);

  const unwired = keys.filter((k) => !wiredSlugs.has(k));
  const byPrefix = {};
  for (const k of unwired) {
    const prefix = k.split('_')[0];
    byPrefix[prefix] = (byPrefix[prefix] || 0) + 1;
  }

  // Clés `recit*` qui ne matchent aucun chapitre ni feuillet : très
  // probablement une faute de frappe — l'image est invisible en jeu.
  const suspectRecitKeys = findSuspectRecitKeys(keys);

  return {
    keysPath: options.keysPath || null,
    keyCount: keys.length,
    ok,
    missing,
    optionalMissing,
    unwired,
    byPrefix,
    suspectRecitKeys,
    audioSlots,
  };
}

function formatAuditReport(report) {
  const lines = [];
  lines.push(`\n=== Audit clés média GL (${report.keyCount} fichiers) ===\n`);
  if (report.keysPath) lines.push(`Source: ${report.keysPath}\n`);
  lines.push(`✓ Branchés (${report.ok.length})`);
  for (const row of report.ok) {
    lines.push(`  [${row.category}] ${row.ref} → ${row.slug}`);
  }
  lines.push(`\n✗ Manquants requis (${report.missing.length})`);
  for (const row of report.missing) {
    lines.push(`  [${row.category}] ${row.ref} → ${row.slug}`);
  }
  if (report.optionalMissing.length) {
    lines.push(`\n○ Optionnels absents (${report.optionalMissing.length})`);
    for (const row of report.optionalMissing) {
      lines.push(`  [${row.category}] ${row.ref} → ${row.slug}`);
    }
  }
  if (report.suspectRecitKeys?.length) {
    lines.push(
      `\n⚠ Clés récit suspectes — typo probable, invisibles en jeu (${report.suspectRecitKeys.length})`,
    );
    for (const key of report.suspectRecitKeys) {
      lines.push(`  ${key}`);
    }
  }
  lines.push(`\n? Présents sans lien code auto (${report.unwired.length}) — par préfixe:`);
  lines.push(`  ${JSON.stringify(report.byPrefix)}`);
  lines.push('\nSlots audio manifeste:');
  for (const [slot, key] of Object.entries(report.audioSlots)) {
    lines.push(`  ${slot}: ${key || '(vide)'}`);
  }
  lines.push('');
  return lines.join('\n');
}

module.exports = {
  FEUILLET_CODES,
  INTRO_IMAGE_KEYS,
  TABLE_DE_JEU_IMAGE_KEYS,
  loadKeysIndexFromFile,
  auditGlMediaKeys,
  formatAuditReport,
  isAudioRelativePath,
  isImageRelativePath,
};
