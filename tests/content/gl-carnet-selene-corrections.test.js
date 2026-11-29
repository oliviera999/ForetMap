'use strict';

/**
 * Corrections du carnet de Sélène (`data/gl/carnet/corrections-carnet-selene-2026-11-24.json`) —
 * étape CI « Contenu pédagogique ».
 *
 * Le fichier fait foi : la migration `gl_copiste_carnet` est générée depuis lui (60 remplacements,
 * l'accent de « Sélène », 128 incipits, 2 pages éteintes, 42 questions de lore réécrites et 49
 * éteintes). Ce test relit ce que le fichier **écrit** (`nouveau`, incipits, questions) contre les
 * garde-fous du carnet.
 *
 * Le filtre commun `findForbiddenString` ne s'applique pas aux pages de Sélène : elles disent
 * « corbeau », nom commun, et c'est voulu (décision 21). Un texte ne se corrige pas pour faire
 * passer ce test : un échec se remonte.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..', '..');
const NOM = 'corrections-carnet-selene-2026-11-24.json';
const FICHIER = path.join(ROOT, 'data', 'gl', 'carnet', NOM);
const SOURCE = path.join(ROOT, 'docs', 'prompts', 'gl-decisions', 'sources', NOM);
const SNAPSHOT = path.join(ROOT, 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json');
const CORR = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));

const VERBES_AGENT = [
  'rôde',
  'ronge',
  'attaque',
  'chasse',
  'tue',
  'prend',
  'pris',
  'mord',
  'voudrait',
  'aime',
  'parie',
  'ruse',
];
const AGENT_RE = new RegExp(
  `(?:Souffle|Grise|Silence|Détricotage|Effacement)[\\s\\S]{0,40}?(?<!\\p{L})(?:${VERBES_AGENT.join('|')})`,
  'u',
);
const INTERDITS = [
  ['cri de l’oiseau', /kr(?:â|aa)/iu],
  ['« Selene » sans accent', /Selene/u],
  ['« cœurs »', /cœurs/u],
  ['« du sud »', /du sud/u],
  ['« monstre »', /monstre/iu],
  ['point médian', /·/u],
  ['guillemet droit', /"/u],
];

/** Tout ce que le fichier écrit en base : [repère, texte]. */
function textesEcrits() {
  const out = [];
  CORR.remplacements.forEach((r, i) => {
    out.push([`${r.code} (${r.champ}, remplacement ${i + 1})`, r.nouveau]);
  });
  for (const [code, texte] of Object.entries(CORR.incipits)) out.push([`${code} (incipit)`, texte]);
  for (const [code, texte] of Object.entries(CORR.questions_lore.reecrire)) {
    out.push([`${code} (question)`, texte]);
  }
  return out;
}
const extrait = (texte, m) =>
  `« …${texte.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20)}… »`;
const aucun = (liste, quoi) => assert.deepEqual(liste, [], `${quoi} :\n  ${liste.join('\n  ')}`);

test('corrections du carnet : forme et comptes du fichier', () => {
  assert.equal(CORR.format, 'corrections-carnet-selene v1');
  assert.equal(CORR.remplacements.length, 60, 'remplacements');
  const parChamp = {};
  for (const r of CORR.remplacements) parChamp[r.champ] = (parChamp[r.champ] || 0) + 1;
  assert.deepEqual(parChamp, { texte: 53, texte_accessible: 7 });
  assert.deepEqual(CORR.accent.de, 'Selene');
  assert.deepEqual(CORR.accent.vers, 'Sélène');
  assert.equal(Object.keys(CORR.incipits).length, 128, 'incipits');
  assert.deepEqual(
    CORR.feuillets_inactifs.map((f) => f.code),
    ['ep-I-13', 'rep-II-05'],
  );
  assert.equal(Object.keys(CORR.questions_lore.reecrire).length, 42, 'questions réécrites');
  assert.deepEqual(
    CORR.questions_lore.inactiver.map((g) => g.codes.length),
    [23, 1, 25],
    'questions éteintes, par motif',
  );
  for (const g of CORR.questions_lore.inactiver) {
    assert.ok(g.motif && g.motif.trim(), 'un motif par groupe de questions éteintes');
  }
});

test('corrections du carnet : une question est réécrite ou éteinte, jamais les deux', () => {
  const eteintes = CORR.questions_lore.inactiver.flatMap((g) => g.codes);
  assert.equal(new Set(eteintes).size, eteintes.length, 'un code éteint est en double');
  const reecrites = new Set(Object.keys(CORR.questions_lore.reecrire));
  aucun(
    eteintes.filter((c) => reecrites.has(c)),
    'questions à la fois réécrites et éteintes',
  );
  for (const code of [...eteintes, ...reecrites]) {
    assert.match(code, /^LQCM\d{4}$/, `${code} : code de question inattendu`);
  }
});

test('corrections du carnet : aucun mot écarté dans ce que le fichier écrit', () => {
  const manques = [];
  for (const [repere, texte] of textesEcrits()) {
    for (const [nom, re] of INTERDITS) {
      const m = re.exec(texte);
      if (m) manques.push(`${repere} : ${nom} ${extrait(texte, m)}`);
    }
  }
  aucun(manques, 'mot écarté');
});

test('corrections du carnet : ni le Souffle ni un visage ne sont des agents', () => {
  const manques = [];
  for (const [repere, texte] of textesEcrits()) {
    const m = AGENT_RE.exec(texte);
    if (m) manques.push(`${repere} : ${extrait(texte, m)}`);
  }
  aucun(manques, 'Souffle ou visage suivi d’un verbe d’agent');
});

test('corrections du carnet : incipits courts, sans astérisque, guillemets fermés', () => {
  const manques = [];
  for (const [code, texte] of Object.entries(CORR.incipits)) {
    if ([...texte].length > 125) manques.push(`${code} : ${[...texte].length} caractères`);
    if (texte.includes('*')) manques.push(`${code} : astérisque`);
    if (/ {2}/.test(texte)) manques.push(`${code} : deux espaces de suite`);
    if (texte !== texte.trim()) manques.push(`${code} : espace en bord de texte`);
    const ouvrants = (texte.match(/«/g) || []).length;
    const fermants = (texte.match(/»/g) || []).length;
    if (ouvrants !== fermants) manques.push(`${code} : ${ouvrants} « pour ${fermants} »`);
  }
  aucun(manques, 'incipit');
});

test('corrections du carnet : les questions réécrites gardent la forme « s’ouvre ainsi »', () => {
  const manques = [];
  for (const [code, question] of Object.entries(CORR.questions_lore.reecrire)) {
    if (!/^Quel feuillet du carnet de Sélène s'ouvre ainsi : « .+ » \?$/su.test(question)) {
      manques.push(`${code} : ${question}`);
    }
  }
  aucun(manques, 'question hors gabarit');
});

test('corrections du carnet : chaque remplacement change quelque chose, sur une page connue', () => {
  const pages = fs.existsSync(SNAPSHOT)
    ? JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).tables.gl_lore_feuillets
    : null;
  const iCode = pages ? pages.columns.indexOf('feuillet_code') : -1;
  const connus = pages ? new Set(pages.rows.map((l) => String(l[iCode]))) : null;
  const manques = [];
  CORR.remplacements.forEach((r, i) => {
    const repere = `${r.code} (${r.champ}, remplacement ${i + 1})`;
    if (r.ancien === r.nouveau) manques.push(`${repere} : ancien et nouveau identiques`);
    if (!r.ancien) manques.push(`${repere} : ancien texte vide`);
    if (!['texte', 'texte_accessible'].includes(r.champ)) manques.push(`${repere} : champ`);
    if (typeof r.toutes !== 'boolean') manques.push(`${repere} : « toutes » attendu`);
    if (connus && !connus.has(r.code)) manques.push(`${repere} : page absente de l’instantané`);
  });
  if (connus) {
    for (const code of Object.keys(CORR.incipits)) {
      if (!connus.has(code)) manques.push(`${code} (incipit) : page absente de l’instantané`);
    }
  }
  aucun(manques, 'remplacement');
});

test('corrections du carnet : la migration porte chaque texte du fichier', () => {
  const dir = path.join(ROOT, 'migrations');
  const nom = fs.readdirSync(dir).find((f) => /^\d{3}_gl_copiste_carnet\.sql$/.test(f));
  assert.ok(nom, 'migration gl_copiste_carnet introuvable');
  const sql = fs.readFileSync(path.join(dir, nom), 'utf8');
  const litteral = (s) => `'${s.replace(/'/g, "''")}'`;
  const manques = [];
  CORR.remplacements.forEach((r, i) => {
    const attendu = `REPLACE(${r.champ}, ${litteral(r.ancien)}, ${litteral(r.nouveau)})`;
    if (!sql.includes(attendu)) manques.push(`${r.code} (${r.champ}, remplacement ${i + 1})`);
  });
  // Le mot de la boîte vit dans son bloc `-- message-boite`, qu'Oliv peut faire retirer.
  const blocBoite = /^-- message-boite$/m.test(sql);
  for (const [code, texte] of Object.entries(CORR.incipits)) {
    if (code === 'message-boite' && !blocBoite) continue;
    if (
      !sql.includes(`SET incipit = ${litteral(texte)}\n WHERE feuillet_code = ${litteral(code)}`)
    ) {
      manques.push(`${code} (incipit)`);
    }
  }
  for (const [code, question] of Object.entries(CORR.questions_lore.reecrire)) {
    const attendu = `SET question = ${litteral(question)}\n WHERE question_code = ${litteral(code)}`;
    if (!sql.includes(attendu)) manques.push(`${code} (question)`);
  }
  for (const g of CORR.questions_lore.inactiver) {
    if (!sql.includes(litteral(`[24/11 C1 ter] ${g.motif}`))) manques.push(`motif : ${g.motif}`);
    for (const code of g.codes) {
      if (sql.split(litteral(code)).length - 1 < 2) manques.push(`${code} (question éteinte)`);
    }
  }
  aucun(manques, 'texte du fichier absent de la migration (la régénérer depuis le fichier)');
});

test('corrections du carnet : le fichier du dépôt est celui du chantier, octet pour octet', (t) => {
  if (!fs.existsSync(SOURCE)) {
    t.skip('sources du chantier retirées du dépôt');
    return;
  }
  assert.ok(
    fs.readFileSync(FICHIER).equals(fs.readFileSync(SOURCE)),
    `data/gl/carnet/${NOM} diffère de docs/prompts/gl-decisions/sources/${NOM}`,
  );
});
