/**
 * Un emoji par groupe d'espèces de G&L (`gl_species.groupe`), pour les écrans qui montrent une
 * espèce sans sa photo (réseau trophique). Table pure : un groupe nouveau en base y ajoute sa ligne
 * (contrôle : `tests/content/gl-groupes-emoji.test.js`). La casse et le pluriel ne comptent pas :
 * le fichier d'import des espèces écrit « mammifère », la base « Mammifères ».
 */
export const EMOJI_PAR_GROUPE = Object.freeze({
  Mammifères: '🐾',
  Oiseaux: '🐦',
  Reptiles: '🦎',
  Amphibiens: '🐸',
  Poissons: '🐟',
  Insectes: '🐞',
  Arachnides: '🕷️',
  // Groupe du fichier d'import (scorpions, tique, crabe) ; la base distingue arachnides et crustacés.
  Arthropodes: '🕷️',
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

/** « Arbustes nains » et « arbuste nain » donnent la même clé. */
const cleDuGroupe = (groupe) =>
  String(groupe || '')
    .trim()
    .toLocaleLowerCase('fr')
    .replace(/(s|(?<=eau)x)(?=\s|$)/g, '');

const PAR_CLE = new Map(
  Object.entries(EMOJI_PAR_GROUPE).map(([groupe, emoji]) => [cleDuGroupe(groupe), emoji]),
);

/** L'emoji d'un groupe, ou une chaîne vide pour un groupe inconnu (l'écran garde son repli). */
export function emojiDuGroupe(groupe) {
  return PAR_CLE.get(cleDuGroupe(groupe)) || '';
}
