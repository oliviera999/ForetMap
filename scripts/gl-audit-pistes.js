#!/usr/bin/env node
'use strict';

/**
 * Gnomes & Licornes « Tenir à deux » — les pistes mènent-elles à la réponse ? (M22, recette du
 * 15/12/2026, lot `pistes-1`)
 *
 * Après un « Pas encore » à la question fixe d'une zone de chasse, l'écran dit « La réponse se
 * trouve dans la fiche … » (ou « au mot … du glossaire »). Ce script rejoue **exactement** le
 * choix de cette cible (`pisteDeReponse`, `lib/glChasse.js` : glossaire d'abord, puis fiches,
 * une ressource qui nomme la réponse est sautée), puis compare la bonne réponse au texte de la
 * cible (`evaluerReponse`, `lib/glReponsesSurSite.js`).
 *
 * Verdict automatique : `non` quand presque aucun mot utile de la réponse n'est dans la cible,
 * `à voir` sinon. Il n'y a jamais de `oui` automatique : « oui » demande que l'**idée** de la
 * bonne réponse soit dans la cible, pas seulement un mot ; c'est une relecture humaine.
 *
 * **Lecture seule** : aucune écriture.
 *
 * Usage :
 *   node scripts/gl-audit-pistes.js                         # base de l'environnement (DB_NAME)
 *   DB_NAME=foretmap_sim node scripts/gl-audit-pistes.js    # corpus du banc
 *   node scripts/gl-audit-pistes.js --depuis extrait.json   # extrait lu par le connecteur
 *   node scripts/gl-audit-pistes.js --format json           # JSON au lieu du tableau Markdown
 *
 * `--depuis` lit un fichier `{ zones, questions, especes, glossaire }` (lignes des tables
 * `gl_chasse_zones` — ou du catalogue `chasse-zones.json` —, `gl_qcm_questions`, `gl_species`,
 * `gl_glossary_terms`) : un extrait de la prod relu **en lecture** par le connecteur.
 */

const fs = require('node:fs');
const path = require('node:path');

const CHAMPS_FICHE = [
  'description_courte',
  'role_ecologique',
  'adaptations_cles',
  'regime_alimentaire',
  'reproduction',
  'observation_terrain',
  'anecdote',
];
const CHAMPS_TERME = ['definition_courte', 'definition_complete', 'exemple'];

function codes(raw) {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch (_) {
      v = [];
    }
  }
  return (Array.isArray(v) ? v : [])
    .map((c) =>
      String(c || '')
        .trim()
        .toUpperCase(),
    )
    .filter(Boolean);
}

/** Zone normalisée (ligne de `gl_chasse_zones` ou entrée du catalogue). */
function zoneNormalisee(z) {
  return {
    zoneKey: String(z.zone_key || z.zoneKey || ''),
    questionCode: String(z.question_code || z.questionCode || '').toUpperCase() || null,
    especes: codes(z.especes_json ?? z.especes),
    glossaire: codes(z.glossaire_json ?? z.glossaire),
    actif: z.actif == null ? true : Boolean(Number(z.actif) || z.actif === true),
  };
}

/**
 * Base en mémoire qui répond aux trois lectures de `pisteDeReponse` : la logique de la piste
 * n'est pas recopiée, elle tourne telle quelle sur l'extrait.
 */
function baseEnMemoire({ questions = [], especes = [], glossaire = [] }) {
  const parCode = (rows, cle) => new Map(rows.map((r) => [String(r[cle] || '').toUpperCase(), r]));
  const q = parCode(questions, 'question_code');
  const s = parCode(especes, 'species_code');
  const g = parCode(glossaire, 'glossary_code');
  const actif = (r) => (r && (r.statut == null || r.statut === 'actif') ? r : null);
  return {
    async queryOne(sql, params = []) {
      const code = String(params[0] || '').toUpperCase();
      if (/FROM gl_qcm_questions/.test(sql)) return q.get(code) || null;
      if (/FROM gl_glossary_terms/.test(sql)) return actif(g.get(code));
      if (/FROM gl_species/.test(sql)) return actif(s.get(code));
      return null;
    },
    async queryAll() {
      return [];
    },
    lignes: { q, s, g },
  };
}

const texteDe = (row, champs) =>
  champs
    .map((c) => row?.[c])
    .filter((t) => t != null && String(t).trim())
    .join(' — ');

/**
 * Une ligne d'audit par zone.
 * @param {{ queryOne: Function }} db
 * @param {object[]} zones
 * @param {{ texteCible: (piste) => Promise<string> }} lecteurs
 */
async function auditer(db, zones, { texteCible, question }) {
  const { pisteDeReponse, texteDeBonneReponse } = require('../lib/glChasse');
  const { evaluerReponse } = require('../lib/glReponsesSurSite');
  const lignes = [];
  for (const brute of zones) {
    const zone = zoneNormalisee(brute);
    if (!zone.actif) continue;
    const q = zone.questionCode ? await question(zone.questionCode) : null;
    const reponse = texteDeBonneReponse(q ? { ...q, reponse_texte: null } : null);
    const piste = await pisteDeReponse(db, zone);
    const texte = piste ? await texteCible(piste) : '';
    let verdict = 'non';
    let part = 0;
    let note = '';
    if (!zone.especes.length && !zone.glossaire.length) note = 'zone sans fiche ni mot';
    else if (!piste) note = 'aucune cible (toutes nomment la réponse ou sont absentes)';
    else if (!q) note = 'question introuvable';
    if (piste && q) {
      const e = evaluerReponse(reponse, [{ type: piste.type, code: piste.code, texte }]);
      part = e.part;
      verdict = e.verdict === 'introuvable' ? 'non' : 'à voir';
    }
    lignes.push({
      zone: zone.zoneKey,
      question: zone.questionCode || '',
      enonce: q?.question || '',
      reponse,
      cible: piste
        ? `${piste.type === 'glossaire' ? 'mot' : 'fiche'} « ${piste.nom} » (${piste.code})`
        : '',
      texteCible: texte,
      part,
      verdict,
      note,
    });
  }
  return lignes;
}

function lecteursBase(db) {
  return {
    question: (code) =>
      db.queryOne(
        `SELECT question_code, question, choix_a, choix_b, choix_c, choix_d, choix_e,
                reponse_correcte, reponse_texte FROM gl_qcm_questions WHERE question_code = ? LIMIT 1`,
        [code],
      ),
    async texteCible(piste) {
      if (piste.type === 'glossaire') {
        const r = await db.queryOne(
          `SELECT ${CHAMPS_TERME.join(', ')} FROM gl_glossary_terms WHERE glossary_code = ? LIMIT 1`,
          [piste.code],
        );
        return texteDe(r, CHAMPS_TERME);
      }
      const r = await db.queryOne(
        `SELECT ${CHAMPS_FICHE.join(', ')} FROM gl_species WHERE species_code = ? LIMIT 1`,
        [piste.code],
      );
      return texteDe(r, CHAMPS_FICHE);
    },
  };
}

function lecteursMemoire(base) {
  return {
    question: async (code) => base.lignes.q.get(code) || null,
    async texteCible(piste) {
      return piste.type === 'glossaire'
        ? texteDe(base.lignes.g.get(piste.code), CHAMPS_TERME)
        : texteDe(base.lignes.s.get(piste.code), CHAMPS_FICHE);
    },
  };
}

const cellule = (t) =>
  String(t ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();

function versMarkdown(lignes, { texteComplet = false } = {}) {
  const tete = [
    '| Zone | Question | Bonne réponse | Cible de la piste | Texte de la cible | Part | Verdict |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  const corps = lignes.map((l) => {
    const texte =
      texteComplet || l.texteCible.length <= 160 ? l.texteCible : `${l.texteCible.slice(0, 157)}…`;
    return `| ${[l.zone, l.question, l.reponse, l.cible || l.note, texte, l.part, l.verdict].map(cellule).join(' | ')} |`;
  });
  return `${[...tete, ...corps].join('\n')}\n`;
}

function parseArgs(argv) {
  const out = { depuis: null, format: 'markdown', complet: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--depuis') out.depuis = path.resolve(String(argv[++i] || ''));
    else if (argv[i] === '--format') out.format = argv[++i] === 'json' ? 'json' : 'markdown';
    else if (argv[i] === '--complet') out.complet = true;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let lignes;
  if (args.depuis) {
    const extrait = JSON.parse(fs.readFileSync(args.depuis, 'utf8'));
    const base = baseEnMemoire(extrait);
    lignes = await auditer(base, extrait.zones || [], lecteursMemoire(base));
  } else {
    require('dotenv').config();
    const db = require('../database');
    const zones = await db.queryAll(
      'SELECT zone_key, question_code, especes_json, glossaire_json, actif FROM gl_chasse_zones ORDER BY zone_key',
    );
    lignes = await auditer(db, zones, lecteursBase(db));
  }
  if (args.format === 'json') process.stdout.write(`${JSON.stringify(lignes, null, 2)}\n`);
  else process.stdout.write(versMarkdown(lignes, { texteComplet: args.complet }));
  const compte = lignes.reduce(
    (acc, l) => ({ ...acc, [l.verdict]: (acc[l.verdict] || 0) + 1 }),
    {},
  );
  console.error(
    `[gl-audit-pistes] ${lignes.length} zones — ${compte['à voir'] || 0} à voir, ${compte.non || 0} non`,
  );
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[gl-audit-pistes]', err?.message || err);
      process.exit(1);
    });
}

module.exports = { auditer, baseEnMemoire, lecteursMemoire, zoneNormalisee, versMarkdown };
