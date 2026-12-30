/**
 * Le texte avec une majuscule en tête : les effets des sorts (`effetCourt`) s'écrivent en minuscule
 * dans le catalogue, parce que le journal les dit après deux-points ; seuls sur leur ligne, ils
 * commencent une phrase. Un texte vide ou absent est rendu tel quel.
 * @template T
 * @param {T} texte
 * @returns {T|string}
 */
export function majusculeInitiale(texte) {
  if (texte == null || texte === '') return texte;
  const t = String(texte).trimStart();
  return t.charAt(0).toLocaleUpperCase('fr') + t.slice(1);
}
