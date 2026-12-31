/**
 * Mascottes vivantes : ce que le plateau lit dès son premier affichage, le rythme de chaque pion et
 * les images à charger d'avance. Le moteur (`glMascottesVivantes`, `GLVieDesMascottes`) arrive
 * juste après, à la demande : rien ici ne doit l'importer (`tests/gl-shell-lazy.test.js`).
 */

/** Poids de tirage : plus il est grand, plus le geste revient. */
export const ATTENTE = { map_read: 4, idle_side: 3, idle_back: 2, play: 3, inspect: 1 };
export const ATTENTE_LONGUE = { sleep: 3 };
export const SON_TOUR = { wave: 4, inspect: 4, map_read: 2 };
export const ENSEMBLE = { wave: 6, talk: 6 };
export const PRES_DU_VOILE = { scared: 2 };
export const AU_CAMP = { campfire: 5, sleep: 3, play: 1, wave: 1 };
/** Manger : une pomme chez les gnomes, mais une étoile chez les licornes (on dirait un gain). */
export const PEUPLES = {
  gnome: { build: 3, forage: 3, eat: 1 },
  unicorn: { dance: 3, examine: 3 },
};

/** Réactions : la première image du pack gagne, en commençant par un rang tiré de l'évènement. */
export const JOIES = {
  page: ['happy_jump', 'celebrate', 'eureka'],
  reponse: ['eureka', 'happy_jump'],
  fete: ['celebrate', 'happy_jump'],
};

/** Un nombre de [0, 1[, le même pour les mêmes clés (FNV-1a, puis mélange final de MurmurHash3). */
export function tirageStable(...cles) {
  let h = 0x811c9dc5;
  const texte = cles.join('|');
  for (let i = 0; i < texte.length; i += 1) {
    h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Le rythme propre d'une mascotte : son départ dans la boucle (0 à 1) et sa vitesse (± 12 %). */
export function rythmeDeLaMascotte(graine, id) {
  return {
    phase: tirageStable(graine, id, 'phase'),
    vitesse: 0.88 + 0.24 * tirageStable(graine, id, 'vitesse'),
  };
}

/** États du moteur de déplacement et de l'arrivée sur une case (`useGLBoardMascotMotion`). */
const ETATS_DU_MOTEUR = [
  'idle',
  'walking',
  'running',
  'happy',
  'happy_jump',
  'spin',
  'inspect',
  'talk',
  'surprise',
  'celebrate',
];

/**
 * Les états qu'une mascotte d'équipe peut jouer sur le plateau : les autres (colère, tristesse,
 * coffre…) n'ont pas à être téléchargés d'avance.
 */
export function etatsDuPlateau(peuple, actions = []) {
  const etats = new Set(ETATS_DU_MOTEUR);
  for (const table of [ATTENTE, ATTENTE_LONGUE, SON_TOUR, ENSEMBLE, PRES_DU_VOILE, AU_CAMP]) {
    Object.keys(table).forEach((etat) => etats.add(etat));
  }
  Object.keys(PEUPLES[peuple] || {}).forEach((etat) => etats.add(etat));
  Object.values(JOIES)
    .flat()
    .forEach((etat) => etats.add(etat));
  (actions || []).forEach((a) => a?.state && etats.add(a.state));
  return [...etats];
}
