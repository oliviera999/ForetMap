/**
 * Chantier « recette », lot tablette-5 (DEC-128) — les guillemets ne restent plus seuls en bout
 * de ligne (« La réponse se trouve dans la fiche « Arganier ⏎ ». ») : une espace insécable
 * (U+00A0) après « et avant ». Fonction de présentation partagée, appliquée au rendu des
 * retours, des pistes et des pages ; les catalogues ne sont pas réécrits.
 */

/** L'espace insécable posée à l'intérieur des guillemets. */
export const ESPACE_INSECABLE = ' ';

/** Espaces ordinaires ou insécables (fine comprise) collées aux guillemets, sans saut de ligne. */
const APRES_OUVRANT = /«[ \t  ]*/g;
const AVANT_FERMANT = /[ \t  ]*»/g;

/**
 * Le texte, avec une espace insécable après chaque « et avant chaque ». Un texte vide ou absent
 * est rendu tel quel.
 * @template T
 * @param {T} texte
 * @returns {T|string}
 */
export function guillemetsInsecables(texte) {
  if (texte == null || texte === '') return texte;
  return String(texte)
    .replace(APRES_OUVRANT, `«${ESPACE_INSECABLE}`)
    .replace(AVANT_FERMANT, `${ESPACE_INSECABLE}»`);
}
