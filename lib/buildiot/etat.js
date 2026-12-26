'use strict';

/**
 * État d'avancement d'une carte buildiot : validation et normalisation (fonctions pures).
 *
 * buildiot (`buildiot.olution.info`) range l'avancement d'une carte sous la forme :
 *
 *   { v: 1, profil, carte, depart: bool, entree: id | null,
 *     posees: [refs], pasRecues: [refs], controles: { "C1.0": true, … }, maj: ISO }
 *
 * Aucun nom, aucun identifiant de personne. Le serveur ne connaît pas les guides : il vérifie
 * la forme (types, motifs, tailles), pas le sens (une référence inconnue du guide passe).
 * Les clés inconnues sont **ignorées** (le site peut ajouter un champ sans casser la
 * synchronisation) ; seules les clés connues sont stockées et renvoyées.
 */

const { z } = require('zod');

/** Taille maximale d'un état normalisé, en octets UTF-8 (JSON compact). */
const ETAT_MAX_OCTETS = 16 * 1024;
/** Nombre maximal de références par liste (`posees`, `pasRecues`). */
const REFS_MAX = 500;
/** Nombre maximal de cases de contrôle. */
const CONTROLES_MAX = 300;
/**
 * Avance tolérée de l'horloge d'un appareil sur celle du serveur. Au-delà, l'écriture est
 * refusée (400). Le site buildiot ne reprend pas le `maj` renvoyé en 200 : il garde l'heure
 * de l'appareil. Ramener ce `maj` à l'heure du serveur ferait de chaque renvoi (rechargement
 * de la carte, retour du réseau) l'écriture la plus récente, et effacerait les poses
 * enregistrées entre-temps par un appareil à l'heure. Une avance dans la tolérance reste
 * acceptée telle quelle.
 */
const AVANCE_HORLOGE_MAX_MS = 2 * 60 * 1000;

/** Profil de carte : `msp1`, `n3pp`, `ffp5cs-230v`… */
const PROFIL_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
/** Numéro de carte (étiquette ou QR) : lettres, chiffres, espace, point, tiret, souligné. */
const CARTE_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,19}$/u;
/** Référence de pièce (`R12`, `JP22`, `LED5`…). */
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9_.+-]{0,23}$/;
/** Clé de case de contrôle (`C1.0`). */
const CLE_CONTROLE_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,23}$/;
/** Identifiant de l'entrée choisie (`j1`, `j2`, `oui`, `inconnu`…). */
const ENTREE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

const refs = z
  .array(z.string().regex(REF_RE, 'référence de pièce invalide'))
  .max(REFS_MAX, `${REFS_MAX} références au plus`);

const etatSchema = z.object({
  v: z.literal(1),
  profil: z.string().regex(PROFIL_RE, 'profil invalide'),
  carte: z.string().regex(CARTE_RE, 'numéro de carte invalide'),
  depart: z.boolean(),
  entree: z.string().regex(ENTREE_RE, 'entrée invalide').nullable(),
  posees: refs,
  pasRecues: refs,
  controles: z
    .record(z.string().regex(CLE_CONTROLE_RE, 'clé de contrôle invalide'), z.boolean())
    .refine((o) => Object.keys(o).length <= CONTROLES_MAX, {
      message: `${CONTROLES_MAX} cases de contrôle au plus`,
    }),
  maj: z.string().refine((s) => s.length <= 40 && Number.isFinite(Date.parse(s)), {
    message: 'date de mise à jour invalide',
  }),
});

function premierProbleme(error) {
  const issue = error?.issues?.[0];
  if (!issue) return 'état invalide';
  const chemin = Array.isArray(issue.path) && issue.path.length ? `${issue.path.join('.')} : ` : '';
  return `${chemin}${issue.message}`;
}

/** Liste sans doublon, ordre d'origine conservé. */
function sansDoublon(liste) {
  return [...new Set(liste)];
}

/**
 * Valide un état reçu pour la carte (`profil`, `carte`) de l'URL et le normalise.
 *
 * @param {unknown} brut état envoyé par le client
 * @param {{ profil: string, carte: string, maintenantMs?: number }} cible
 * @returns {{ ok: true, etat: object, majMs: number } | { ok: false, erreur: string, statut: number }}
 */
function normaliserEtat(brut, { profil, carte, maintenantMs = Date.now() }) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) {
    return { ok: false, erreur: 'état manquant', statut: 400 };
  }
  // Clés connues seulement : le reste est ignoré avant validation.
  const connu = {};
  for (const k of Object.keys(etatSchema.shape)) {
    if (Object.prototype.hasOwnProperty.call(brut, k)) connu[k] = brut[k];
  }
  const r = etatSchema.safeParse(connu);
  if (!r.success) return { ok: false, erreur: premierProbleme(r.error), statut: 400 };
  const e = r.data;
  if (e.profil !== profil || e.carte !== carte) {
    return { ok: false, erreur: 'profil ou carte différents de l’adresse', statut: 400 };
  }
  let majMs = Date.parse(e.maj);
  if (majMs > maintenantMs + AVANCE_HORLOGE_MAX_MS) {
    return { ok: false, erreur: 'horloge de l’appareil trop en avance', statut: 400 };
  }
  const etat = {
    v: 1,
    profil: e.profil,
    carte: e.carte,
    depart: e.depart,
    entree: e.entree,
    posees: sansDoublon(e.posees),
    pasRecues: sansDoublon(e.pasRecues),
    controles: e.controles,
    maj: new Date(majMs).toISOString(),
  };
  if (Buffer.byteLength(JSON.stringify(etat), 'utf8') > ETAT_MAX_OCTETS) {
    return {
      ok: false,
      erreur: `état trop volumineux (${ETAT_MAX_OCTETS} octets au plus)`,
      statut: 413,
    };
  }
  return { ok: true, etat, majMs };
}

/** Relit un état stocké ; `null` si illisible (ligne corrompue : jamais une exception). */
function lireEtatStocke(json) {
  try {
    const e = JSON.parse(String(json || ''));
    return e && typeof e === 'object' && !Array.isArray(e) ? e : null;
  } catch (_) {
    return null;
  }
}

/** `Date` → `DATETIME(3)` MySQL en UTC (`2026-12-09 21:04:05.123`). */
function versDatetimeSql(ms) {
  return new Date(ms).toISOString().replace('T', ' ').replace('Z', '');
}

module.exports = {
  ETAT_MAX_OCTETS,
  REFS_MAX,
  CONTROLES_MAX,
  AVANCE_HORLOGE_MAX_MS,
  PROFIL_RE,
  CARTE_RE,
  normaliserEtat,
  lireEtatStocke,
  versDatetimeSql,
};
