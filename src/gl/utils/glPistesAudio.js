/**
 * Ce qu'il faut savoir d'une piste pour bien la jouer : son niveau, et où commence et finit le son.
 *
 * Mesures du 28/12/2026 sur les fichiers de la médiathèque (`ffmpeg` : `ebur128` pour le niveau
 * intégré, `silencedetect` à −50 dB pour les silences). La provenance et la licence de chaque
 * piste vivent dans `data/gl/audio-pack/PISTES.json` ; le test `tests/gl-pistes-audio.test.js`
 * vérifie que toute piste jouée est mesurée et déclarée.
 *
 * Une piste remplacée dans la médiathèque se remesure ici. Une clé inconnue joue quand même, au
 * gain habituel, du début à la fin du fichier.
 */

/** Niveau de sortie visé pour la musique (LUFS) : un fond, sous les sons du tour. */
export const GL_MUSIQUE_NIVEAU_LUFS = -20;
/** Gain d'une piste jamais mesurée. */
export const GL_PISTE_GAIN_DEFAUT = 0.4;

/** Clé de la médiathèque → niveau (LUFS), début et fin du son (secondes). */
const MESURES = Object.freeze({
  desert: { lufs: -11.9, debut: 0, fin: 477.02 },
  'desert (2)': { lufs: -13.0, debut: 0, fin: 480.0 },
  'desert froid': { lufs: -13.7, debut: 0, fin: 336.93 },
  'foret caducifolie': { lufs: -13.0, debut: 0.4, fin: 233.85 },
  'foret caducifolie (2)': { lufs: -13.5, debut: 0, fin: 277.94 },
  jungle: { lufs: -12.6, debut: 1.83, fin: 453.02 },
  'jungle (1)': { lufs: -13.4, debut: 0, fin: 171.86 },
  landes: { lufs: -12.9, debut: 0, fin: 246.08 },
  'landes (2)': { lufs: -13.3, debut: 0, fin: 364.29 },
  'mediterranee (1)': { lufs: -14.1, debut: 0.59, fin: 193.36 },
  'mediterranee (2)': { lufs: -15.6, debut: 0, fin: 292.43 },
  savane: { lufs: -14.3, debut: 0.82, fin: 452.14 },
  'savane (1)': { lufs: -13.9, debut: 0, fin: 360.89 },
  taiga: { lufs: -13.7, debut: 0, fin: 432.88 },
  'taiga (2)': { lufs: -13.4, debut: 0, fin: 480.0 },
  'toundra jour': { lufs: -13.6, debut: 0, fin: 199.73 },
  'toundra jour (2)': { lufs: -13.4, debut: 0, fin: 125.63 },
  'toundra nuit': { lufs: -12.7, debut: 0, fin: 336.11 },
  'toundra nuit (2)': { lufs: -13.6, debut: 0.45, fin: 331.65 },
});

/** Clé du pack `GL_plateau-*` → clé de la médiathèque (le même fichier sous son autre nom). */
const MEME_FICHIER = Object.freeze({
  'plateau-1_jungle': 'jungle',
  'plateau-1_desert-chaud': 'desert',
  'plateau-2_savane': 'savane',
  'plateau-2_mediterranee': 'mediterranee (2)',
  'plateau-3_landes': 'landes',
  'plateau-4_foret-caducifoliee': 'foret caducifolie',
  'plateau-4_desert-froid': 'desert froid',
  'plateau-5_taiga': 'taiga',
  'plateau-5_toundra-jour': 'toundra jour',
  'plateau-5_toundra-nuit': 'toundra nuit',
});

/** Les mesures d'une piste, ou `null`. */
export function mesuresDeLaPiste(cle) {
  return MESURES[cle] || MESURES[MEME_FICHIER[cle]] || null;
}

/**
 * Comment jouer une piste : `gain` (0 à 1) qui l'amène au niveau visé, `debut` et `fin` du son en
 * secondes (`fin: null` : la durée du fichier).
 */
export function lectureDeLaPiste(cle) {
  const m = mesuresDeLaPiste(cle);
  if (!m) return { gain: GL_PISTE_GAIN_DEFAUT, debut: 0, fin: null };
  return {
    gain: Math.min(1, 10 ** ((GL_MUSIQUE_NIVEAU_LUFS - m.lufs) / 20)),
    debut: m.debut,
    fin: m.fin,
  };
}
