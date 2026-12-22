/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glPagePhrasesCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Les phrases d'une page de Sélène (chantier « pages », lot partage-1, DEC-168) : « Garde une
 * phrase ». Ce cœur PUR découpe le texte d'une page ; l'écran en fait des boutons, le serveur
 * retrouve par le même calcul la phrase d'un index. Miroir CJS `lib/shared/glPagePhrasesCore.js`,
 * régénéré par `npm run sync:shared-cores`.
 *
 * Règles :
 * - une phrase finit sur `.`, `!`, `?` ou `…` (et ce qui les ferme : `»`, `)`, `]`, `*`), suivi
 *   d'une espace puis d'une majuscule, d'un chiffre ou d'un signe ouvrant ;
 * - rien ne coupe dans des guillemets, une parenthèse, un crochet ou une mise en italique ;
 * - pas de coupe après une abréviation (« M. », une initiale) ou un numéro de liste, ni devant un
 *   tiret de dialogue ;
 * - un paragraphe finit toujours sa phrase ;
 * - un morceau sans mot (« *** ») rejoint sa voisine ;
 * - une page de deux phrases ou moins reste entière.
 *
 * **La somme des `brut` redonne le texte, au signe près** : espaces et sauts de paragraphe sont
 * gardés à la fin de la phrase qu'ils suivent. L'écran peut donc remettre la page en forme.
 */

/** Au-dessous, la page ne se découpe pas : elle se garde d'un bloc. */
const PHRASES_MIN = 3;

const FIN = /[.!?…]/;
const FERMANTS = new Set(['»', '”', ')', ']', '*', '_', '"', '’']);
const ESPACE = /\s/;
const DEBUT_DE_PHRASE = /[\p{Lu}\p{N}«“"([*_…]/u;
const MOT = /[\p{L}\p{N}]/u;
/** Le mot qui précède le point : abréviation, ou une seule majuscule (initiale). */
const ABREVIATION =
  /(?:^|[^\p{L}\p{N}])(?:M|MM|Mme|Mlle|Dr|Pr|Mgr|St|Ste|cf|env|av|apr|p|[\p{Lu}])$/u;
const NUMERO_DE_LISTE = /^\s*\d+$/;

/** Paragraphes, chacun avec les lignes vides qui le suivent (la somme redonne le texte). */
function paragraphesBruts(texte) {
  return texte.match(/[\s\S]+?(?:\n[^\S\n]*\n\s*|$)/g) || [];
}

function etoilesImpaires(s) {
  return (s.match(/\*/g) || []).length % 2 === 1;
}

/** Découpe un paragraphe en morceaux bruts. */
function morceauxDuParagraphe(p) {
  const morceaux = [];
  let debut = 0;
  const pile = [];
  let italique = false;
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === '*') {
      while (p[i + 1] === '*') i += 1;
      italique = !italique;
      continue;
    }
    if (c === '«' || c === '(' || c === '[' || c === '“') pile.push(c);
    else if (c === '»' || c === ')' || c === ']' || c === '”') pile.pop();
    if (!FIN.test(c)) continue;
    // « M. », une initiale, ou le numéro d'une liste (« 1. ») ne finissent pas une phrase.
    const avant = p.slice(debut, i);
    if (c === '.' && (ABREVIATION.test(avant) || NUMERO_DE_LISTE.test(avant))) continue;
    // Ce qui ferme la phrase : autres points, guillemet (l'espace d'avant « » » comprise)…
    let j = i + 1;
    for (;;) {
      if (j < p.length && (FIN.test(p[j]) || FERMANTS.has(p[j]))) j += 1;
      else if (ESPACE.test(p[j] || '') && (p[j + 1] === '»' || p[j + 1] === '”')) j += 2;
      else break;
    }
    for (let k = i + 1; k < j; k += 1) {
      if (p[k] === '*') {
        while (p[k + 1] === '*' && k + 1 < j) k += 1;
        italique = !italique;
      } else if (p[k] === '»' || p[k] === ')' || p[k] === ']' || p[k] === '”') pile.pop();
    }
    i = j - 1;
    if (pile.length || italique) continue;
    let suite = j;
    while (suite < p.length && ESPACE.test(p[suite])) suite += 1;
    if (suite === j || suite >= p.length || !DEBUT_DE_PHRASE.test(p[suite])) continue;
    morceaux.push(p.slice(debut, suite));
    debut = suite;
    i = suite - 1;
  }
  if (debut < p.length) morceaux.push(p.slice(debut));
  return morceaux;
}

/**
 * @param {string|null|undefined} texte `texte` ou `texteAccessible` d'une page
 * @returns {Array<{ index: number, texte: string, brut: string, paragraphe: number }>} `texte` :
 *   la phrase, mise en forme comprise (Markdown) ; `brut` : la même avec ses espaces ;
 *   `paragraphe` : rang du paragraphe où elle commence
 */
function decouperEnPhrases(texte) {
  const source = typeof texte === 'string' ? texte : '';
  if (!MOT.test(source)) return [];
  const phrases = [];
  let reste = '';
  let paragrapheDuReste = 0;
  paragraphesBruts(source).forEach((p, paragraphe) => {
    for (const morceau of morceauxDuParagraphe(p)) {
      if (!reste) paragrapheDuReste = paragraphe;
      reste += morceau;
      // Sans mot, ou une étoile sans sa jumelle : la phrase continue.
      if (!MOT.test(reste) || etoilesImpaires(reste)) continue;
      phrases.push({ brut: reste, paragraphe: paragrapheDuReste });
      reste = '';
    }
  });
  if (reste) {
    const derniere = phrases[phrases.length - 1];
    if (derniere) derniere.brut += reste;
    else phrases.push({ brut: reste, paragraphe: 0 });
  }
  const gardees = phrases.length < PHRASES_MIN ? [{ brut: source, paragraphe: 0 }] : phrases;
  return gardees.map((f, index) => ({
    index,
    texte: f.brut.trim(),
    brut: f.brut,
    paragraphe: f.paragraphe,
  }));
}

/** La phrase d'un index, ou `null` (index hors de la page, page vide). */
function phraseDeLaPage(texte, index) {
  if (!Number.isInteger(index) || index < 0) return null;
  return decouperEnPhrases(texte)[index]?.texte || null;
}

module.exports = {
  PHRASES_MIN,
  decouperEnPhrases,
  phraseDeLaPage,
};
