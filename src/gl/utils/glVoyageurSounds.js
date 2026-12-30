/**
 * Sons du voyageur (audit de l'expérience joueur, § 12 → § 13) — **calculés** avec la Web Audio
 * API pour les motifs à notes ; **enregistrés** (`glSonsEnregistres.js`) pour les gestes qui se
 * voient : dés, page, fouille, sorts. Un enregistrement qui manque ou tarde
 * (`GL_SON_CHARGEMENT_MS`) laisse la place au son calculé.
 *
 * Deux interrupteurs, tous deux nécessaires pour entendre quelque chose :
 * - l'**admin** : module `voyageurSoundsEnabled` (« Sons du jeu », poussé par AppGL via
 *   `setVoyageurSoundsAllowed`) ;
 * - l'**élève** : bouton du sac, mémorisé dans `localStorage` (`gl_voyageur_sfx_muted`).
 *
 * Volume volontairement bas (une classe entière peut jouer en même temps) et sons très courts
 * (≤ 0,6 s ; 2 s au plus pour un enregistrement). Rien ne joue si l'onglet est caché, sans contexte audio (jsdom, vieux navigateur),
 * ou avant un geste de l'élève : les sons suivent toujours un clic, ce qui satisfait les
 * règles d'autoplay des navigateurs.
 *
 * **Les sons du tour** (lot ecrans-11, étape 5 ; doc `docs/GL_TABLE_DE_JEU.md`, § 14) : même
 * moteur. Les Gnomes sonnent bois, les Licornes sonnent verre ; l'oiseau n'a que
 * du bruit filtré (des battements d'ailes, jamais un cri, jamais une note tenue). Ils jouent au
 * tableau, sur la tablette d'équipe (7 dB plus bas) et, pour le seul sablier, à la console du prof ;
 * jamais sur le compte d'un élève (`playTourSound`), sous les deux mêmes interrupteurs. Le
 * rattachement aux évènements du tour vit dans `src/gl/utils/glTourSons.js`.
 *
 * **Un contexte audio qui ne tourne pas ne reçoit rien** : ses notes s'empileraient et sonneraient
 * toutes au premier toucher de l'écran (`quandLeContexteTourne`).
 */

import { readProjectionVolumes } from './glProjectionSon.js';
import {
  GL_SONS_ENREGISTRES,
  chargerSon,
  cleEnregistree,
  litLesEnregistrements,
  prechargerSons,
  tamponPret,
} from './glSonsEnregistres.js';

export const GL_VOYAGEUR_SFX_MUTED_KEY = 'gl_voyageur_sfx_muted';
export const GL_VOYAGEUR_SFX_CHANGED_EVENT = 'gl:voyageur-sfx-changed';

const MASTER_GAIN = 0.16;

/**
 * Volume des sons du tour par écran : la projection, la tablette d'équipe, la console du prof (le
 * sablier seulement) ; rien ailleurs. Multiplié par le niveau propre du son (`GL_TOUR_SONS_NIVEAU`).
 */
export const GL_TOUR_SONS_VOLUME = Object.freeze({
  projection: 0.22,
  tablette: 0.1,
  console: 0.22,
});

/**
 * Niveau propre de chaque son (multiplicateur), calé pour que tous sortent à la même force au
 * tableau, l'oiseau un peu en dessous. Les mesures sont dans `docs/GL_TABLE_DE_JEU.md`, § 14.
 */
export const GL_TOUR_SONS_NIVEAU = Object.freeze({
  'des-gnome': 2.79,
  'des-licorne': 1.55,
  'bonne-reponse': 2.57,
  'pas-encore': 3.55,
  fouille: 7.33,
  'oiseau-pose': 7.33,
  'page-trouvee': 2.6,
  'page-tenue': 1.95,
  'lumiere-palier': 2.72,
  chapardeur: 7.41,
  camp: 2.4,
  'tour-ouvert': 2.95,
  'carnet-complet': 1.78,
  'sort-lance': 2.48,
  'defi-releve': 2.34,
  sablier: 2.45,
});

/**
 * Niveau d'un enregistrement (multiplicateur, à la place de celui du son calculé). Les fichiers sont
 * à − 20 LUFS : 1 / 0,22 les rend tels quels au tableau. La fouille revient souvent : 3 dB dessous.
 */
export const GL_ENREGISTREMENT_NIVEAU = 4.55;
const NIVEAU_FOUILLE = 3.2;
/** Volume des enregistrements dans le sac d'un élève (− 29 LUFS : ses autres sons sont bas aussi). */
const ENREGISTREMENT_DU_SAC = 0.35;
/** La note d'une page trouvée vient après le papier (s), plus bas que lui. */
const NOTE_APRES_LE_PAPIER = Object.freeze({ at: 0.42, volume: 0.6 });
/** Ces sons reviennent souvent : leur hauteur change un peu à chaque fois (± 4 %). */
const SONS_QUI_VARIENT = new Set(['des-bois', 'des-verre', 'page', 'fouille']);

/** Ceux qui écoutent les sons du tour (la musique de la projection, qui s'abaisse dessous). */
const auditeurs = new Set();

/**
 * Prévient à chaque son du tour vraiment joué : `({ kind, surface, dureeMs })`. Rend la fonction
 * de désabonnement.
 */
export function abonnerSonsDuTour(ecouter) {
  auditeurs.add(ecouter);
  return () => auditeurs.delete(ecouter);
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
  if (audioContext.state !== 'running') audioContext.resume?.()?.catch?.(() => {});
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
 * Un contexte créé hors d'un geste reste suspendu ; les sons du tour arrivent sans geste. Charge
 * aussi les enregistrements d'avance (212 Ko).
 */
export function debloquerSons() {
  try {
    const ctx = getContext();
    if (ctx) prechargerSons(ctx);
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
  'fouille',
  'oiseau-pose',
  'page-trouvee',
  'page-tenue',
  'lumiere-palier',
  'chapardeur',
  'camp',
  'tour-ouvert',
  'carnet-complet',
  'sort-lance',
  'defi-releve',
  'sablier',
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
    { at, dur: 0.14, freq: 820, type: 'triangle', gain, timbre: 'bois' },
    { at, dur: 0.06, freq: 1960, type: 'sine', gain: gain * 0.3, timbre: 'bois' },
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
    // L'oiseau se pose : trois souffles de bruit filtré, jamais un cri. C'est aussi le repli de la
    // fouille, dont le son est un enregistrement.
    case 'fouille':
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
    // Le tour s'ouvre : les trois premières notes du motif, posées comme une invitation.
    case 'tour-ouvert':
      return motifDuPlateau(options.plateau)
        .slice(0, 3)
        .map((note, i) => n(note, i * 0.14, i === 2 ? 0.4 : 0.2, 'triangle', 0.7));
    // Carnet complet : le motif en entier, chaque temps marqué par le bois ou par le verre.
    case 'carnet-complet':
      return motifDuPlateau(options.plateau).flatMap((note, i) => [
        n(note, i * 0.13, i === 7 ? 0.5 : 0.24, 'sine', 0.8),
        ...(i % 4 === 0 ? bois(i * 0.13, 0.5) : []),
        ...(i % 4 === 2 ? verre(i * 0.13, 0.2) : []),
      ]);
    // Un sort part : le souffle qui monte des sorts du voyageur.
    case 'sort-lance':
      return soundScore('spell');
    // Défi relevé : trois notes franches qui montent, la dernière tenue.
    case 'defi-releve':
      return [n('G4', 0, 0.14), n('C5', 0.12, 0.14), n('G5', 0.24, 0.4, 'triangle', 0.9)];
    // Le sablier finit : deux coups de bois et une note ronde. Il rappelle, il ne presse pas.
    case 'sablier':
      return [...bois(0, 0.8), ...bois(0.16, 0.8), n('E5', 0.32, 0.38, 'sine', 0.8)];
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

/**
 * Délai accordé à un contexte audio qui démarre (ms). Le premier son du voyageur crée le contexte
 * dans le geste même, et certains navigateurs le rendent « suspendu » un court instant.
 */
export const GL_SON_DEMARRAGE_MS = 300;
/** Un enregistrement encore en chargement est attendu ce temps (ms), puis le son calculé joue. */
export const GL_SON_CHARGEMENT_MS = 700;

/**
 * Lance `jouer(ctx)` dès que le contexte audio tourne ; `onJoue` est appelé quand le son est
 * programmé. Un contexte suspendu (écran jamais touché) ne reçoit rien : s'il part dans les
 * `GL_SON_DEMARRAGE_MS`, le son joue ; sinon il est oublié. Rend `true` si le contexte tournait.
 */
function quandLeContexteTourne(jouer, onJoue = null) {
  const ctx = getContext();
  if (!ctx) return false;
  if (ctx.state !== 'running') {
    const demande = Date.now();
    ctx
      .resume?.()
      ?.then?.(() => {
        if (ctx.state !== 'running' || Date.now() - demande > GL_SON_DEMARRAGE_MS) return;
        jouer(ctx);
        onJoue?.();
      })
      ?.catch?.(() => {});
    return false;
  }
  jouer(ctx);
  onJoue?.();
  return true;
}

/**
 * Joue un enregistrement (`cle`) au volume donné, puis `suite` s'il a bien joué. Pas encore
 * chargé : il est attendu `GL_SON_CHARGEMENT_MS` au plus ; au-delà, ou s'il manque, `repli`.
 */
function programmerEnregistrement(ctx, cle, volume, { repli, suite = null }) {
  const jouer = (tampon) => {
    const source = ctx.createBufferSource();
    source.buffer = tampon;
    if (source.playbackRate && SONS_QUI_VARIENT.has(cle)) {
      source.playbackRate.value = 0.96 + Math.random() * 0.08;
    }
    const master = ctx.createGain();
    master.gain.value = volume;
    source.connect(master);
    master.connect(ctx.destination);
    source.start(ctx.currentTime + 0.01);
    suite?.();
  };
  const pret = tamponPret(ctx, cle);
  if (pret) {
    jouer(pret);
    return;
  }
  let tranche = false;
  let minuteur = null;
  const trancher = (faire) => {
    if (tranche) return;
    tranche = true;
    clearTimeout(minuteur);
    // Le son a pu être coupé pendant l'attente.
    if (sonsPermis()) faire();
  };
  minuteur = setTimeout(() => trancher(repli), GL_SON_CHARGEMENT_MS);
  chargerSon(ctx, cle).then(
    (tampon) => trancher(() => jouer(tampon)),
    () => trancher(repli),
  );
}

function programmer(ctx, score, volume) {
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
    const cle = cleEnregistree(kind, options);
    if (!score.length && !cle) return false;
    const calcule = (ctx) => score.length && programmer(ctx, score, MASTER_GAIN);
    return quandLeContexteTourne((ctx) => {
      if (!cle || !litLesEnregistrements(ctx)) return calcule(ctx);
      return programmerEnregistrement(ctx, cle, ENREGISTREMENT_DU_SAC, {
        repli: () => calcule(ctx),
      });
    });
  } catch (_) {
    return false;
  }
}

/** Le niveau propre d'un son : les dés ont le leur par peuple. */
function niveauDuSon(kind, options) {
  if (kind !== 'des') return GL_TOUR_SONS_NIVEAU[kind] ?? 1;
  const licorne = options.people === 'unicorn' || options.people === 'licorne';
  return GL_TOUR_SONS_NIVEAU[licorne ? 'des-licorne' : 'des-gnome'];
}

/** Durée d'un son (ms) : celle de l'enregistrement quand il en a un, sinon de sa partition. */
export function dureeDuSon(kind, options = {}) {
  const score = soundScore(kind, options);
  const calculee = score.length ? Math.max(...score.map((x) => x.at + x.dur)) : 0;
  const enregistree = GL_SONS_ENREGISTRES[cleEnregistree(kind, options)];
  if (!enregistree) return calculee * 1000;
  // Une page trouvée : le papier, puis la note du motif.
  const note = kind === 'page-trouvee' ? NOTE_APRES_LE_PAPIER.at + calculee : 0;
  return Math.max(enregistree, note) * 1000;
}

/**
 * Joue un son du tour sur un écran de la table : `surface` `projection`, `tablette` ou `console`
 * (le sablier du prof) ; tout autre écran (le compte d'un élève) ne joue rien. Mêmes interrupteurs
 * que les sons du voyageur ; au tableau, le curseur « Sons » du poste s'y ajoute. Prévient ceux qui
 * se sont abonnés (`abonnerSonsDuTour`). Ne lève jamais.
 */
export function playTourSound(kind, { surface = null, ...options } = {}) {
  try {
    let volume = GL_TOUR_SONS_VOLUME[surface];
    if (!volume || !sonsPermis()) return false;
    if (surface === 'projection') volume *= readProjectionVolumes().sons;
    if (!volume) return false;
    const score = soundScore(kind, options);
    if (!score.length) return false;
    const dureeMs = dureeDuSon(kind, options);
    const cle = cleEnregistree(kind, options);
    const niveau = volume * niveauDuSon(kind, options);
    return quandLeContexteTourne(
      (ctx) => {
        const calcule = () => programmer(ctx, score, niveau);
        if (!cle || !litLesEnregistrements(ctx)) return calcule();
        const fort = volume * (cle === 'fouille' ? NIVEAU_FOUILLE : GL_ENREGISTREMENT_NIVEAU);
        const { at, volume: part } = NOTE_APRES_LE_PAPIER;
        return programmerEnregistrement(ctx, cle, fort, {
          repli: calcule,
          // Le motif du monde continue : sa note suit le papier.
          suite:
            kind === 'page-trouvee'
              ? () =>
                  programmer(
                    ctx,
                    score.map((x) => ({ ...x, at: x.at + at })),
                    niveau * part,
                  )
              : null,
        });
      },
      () => {
        for (const ecouter of auditeurs) ecouter({ kind, surface, dureeMs });
      },
    );
  } catch (_) {
    return false;
  }
}

/** Marque de la dernière sonnerie dans ce navigateur (la console et la projection du même poste). */
const GL_SABLIER_SONNE_KEY = 'gl_sablier_sonne';
const SABLIER_MEME_SONNERIE_MS = 4000;

/**
 * Le sablier finit : un seul coup par poste. La console et la projection ouvertes dans le même
 * navigateur décomptent chacune de leur côté ; la seconde se tait.
 */
export function sonnerLeSablier(surface) {
  try {
    const dernier = Number(localStorage.getItem(GL_SABLIER_SONNE_KEY)) || 0;
    if (Math.abs(Date.now() - dernier) < SABLIER_MEME_SONNERIE_MS) return false;
  } catch (_) {
    // Stockage refusé : chaque écran sonne.
  }
  const joue = playTourSound('sablier', { surface });
  if (joue) {
    try {
      localStorage.setItem(GL_SABLIER_SONNE_KEY, String(Date.now()));
    } catch (_) {
      // noop
    }
  }
  return joue;
}
