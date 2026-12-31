/**
 * Comparer un choix lu en base à celui que l'écran affiche.
 *
 * L'écran passe chaque texte par `typographieInsecable` (`src/gl/utils/glGuillemets.js`) : une espace
 * insécable dans les guillemets et devant « : ; ! ? ». La base garde le texte brut. Comparés tels
 * quels, un même choix est « introuvable » dès qu'il porte un de ces signes : le parcours touche
 * alors la mauvaise ligne, ou prend la bonne réponse pour une autre, selon la question tirée.
 */

/** Le texte sans différence d'espaces (ordinaire, insécable, fine), guillemets compris. */
function sansTypographie(texte) {
  return String(texte ?? '')
    .replace(/«\s*/g, '« ')
    .replace(/\s*»/g, ' »')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vrai si les deux textes sont le même choix. */
function memeChoix(a, b) {
  return sansTypographie(a) === sansTypographie(b);
}

/**
 * Le texte **affiché** du choix `attendu` (tel que le lisent `getByRole` et `innerText`).
 * @param {string[]} affiches les textes relevés à l'écran, dans l'ordre
 * @param {string} attendu le texte lu en base
 * @returns {{ rang: number, texte: string }}
 */
function choixAffiche(affiches, attendu) {
  const rang = affiches.findIndex((t) => memeChoix(t, attendu));
  if (rang < 0) {
    throw new Error(`Choix « ${attendu} » absent de l'écran : ${JSON.stringify(affiches)}`);
  }
  return { rang, texte: affiches[rang] };
}

module.exports = { sansTypographie, memeChoix, choixAffiche };
