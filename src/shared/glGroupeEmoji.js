/**
 * Un emoji par groupe d'espèces de G&L (`gl_species.groupe`), pour les écrans qui montrent une
 * espèce sans sa photo (réseau trophique). Table pure : un groupe nouveau en base y ajoute sa ligne
 * (contrôle : `tests/content/gl-groupes-emoji.test.js`).
 */
export const EMOJI_PAR_GROUPE = Object.freeze({
  Mammifères: '🐾',
  Oiseaux: '🐦',
  Reptiles: '🦎',
  Amphibiens: '🐸',
  Poissons: '🐟',
  Insectes: '🐞',
  Arachnides: '🕷️',
  Crustacés: '🦀',
  Mollusques: '🐌',
  Annélides: '🪱',
  Arbres: '🌳',
  Arbustes: '🌿',
  'Arbustes nains': '🌿',
  Herbacées: '🌼',
  'Plantes carnivores': '🌼',
  Graminées: '🌾',
  Mousses: '🍃',
  Fougères: '🍃',
  Lianes: '🍃',
  Lichens: '🍄',
  Champignons: '🍄',
});

/** L'emoji d'un groupe, ou une chaîne vide pour un groupe inconnu (l'écran garde son repli). */
export function emojiDuGroupe(groupe) {
  const cle = String(groupe || '').trim();
  return Object.hasOwn(EMOJI_PAR_GROUPE, cle) ? EMOJI_PAR_GROUPE[cle] : '';
}
