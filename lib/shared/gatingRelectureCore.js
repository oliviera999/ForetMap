/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/gatingRelectureCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * ForetMap, après une erreur au contrôle de compréhension : que relire en attendant de
 * réessayer, avec le mot accordé à la ressource. Noyau pur, lu par l'écran et par les messages
 * du serveur (miroir `lib/shared/gatingRelectureCore.js`). G&L a ses propres phrases.
 */

/** Par type de ressource : quoi relire, avec ou sans titre, et où chercher la réponse. */
const MOTS = Object.freeze({
  plant: { relis: 'Relis la fiche', avecTitre: 'Relis la fiche', ou: 'sur la fiche' },
  tutorial: { relis: 'Relis le tutoriel', avecTitre: 'Relis le tutoriel', ou: 'dans le tutoriel' },
  glossary: {
    relis: 'Relis la définition',
    avecTitre: 'Relis la définition de',
    ou: 'dans la définition',
  },
});
const MOTS_PAR_DEFAUT = Object.freeze({
  relis: 'Relis ce contenu',
  avecTitre: 'Relis',
  ou: 'dans ce que tu viens de lire',
});

function motsDe(resourceType) {
  const type = String(resourceType || '');
  return Object.hasOwn(MOTS, type) ? MOTS[type] : MOTS_PAR_DEFAUT;
}

/** « Relis la fiche », « Relis le tutoriel « Compost » », « Relis la définition de « Humus » ». */
function consigneRelecture(resourceType, titre = '') {
  const mots = motsDe(resourceType);
  return titre ? `${mots.avecTitre} « ${titre} »` : mots.relis;
}

/** « sur la fiche », « dans le tutoriel », « dans la définition ». */
function lieuDeLaReponse(resourceType) {
  return motsDe(resourceType).ou;
}

/** Avec une tolérance, il a fallu plusieurs erreurs : le dire (`''` pour une seule). */
function phraseReponsesARevoir(wrongAttempts) {
  const n = Math.max(0, Math.trunc(Number(wrongAttempts) || 0));
  return n > 1 ? `${n} réponses étaient à revoir. ` : '';
}

module.exports = {
  consigneRelecture,
  lieuDeLaReponse,
  phraseReponsesARevoir,
};
