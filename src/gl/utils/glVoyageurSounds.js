/**
 * Sons du voyageur (audit de l'expérience joueur, § 12 → § 13) — **synthétisés** avec la
 * Web Audio API : aucun fichier audio, aucune dépendance, aucune question de licence.
 *
 * Deux interrupteurs, tous deux nécessaires pour entendre quelque chose :
 * - l'**admin** : module `voyageurSoundsEnabled` (« Sons du jeu », poussé par AppGL via
 *   `setVoyageurSoundsAllowed`) ;
 * - l'**élève** : bouton du sac, mémorisé dans `localStorage` (`gl_voyageur_sfx_muted`).
 *
 * Volume volontairement bas (une classe entière peut jouer en même temps) et sons très courts
 * (≤ 0,6 s). Rien ne joue si l'onglet est caché, sans contexte audio (jsdom, vieux navigateur),
 * ou avant un geste de l'élève : les sons suivent toujours un clic, ce qui satisfait les
 * règles d'autoplay des navigateurs.
 *
 * **Les sons du tour** (lot ecrans-11, étape 5 ; doc `docs/GL_TABLE_DE_JEU.md`, § 14) : même
 * moteur, aucun fichier. Les Gnomes sonnent bois, les Licornes sonnent verre ; l'oiseau n'a que
 * du bruit filtré (des battements d'ailes, jamais un cri, jamais une note tenue). Ils jouent au
 * tableau (volume 0,22) et sur la tablette d'équipe (0,10), jamais sur le compte d'un élève
 * (`playTourSound`), sous les deux mêmes interrupteurs. Le rattachement aux évènements du tour vit
 * dans `src/gl/utils/glTourSons.js`.
 */

export const GL_VOYAGEUR_SFX_MUTED_KEY = 'gl_voyageur_sfx_muted';
export const GL_VOYAGEUR_SFX_CHANGED_EVENT = 'gl:voyageur-sfx-changed';

const MASTER_GAIN = 0.16;

/** Volume des sons du tour par écran : la projection, la tablette d'équipe ; rien ailleurs. */
export const GL_TOUR_SONS_VOLUME = Object.freeze({ projection: 0.22, tablette: 0.1 });

/**
 * Clé `localStorage` du poste de projection : `1`, le son a été activé ici (lot ecrans-5) ; `0`,
 * il a été coupé. Rien
 * ne sonne au tableau avant ce geste. Réexportée par `MusicPlayer.jsx`.
 */
export const GL_PROJECTION_SON_KEY = 'gl_projection_son_active';

export function readProjectionSonActive() {
  try {
    return localStorage.getItem(GL_PROJECTION_SON_KEY) === '1';
  } catch (_) {
    return false;
  }
}

/** « Couper le son » a été touché sur ce poste ; « Remettre le son » le rend. */
export function readProjectionSonCoupe() {
  try {
    return localStorage.getItem(GL_PROJECTION_SON_KEY) === '0';
  } catch (_) {
    return false;
  }
}

export function writeProjectionSon(actif) {
  try {
    localStorage.setItem(GL_PROJECTION_SON_KEY, actif ? '1' : '0');
  } catch (_) {
    // Stockage refusé (navigation privée…) : le choix vaut pour cette page.
  }
}

let allowedByAdmin = true;
let audioContext = null;
/** Une seconde de bruit blanc, une fois par contexte (les ailes de l’oiseau). */
let noiseBuffer = null;

export function setVoyageurSoundsAllowed(allowed) {
  allowedByAdmin = allowed !== false;
}

export function isVoyageurSfxMuted() {
  try {
    return localStorage.getItem(GL_VOYAGEUR_SFX_MUTED_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function setVoyageurSfxMuted(muted) {
  try {
    localStorage.setItem(GL_VOYAGEUR_SFX_MUTED_KEY, muted ? '1' : '0');
  } catch (_) {
    // noop
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GL_VOYAGEUR_SFX_CHANGED_EVENT, { detail: { muted } }));
  }
}

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) {
    try {
      audioContext = new Ctor();
    } catch (_) {
      return null;
    }
  }
  if (audioContext.state === 'suspended') audioContext.resume?.().catch(() => {});
  return audioContext;
}

/**
 * Le contexte audio partagé (sons, et filtre de la musique qui pâlit). `creer: false` : le
 * contexte existant seulement, sans en créer un.
 */
export function glAudioContext({ creer = true } = {}) {
  if (!creer) return audioContext;
  return getContext();
}

/**
 * À appeler dans un geste (toucher, « Activer le son ») : crée le contexte audio et le relance.
 * Un contexte créé hors d'un geste reste suspendu ; les sons du tour arrivent sans geste.
 */
export function debloquerSons() {
  try {
    getContext();
  } catch (_) {
    // noop
  }
}

/** Oublie le contexte audio (tests). */
export function resetGlAudioContext() {
  audioContext = null;
  noiseBuffer = null;
}

/** Fréquence d'une note (`C4`, `G#5`…) — notation anglo-saxonne, la4 = 440 Hz. */
export function noteFrequency(note) {
  const match = /^([A-G])(#?)(\d)$/.exec(String(note || ''));
  if (!match) return 440;
  const semis = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[match[1]] + (match[2] ? 1 : 0);
  const octave = Number(match[3]) - 4;
  return 440 * 2 ** ((semis + octave * 12) / 12);
}

const n = (note, at, dur, type = 'triangle', gain = 1) => ({
  at,
  dur,
  freq: noteFrequency(note),
  type,
  gain,
});

/** Les sons du tour (lot ecrans-11) : `soundScore` les connaît sous ces noms. */
export const GL_TOUR_SONS = Object.freeze([
  'des',
  'bonne-reponse',
  'pas-encore',
  'oiseau-pose',
  'page-trouvee',
  'page-tenue',
  'lumiere-palier',
  'chapardeur',
  'camp',
]);

/**
 * Partitions (pures, testables) : liste de notes `{ at, dur, freq, to?, type, gain }` en
 * secondes. `to` = glissando vers cette fréquence. Une note de bruit (`noise: true`, `filtre`,
 * `q`) n'a pas de hauteur : un souffle passé dans un filtre passe-bande.
 */
export function soundScore(kind, options = {}) {
  if (GL_TOUR_SONS.includes(kind)) return tourScore(kind, options);
  switch (kind) {
    // Regard du proche : deux notes graves et boisées, comme un pas sur la mousse.
    case 'gain-proche':
      return [n('G3', 0, 0.16), n('C4', 0.09, 0.22)];
    // Regard du loin : une cloche claire qui monte.
    case 'gain-loin':
      return [n('E5', 0, 0.22, 'sine', 0.8), n('B5', 0.1, 0.32, 'sine', 0.7)];
    // Montée de niveau : arpège majeur.
    case 'level-up':
      return [n('C5', 0, 0.14), n('E5', 0.1, 0.14), n('G5', 0.2, 0.14), n('C6', 0.3, 0.28, 'sine')];
    // Sortilège lancé : un souffle qui monte.
    case 'spell':
      return [
        { at: 0, dur: 0.45, freq: 330, to: 990, type: 'sine', gain: 0.8 },
        n('E6', 0.32, 0.2, 'sine', 0.5),
      ];
    // Loupe : « tic-ting ».
    case 'loupe':
      return [n('A5', 0, 0.06, 'square', 0.35), n('E6', 0.07, 0.18, 'sine', 0.7)];
    // Gestes de mascotte : le cri change avec le peuple de l'équipe.
    case 'gesture-salut':
      return [n('D5', 0, 0.12), n('G5', 0.12, 0.2)];
    case 'gesture-danse':
      return [n('C5', 0, 0.1), n('E5', 0.12, 0.1), n('C5', 0.24, 0.1), n('G5', 0.36, 0.18)];
    case 'gesture-cri':
      return options.people === 'unicorn'
        ? [{ at: 0, dur: 0.5, freq: 660, to: 1320, type: 'sine', gain: 0.7 }]
        : [{ at: 0, dur: 0.4, freq: 196, to: 147, type: 'sawtooth', gain: 0.35 }];
    default:
      return [];
  }
}

/**
 * Motifs pentatoniques de 8 notes, un par plateau (un chapitre par plateau) : une page trouvée
 * joue la note suivante ; le palier de Lumière, le motif en entier, vite ; le camp, les notes
 * trouvées, lentement. À partir de la neuvième page, le motif repart du début, une octave
 * au-dessus (et y reste).
 */
export const GL_MOTIFS_PAR_PLATEAU = Object.freeze({
  // Jungle, savane : do pentatonique, qui monte et danse.
  1: Object.freeze(['C5', 'D5', 'E5', 'G5', 'E5', 'A5', 'G5', 'C6']),
  // Sahara, Méditerranée : ré pentatonique.
  2: Object.freeze(['D5', 'E5', 'F#5', 'A5', 'B5', 'A5', 'D6', 'E6']),
  // Forêt caducifoliée, landes : sol pentatonique.
  3: Object.freeze(['G4', 'A4', 'B4', 'D5', 'E5', 'D5', 'G5', 'A5']),
  // Taïga, toundra : la pentatonique mineure, plus froide.
  4: Object.freeze(['A4', 'C5', 'D5', 'E5', 'G5', 'E5', 'A5', 'C6']),
});

/** Le motif d'un plateau (le premier si le plateau est inconnu). */
export function motifDuPlateau(plateau) {
  return GL_MOTIFS_PAR_PLATEAU[Number(plateau)] || GL_MOTIFS_PAR_PLATEAU[1];
}

/** Fréquence de la note `index` (0 = première page) du motif ; une octave au-dessus dès 8. */
export function noteDuMotif(plateau, index = 0) {
  const motif = motifDuPlateau(plateau);
  const i = Math.max(0, Math.floor(Number(index) || 0));
  return noteFrequency(motif[i % motif.length]) * (i >= motif.length ? 2 : 1);
}

/** Un claquement de bois (Gnomes) : attaque sèche, deux partiels, très court. */
function bois(at, gain = 1) {
  return [
    { at, dur: 0.07, freq: 820, type: 'triangle', gain, timbre: 'bois' },
    { at, dur: 0.04, freq: 1960, type: 'sine', gain: gain * 0.35, timbre: 'bois' },
  ];
}

/** Un tintement de verre (Licornes) : aigu, un partiel inharmonique, une résonance courte. */
function verre(at, gain = 0.7) {
  const base = noteFrequency('C7');
  return [
    { at, dur: 0.32, freq: base, type: 'sine', gain, timbre: 'verre' },
    { at, dur: 0.18, freq: base * 2.76, type: 'sine', gain: gain * 0.3, timbre: 'verre' },
  ];
}

/** Un souffle de bruit filtré : un battement d'ailes. Jamais une note, jamais une voix. */
function aile(at, filtre = 900, gain = 0.9) {
  return { at, dur: 0.12, noise: true, filtre, q: 0.9, gain };
}

function tourScore(kind, options) {
  const licorne = options.people === 'unicorn' || options.people === 'licorne';
  switch (kind) {
    // Dés révélés : trois claquements de bois (Gnomes), trois tintements de verre (Licornes).
    case 'des':
      return licorne
        ? [...verre(0), ...verre(0.12), ...verre(0.24)]
        : [...bois(0), ...bois(0.11), ...bois(0.22)];
    // Bonne réponse : la tierce majeure qui se résout, 0,4 s.
    case 'bonne-reponse':
      return [n('C5', 0, 0.18, 'triangle', 0.8), n('E5', 0.12, 0.28, 'sine', 0.8)];
    // « Pas encore » : deux notes douces qui montent d'une quarte et restent en suspens.
    case 'pas-encore':
      return [n('G4', 0, 0.22, 'sine', 0.55), n('C5', 0.18, 0.34, 'sine', 0.55)];
    // L'oiseau se pose : trois souffles de bruit filtré, jamais un cri.
    case 'oiseau-pose':
      return [aile(0), aile(0.16), aile(0.32)];
    // L'oiseau chapardeur passe : des battements d'ailes plus vifs, jamais un cri.
    case 'chapardeur':
      return [0, 0.1, 0.2, 0.3].map((at) => aile(at, 1100, 0.8));
    // Page trouvée : la note suivante du motif du plateau.
    case 'page-trouvee':
      return [
        {
          at: 0,
          dur: 0.4,
          freq: noteDuMotif(options.plateau, options.index),
          type: 'sine',
          gain: 0.8,
        },
      ];
    // Page tenue : le bois et le verre ensemble.
    case 'page-tenue':
      return [...bois(0), ...verre(0)];
    // Palier de Lumière : le motif du carnet en entier, vite.
    case 'lumiere-palier':
      return motifDuPlateau(options.plateau).map((note, i) => n(note, i * 0.07, 0.14, 'sine', 0.7));
    // Camp : les notes trouvées du chapitre, lentement, sans trou à la place des pages manquantes.
    case 'camp': {
      const trouvees = Math.max(0, Math.min(16, Math.floor(Number(options.trouvees) || 0)));
      return Array.from({ length: trouvees }, (_, i) => ({
        at: i * 0.35,
        dur: 0.5,
        freq: noteDuMotif(options.plateau, i),
        type: 'sine',
        gain: 0.7,
      }));
    }
    default:
      return [];
  }
}

function bruit(ctx) {
  if (noiseBuffer && noiseBuffer.ctx === ctx) return noiseBuffer.buffer;
  const rate = ctx.sampleRate || 44100;
  const buffer = ctx.createBuffer(1, rate, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = { ctx, buffer };
  return buffer;
}

/** Joue une partition au volume donné. Rend `true` si elle a été programmée. */
function jouerPartition(score, volume) {
  const ctx = getContext();
  if (!ctx) return false;
  const start = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  for (const note of score) {
    const t0 = start + note.at;
    const t1 = t0 + note.dur;
    let source;
    if (note.noise) {
      source = ctx.createBufferSource();
      source.buffer = bruit(ctx);
    } else {
      source = ctx.createOscillator();
      source.type = note.type || 'triangle';
      source.frequency.setValueAtTime(note.freq, t0);
      if (note.to) source.frequency.exponentialRampToValueAtTime(note.to, t1);
    }
    const env = ctx.createGain();
    // Enveloppe courte : attaque 10 ms, décroissance exponentielle (pas de clic audible).
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, note.gain ?? 1), t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);
    if (note.noise) {
      const filtre = ctx.createBiquadFilter();
      filtre.type = 'bandpass';
      filtre.frequency.setValueAtTime(note.filtre || 900, t0);
      filtre.Q.value = note.q ?? 0.9;
      source.connect(filtre);
      filtre.connect(env);
    } else {
      source.connect(env);
    }
    env.connect(master);
    source.start(t0);
    source.stop(t1 + 0.02);
  }
  return true;
}

/** Les deux interrupteurs (prof, élève) et l'onglet visible. */
function sonsPermis() {
  if (!allowedByAdmin || isVoyageurSfxMuted()) return false;
  if (typeof document !== 'undefined' && document.hidden) return false;
  return true;
}

/** Joue un son du voyageur, si l'admin et l'élève le permettent. Ne lève jamais. */
export function playVoyageurSound(kind, options = {}) {
  try {
    if (!sonsPermis()) return false;
    const score = soundScore(kind, options);
    if (!score.length) return false;
    return jouerPartition(score, MASTER_GAIN);
  } catch (_) {
    return false;
  }
}

/**
 * Joue un son du tour sur un écran de la table : `surface` `projection` (0,22) ou `tablette`
 * (0,10) ; tout autre écran (le compte d'un élève, la console du prof) ne joue rien. Mêmes
 * interrupteurs que les sons du voyageur. Ne lève jamais.
 */
export function playTourSound(kind, { surface = null, ...options } = {}) {
  try {
    const volume = GL_TOUR_SONS_VOLUME[surface];
    if (!volume || !sonsPermis()) return false;
    const score = soundScore(kind, options);
    if (!score.length) return false;
    return jouerPartition(score, volume);
  } catch (_) {
    return false;
  }
}
