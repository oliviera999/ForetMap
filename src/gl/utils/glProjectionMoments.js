/**
 * « Tenir à deux » — les moments du tour que la projection montre à la classe (plan
 * `docs/superpowers/plans/2026-12-14-gl-tableau-projection.md`, lot L4a ; audit du 14/12/2026,
 * constats T3, T4, T6) : les dés tirés, le dé gris du voile, le verdict d'une question et la
 * péripétie.
 *
 * Fonctions PURES, sans React ni réseau : elles lisent les évènements déjà servis à la projection
 * (`GET /api/gl/games/:id`, `events`) et n'en décident rien. Aucune ne lit une bourse, un indice
 * ou la bonne réponse d'une question.
 *
 * Textes visibles : aucun mot interdit (`glGardeFousCore`) ; une erreur se dit « pas encore »,
 * jamais « faux ».
 */

/** Le verdict d'une question reste huit secondes à la projection, comptées depuis qu'elle le découvre (ms). */
export const VERDICT_MS = 8000;

/**
 * Une réponse plus vieille que cela n'est plus montrée (ms). Large exprès : l'âge se compte entre
 * la date du serveur (`createdAt`) et l'horloge de l'écran, qui peuvent différer de quelques
 * dizaines de secondes. Un rechargement ne rejoue rien pour autant : `GLProjectionMoments` ne
 * montre qu'un évènement plus récent que le plus récent déjà lu.
 */
export const VERDICT_RETENU_MS = 2 * 60 * 1000;

/**
 * Une péripétie plus vieille que cela n'est plus présentée (ms). Source unique : l'écran d'équipe
 * (`useGlTenirEquipe`) l'importe d'ici.
 */
export const PERIPETIE_MAX_MS = 10 * 60 * 1000;

/** Les évènements, triés par identifiant croissant (copie ; entrée illisible → liste vide). */
function parIdCroissant(events) {
  const liste = Array.isArray(events) ? events.filter((e) => e && typeof e === 'object') : [];
  return [...liste].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
}

/** Le dernier évènement de ce type d'identifiant strictement supérieur à `depuisId`, ou `null`. */
function dernierDuType(events, type, depuisId = 0) {
  const seuil = Number(depuisId) || 0;
  let dernier = null;
  for (const e of Array.isArray(events) ? events : []) {
    if (e?.eventType !== type) continue;
    const id = Number(e.id) || 0;
    if (id <= seuil) continue;
    if (!dernier || id > (Number(dernier.id) || 0)) dernier = e;
  }
  return dernier;
}

/** Une face de dé lisible (entier de 1 à 6), sinon `null`. */
function face(valeur) {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : null;
}

/** Le plus grand identifiant d'évènement de la liste (0 si aucun). */
export function plusGrandId(events) {
  let max = 0;
  for (const e of Array.isArray(events) ? events : []) {
    const id = Number(e?.id) || 0;
    if (id > max) max = id;
  }
  return max;
}

/**
 * Le dernier jet de dés (`dice_roll`) d'identifiant supérieur à `depuisId`, ou `null`. Une
 * avance libre (`avance_libre`, un sort) n'est pas un jet : aucun dé à montrer.
 *
 * `mode` : `'serveur'` quand l'application a tiré les faces (elles roulent au tableau),
 * `'physique'` pour un jet saisi par le prof (faces posées, sans roulement).
 *
 * @param {Array<object>} events
 * @param {{ depuisId?: number }} [options]
 * @returns {null|{ id: number, teamId: number|null, faces: number[], total: number,
 *   mode: 'serveur'|'physique', unDe: boolean }}
 */
export function dernierJet(events, { depuisId = 0 } = {}) {
  const e = dernierDuType(events, 'dice_roll', depuisId);
  if (!e) return null;
  const p = e.payload && typeof e.payload === 'object' ? e.payload : {};
  const brutes = Array.isArray(p.faces) ? p.faces : Array.isArray(p.values) ? p.values : [];
  const faces = brutes.map(face).filter((f) => f != null);
  const total = Number(p.total);
  return {
    id: Number(e.id),
    teamId: e.teamId == null ? null : Number(e.teamId),
    faces,
    total: Number.isFinite(total) ? total : faces.reduce((s, f) => s + f, 0),
    mode: p.mode === 'serveur' || p.serverRoll === true ? 'serveur' : 'physique',
    unDe: p.unDe === true || faces.length === 1,
  };
}

/**
 * Le dé gris du voile : le dernier `voile_avance` d'identifiant supérieur à `depuisId`.
 *
 * - `face` : la face tirée (`payload.faces[0]`, de 1 à 6), celle que le cube montre ; sinon
 *   `null` (évènement d'avant le champ `faces` : aucun cube, la phrase seule) ;
 * - `avance` : de combien le voile a réellement avancé, `payload.to − payload.from` (bonus du
 *   plateau compris, borné avant le camp) ; repli `payload.total`.
 *
 * Le cube ne montre jamais le total : avec le bonus du plateau, il dépasserait 6. Sans face
 * lisible ni avance : `null` — rien à montrer.
 *
 * @param {Array<object>} events
 * @param {{ depuisId?: number }} [options]
 * @returns {null|{ id: number, face: number|null, avance: number }}
 */
export function dernierDeGris(events, { depuisId = 0 } = {}) {
  const e = dernierDuType(events, 'voile_avance', depuisId);
  if (!e) return null;
  const p = e.payload && typeof e.payload === 'object' ? e.payload : {};
  const laFace = Array.isArray(p.faces) ? face(p.faces[0]) : null;
  const from = Number(p.from);
  const to = Number(p.to);
  const brute =
    p.from != null && p.to != null && Number.isFinite(from) && Number.isFinite(to)
      ? to - from
      : Number(p.total);
  const avance = Number.isFinite(brute) ? Math.max(0, Math.trunc(brute)) : 0;
  if (laFace == null && avance <= 0) return null;
  return { id: Number(e.id), face: laFace, avance };
}

/**
 * Le verdict de la dernière réponse à une question (`qcm_answer`) du tour en cours, pendant
 * `VERDICT_RETENU_MS` après sa date (`createdAt`), ou `null`. Le tour en cours commence à son évènement
 * `tour_ouvert` (même repère que `questionsPoseesEnProjection`).
 *
 * `retour` : le texte servi avec la réponse (`payload.retour`, lot L3) ; absent d'une partie
 * plus ancienne : `null`, et rien de plus ne s'affiche.
 *
 * @param {object} p
 * @param {object|null} p.round tour servi (`GET /tenir/tour`)
 * @param {Array<object>} [p.events]
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * Le coup de main (`DEC-192`) rend aussi son verdict : `coup_de_main` au nom de l'équipe qui aide
 * (`aide: true`), `coup_de_main_refuse` pour le retour qui attendait.
 *
 * @returns {null|{ id: number, teamId: number|null, correct: boolean, retour: string|null,
 *   aide?: true }}
 */
export function verdictEnProjection({ round = null, events = [], maintenant = Date.now() } = {}) {
  if (!round) return null;
  const liste = Array.isArray(events) ? events : [];
  let debut = 0;
  for (const e of liste) {
    if (e?.eventType === 'tour_ouvert' && Number(e.payload?.roundNumber) === Number(round.number)) {
      debut = Math.max(debut, Number(e.id) || 0);
    }
  }
  const e = ['qcm_answer', 'coup_de_main', 'coup_de_main_refuse']
    .map((type) => dernierDuType(liste, type, debut))
    .filter(Boolean)
    .reduce((a, b) => (!a || Number(b.id) > Number(a.id) ? b : a), null);
  if (!e) return null;
  const correct = e.payload?.correct === true;
  // « Pas encore » de l'équipe qui aide : le retour servi est celui qui attendait, dû à l'autre
  // équipe — aucun nom au titre. Juste sans case gagnée : une bonne réponse, pas un coup de main.
  const aide = e.eventType === 'coup_de_main';
  let equipe = e.teamId;
  if (aide) equipe = correct ? e.payload?.aideId : null;
  const date = new Date(e.createdAt || 0).getTime();
  if (!e.createdAt || !Number.isFinite(date)) return null;
  const age = maintenant - date;
  if (!Number.isFinite(age) || age >= VERDICT_RETENU_MS) return null;
  const retour = typeof e.payload?.retour === 'string' ? e.payload.retour.trim() : '';
  return {
    id: Number(e.id),
    teamId: equipe == null ? null : Number(equipe),
    correct,
    retour: retour || null,
    ...(aide && correct && Number(e.payload?.cases) > 0 ? { aide: true } : {}),
  };
}

/**
 * La péripétie en cours, toutes équipes confondues, ou `null`. Même règle que l'écran d'équipe
 * (`useGlTenirEquipe`) : la **dernière** péripétie, si aucun `peripetie_passee` de même
 * identifiant ne l'a suivie, si l'écran ne l'a pas déjà fermée (`passees`) et si elle a moins de
 * `PERIPETIE_MAX_MS`.
 *
 * @param {Array<object>} events
 * @param {{ maintenant?: number, passees?: Set<string> }} [options]
 * @returns {null|{ id: string, teamId: number|null, texte: string }}
 */
export function peripetieEnCours(events, { maintenant = Date.now(), passees = new Set() } = {}) {
  const liste = parIdCroissant(events);
  const passeesAilleurs = new Set();
  for (let i = liste.length - 1; i >= 0; i -= 1) {
    const e = liste[i];
    if (e.eventType === 'peripetie_passee') {
      if (e.payload?.id) passeesAilleurs.add(String(e.payload.id));
      continue;
    }
    if (e.eventType !== 'peripetie') continue;
    const id = String(e.payload?.id || `evt-${e.id}`);
    if (passeesAilleurs.has(id) || passees?.has?.(id)) return null;
    const age = maintenant - new Date(e.createdAt || 0).getTime();
    if (Number.isFinite(age) && age > PERIPETIE_MAX_MS) return null;
    return {
      id,
      teamId: e.teamId == null ? null : Number(e.teamId),
      texte: String(e.payload?.texte || ''),
    };
  }
  return null;
}

/**
 * Ce que la projection dit des dés à un lecteur d'écran : « 5 + 3 = 8 », ou « 4 » pour un seul dé. La somme
 * est celle des faces montrées (une Cordée peut faire avancer plus loin : la phrase d'arrivée le
 * dit, pas l'addition). Sans face lisible : le total seul.
 *
 * @param {{ faces?: number[], total?: number }|null} jet
 * @returns {string}
 */
export function additionDuJet(jet) {
  const faces = Array.isArray(jet?.faces) ? jet.faces : [];
  if (!faces.length) return Number.isFinite(Number(jet?.total)) ? String(jet.total) : '';
  if (faces.length === 1) return String(faces[0]);
  const somme = faces.reduce((s, f) => s + f, 0);
  const total = Number(jet?.total);
  // Le total servi peut dépasser la somme des faces (la Cordée prend le meilleur des deux jets) :
  // la projection dit alors les deux, sans inventer la cause.
  if (Number.isFinite(total) && total !== somme)
    return `${faces.join(' + ')} = ${somme} → ${total}`;
  return `${faces.join(' + ')} = ${somme}`;
}

/**
 * Ce que la projection dit du dé gris à un lecteur d'écran : l'avance réelle du voile, jamais la face seule
 * (« Le voile avance de 7 cases », « Le voile avance d'une case »). Un voile déjà au bord du
 * camp n'avance plus : « Le voile ne bouge pas ».
 */
export function texteDuDeGris(avance) {
  const n = Math.max(0, Math.trunc(Number(avance) || 0));
  if (n === 0) return 'Le voile ne bouge pas';
  return n === 1 ? 'Le voile avance d’une case' : `Le voile avance de ${n} cases`;
}

/**
 * Le seul nombre écrit sous les dés de la projection (30/12/2026) : rien quand les faces disent
 * déjà l'avance. Sinon — total servi différent de la somme (la Cordée), avance du voile différente
 * de sa face (bonus du plateau, bord du camp), aucune face lisible — l'avance réelle, sans phrase :
 * « 9 » pour une équipe, « +7 » pour le voile.
 *
 * @param {null|{ type?: string, faces?: number[], total?: number, face?: number|null,
 *   avance?: number }} des
 * @returns {string} vide quand les faces suffisent
 */
export function nombreSousLesDes(des) {
  if (!des) return '';
  if (des.type === 'gris') {
    const avance = Math.max(0, Math.trunc(Number(des.avance) || 0));
    return des.face != null && Number(des.face) === avance ? '' : `+${avance}`;
  }
  if (des.total == null || !Number.isFinite(Number(des.total))) return '';
  const faces = Array.isArray(des.faces) ? des.faces : [];
  const somme = faces.reduce((s, f) => s + f, 0);
  return faces.length && somme === Number(des.total) ? '' : String(des.total);
}

/**
 * Le titre du verdict : « {équipe} : bonne réponse ! » ou « {équipe} : pas encore » (jamais
 * « faux »). Sans nom d'équipe : « Bonne réponse ! », « Pas encore ».
 */
export function titreDuVerdict({ correct, equipe = '', aide = false }) {
  const nom = String(equipe || '').trim();
  if (aide && correct && nom) return `Coup de main : bravo, ${nom} !`;
  if (!nom) return correct ? 'Bonne réponse !' : 'Pas encore';
  return correct ? `${nom} : bonne réponse !` : `${nom} : pas encore`;
}

/** « Pas encore. », « Pas encore : », « Bonne réponse ! » en tête d'un retour. */
const AMORCE_VERDICT_RE = /^\s*(?:pas encore|bonne r[ée]ponse)\s*[.:!…,]*\s*/i;

/**
 * Le retour à écrire sous le titre du verdict : le titre dit déjà « pas encore » ou « bonne
 * réponse », le retour ne le répète pas (« Pas encore » n'apparaît qu'une fois). Ce qui reste
 * prend une majuscule ; un retour qui ne disait que le verdict : `null`.
 *
 * @param {string|null} retour
 * @returns {string|null}
 */
export function retourAAfficher(retour) {
  const reste = String(retour || '')
    .replace(AMORCE_VERDICT_RE, '')
    .trim();
  if (!reste) return null;
  return reste.charAt(0).toLocaleUpperCase('fr-FR') + reste.slice(1);
}

/** Une présentation de question ne vaut que quinze minutes : passé ce délai, elle n'est plus posée. */
export const QUESTION_POSEE_MAX_MS = 15 * 60 * 1000;

/**
 * Les questions de case **posées** à cet instant (pur ; décision 27, lot ecrans-4) : tant qu'une
 * question est posée, la projection floute son plateau — la réponse ne se lit pas sur le dessin.
 *
 * Une question est posée quand elle est encore due (`round.questionsEnAttente`), qu'elle a été
 * présentée ce tour-ci (`marker_question_presented`) et qu'aucune réponse ne l'a suivie
 * (`qcm_answer` : un « pas encore » la laisse due, mais elle n'est plus à l'écran tant qu'on ne la
 * représente pas ; `question_case_passee` : elle n'attend plus ; `question_case_fermee` : refermée
 * sans réponse, elle reste due mais n'est plus à l'écran — audit du 01/12, J17). Seulement
 * pendant le jeu.
 *
 * `texte` et `choix` viennent de l'évènement de présentation, dans l'ordre montré à l'équipe ;
 * la bonne réponse n'y figure jamais.
 *
 * @param {object} p
 * @param {object|null} p.round tour servi (`GET /tenir/tour`)
 * @param {Array<object>} [p.events] évènements de la partie (`GET /games/:id`)
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * @returns {Array<{ teamId: number, markerId: number, texte: string|null, choix: string[] }>}
 */
export function questionsPoseesEnProjection({
  round = null,
  events = [],
  maintenant = Date.now(),
}) {
  if (!round || round.phase !== 'jeu') return [];
  const dues = Array.isArray(round.questionsEnAttente) ? round.questionsEnAttente : [];
  if (!dues.length) return [];
  const liste = Array.isArray(events) ? events : [];
  // Seuls les évènements du tour en cours comptent.
  let debut = 0;
  for (const e of liste) {
    if (e?.eventType === 'tour_ouvert' && Number(e.payload?.roundNumber) === Number(round.number)) {
      debut = Number(e.id) || 0;
    }
  }
  const posees = [];
  for (const q of dues) {
    let presentee = null;
    for (const e of liste) {
      if ((Number(e?.id) || 0) < debut) continue;
      if (Number(e.teamId) !== Number(q.teamId)) continue;
      if (Number(e.payload?.markerId) !== Number(q.markerId)) continue;
      if (e.eventType === 'marker_question_presented') presentee = e;
      else if (
        e.eventType === 'qcm_answer' ||
        e.eventType === 'question_case_passee' ||
        e.eventType === 'question_case_fermee'
      ) {
        presentee = null;
      }
    }
    if (!presentee) continue;
    const age = maintenant - new Date(presentee.createdAt || 0).getTime();
    if (Number.isFinite(age) && presentee.createdAt && age > QUESTION_POSEE_MAX_MS) continue;
    const texte = String(presentee.payload?.question || '').trim();
    const choix = Array.isArray(presentee.payload?.choices)
      ? presentee.payload.choices.map((c) => String(c ?? '').trim()).filter(Boolean)
      : [];
    posees.push({
      teamId: Number(q.teamId),
      markerId: Number(q.markerId),
      texte: texte || null,
      choix,
    });
  }
  return posees;
}
