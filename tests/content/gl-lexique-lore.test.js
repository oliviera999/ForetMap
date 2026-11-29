'use strict';

/**
 * Lexique du voyage (`gl_lore_glossary_terms`) — étape CI « Contenu pédagogique ».
 *
 * Chantier G&L « décisions », lot contenu-5, étape 5.2 (décision QV5 du 24/11/2026 : le lexique
 * a été réécrit dans les garde-fous, en prod). Pour chaque fiche active hors tiers `secret`, sur
 * `terme`, `definition_courte` et `definition_complete` (ce qu'un élève lit) :
 * - aucun mot de la liste ci-dessous (minuscules, sans accents, mots entiers) ;
 * - aucun « Selene » sans accent (sensible aux accents et à la casse) ; aucun « +1 » ;
 * - une fiche de portée numérique N (ou `tous`, `0`) ne nomme pas un visage dont le monde vient
 *   après N : la Grise (2), le Silence (3), le Détricotage (4), l'Effacement (4) — sauf la fiche
 *   du visage elle-même. Une portée non numérique (`fin`, `MJ`) n'est lue que du prof.
 *
 * Le lexique ne vit qu'en base : sauté sans fiche active. Le dépôt ne porte pas la réécriture du
 * 24/11 (le tableur `data/gl/glossaire-lore-gnomes-et-licornes.xlsx` garde les textes d'avant) :
 * une base importée du tableur est sautée, témoin `LR0003` (« l'Effacement ») de portée `5`
 * dans le tableur, `4` en prod. Un échec sur une base à jour est un écart nouveau : il se
 * rapporte, il ne se corrige pas ici.
 */

require('../helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../database');

const MOTS_INTERDITS = [
  'sud',
  'derriere',
  'tiede',
  'tiedeur',
  'lies',
  'legs',
  'grondement',
  'chute',
  'terrasser',
  'eclat de verre',
  'retournement',
  "c'est nous",
  'kra',
  'kraa',
];

/** Visages : nom affiché, motif (casse exacte, mot entier), monde où il apparaît. */
const VISAGES = [
  ['la Grise', /(?<!\p{L})Grise(?!\p{L})/u, 2],
  ['le Silence', /(?<!\p{L})Silence(?!\p{L})/u, 3],
  ['le Détricotage', /(?<!\p{L})Détricotage(?!\p{L})/u, 4],
  ["l'Effacement", /(?<!\p{L})Effacement(?!\p{L})/u, 4],
];

const CHAMPS = ['terme', 'definition_courte', 'definition_complete'];

/** Minuscules, sans accents, apostrophes droites. */
function plier(texte) {
  return String(texte || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’ʼ]/g, "'")
    .toLowerCase();
}

function contientMot(textePlie, mot) {
  const echappe = mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![a-z0-9])${echappe}(?![a-z0-9])`).test(textePlie);
}

/** Monde de lecture d'une portée : nombre (`tous`/`0`/vide → 1), `null` si non numérique. */
function mondeDeLecture(scope) {
  const s = String(scope || '')
    .trim()
    .toLowerCase();
  if (!s || s === 'tous' || s === '0') return 1;
  return /^\d+$/.test(s) ? Number(s) : null;
}

test('base : le lexique lu par les élèves respecte les garde-fous', async (t) => {
  await db.initSchema();
  const fiches = await db.queryAll(
    `SELECT lore_code, terme, definition_courte, definition_complete, chapitre_scope, niveau
       FROM gl_lore_glossary_terms
      WHERE statut = 'actif' AND niveau <> 'secret'
      ORDER BY lore_code ASC`,
  );
  if (!fiches.length) {
    t.skip('Lexique absent : base sans corpus');
    return;
  }
  const temoin = await db.queryOne(
    "SELECT chapitre_scope FROM gl_lore_glossary_terms WHERE lore_code = 'LR0003' LIMIT 1",
  );
  if (temoin && String(temoin.chapitre_scope).trim() === '5') {
    t.skip('base importée du tableur, sans la réécriture du 24/11');
    return;
  }

  const ecarts = [];
  for (const fiche of fiches) {
    const monde = mondeDeLecture(fiche.chapitre_scope);
    for (const champ of CHAMPS) {
      const brut = String(fiche[champ] || '');
      if (!brut) continue;
      const plie = plier(brut);
      for (const mot of MOTS_INTERDITS) {
        if (contientMot(plie, mot)) ecarts.push(`${fiche.lore_code} · ${champ} · « ${mot} »`);
      }
      if (/(?<!\p{L})Selene(?!\p{L})/u.test(brut)) {
        ecarts.push(`${fiche.lore_code} · ${champ} · « Selene » sans accent`);
      }
      if (brut.includes('+1')) ecarts.push(`${fiche.lore_code} · ${champ} · « +1 »`);
      if (monde == null) continue;
      for (const [nom, motif, mondeVisage] of VISAGES) {
        if (mondeVisage <= monde) continue;
        if (motif.test(String(fiche.terme || ''))) continue; // la fiche du visage elle-même
        if (motif.test(brut)) {
          ecarts.push(
            `${fiche.lore_code} · ${champ} · « ${nom} » (monde ${mondeVisage}) dans une fiche de portée « ${fiche.chapitre_scope} »`,
          );
        }
      }
    }
  }
  assert.deepEqual(ecarts, [], `Fiches du lexique à relire :\n${ecarts.join('\n')}`);
});
