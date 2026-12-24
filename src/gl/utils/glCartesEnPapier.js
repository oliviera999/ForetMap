import { questionDejaTentee, questionDueDe } from './glProjectionColonne.js';
import { roleDuGeste } from '../../shared/glSortMomentsCore.js';

/**
 * Les cartes en papier visibles dans l'app (chantier G&L « projection », lot `cartes-1`) : le
 * rôle du geste (cartes Job, `DEC-156`), le bilan Team Spirit en cartes (`DEC-157`, `DEC-160`) et
 * le moment Lumière (`DEC-158`). Le papier reste l'objet : l'écran ne montre la carte que là où
 * elle aide un geste ou rend visible ce qui est réussi — jamais une équipe qui a perdu une carte.
 *
 * Fonctions PURES, sans React ni réseau. Les images sont dans `data/gl/medias-table/`
 * (`GL_carte_job_<peuple>_<rôle>`, `GL_carte_ts_<peuple>_<carte>`), semées au déploiement ; une
 * clé absente de la médiathèque laisse le texte seul (décision 38 : le code ne dépend d'aucune
 * image).
 */

/** Peuples qui ont des cartes (le peuple `neutre` d'une équipe sans mascotte n'en a pas). */
export const PEUPLES_DES_CARTES = Object.freeze(['gnome', 'licorne']);

/**
 * Carte Job de chaque geste (`DEC-156`). La sonde revient à qui vient de répondre : elle porte la
 * carte de « répondre » ; à quatre, l'Assistante ou l'Assistant fait aussi l'Opératrice ou
 * l'Opérateur (`roleDuGeste`).
 */
export const CARTE_DU_GESTE = Object.freeze({
  lancer: 'gestionnaire',
  fouiller: 'eclaireur',
  repondre: 'operateur',
  sonder: 'operateur',
  lire: 'secretaire',
  jeter: 'assistant',
});

const peupleDesCartes = (peuple) => {
  const p = String(peuple || '')
    .trim()
    .toLowerCase();
  if (p === 'unicorn') return 'licorne';
  return PEUPLES_DES_CARTES.includes(p) ? p : null;
};

/**
 * Clé d'image de la carte Job du geste, pour une équipe de `effectif` membres et de ce peuple
 * (`gnome`, `licorne` ; `unicorn` accepté). `null` sans carte : geste sans rôle (« Toute
 * l'équipe », « Équipe suivante », défis de la Trame) ou peuple inconnu.
 *
 * @param {string|null} geste
 * @param {number} [effectif] membres de l'équipe (5 par défaut, comme `roleDuGeste`)
 * @param {string|null} [peuple]
 * @returns {string|null}
 */
export function carteDeRole(geste, effectif = 5, peuple = null) {
  const p = peupleDesCartes(peuple);
  let role = CARTE_DU_GESTE[String(geste || '')] || null;
  if (!p || !role) return null;
  const quatre = Number(effectif) > 0 && Number(effectif) <= 4;
  if ((geste === 'repondre' || geste === 'sonder') && quatre) role = 'assistant';
  return `GL_carte_job_${p}_${role}`;
}

/**
 * Clé d'image de la carte Job d'un rôle (`gestionnaire`, `eclaireur`, `operateur`, `secretaire`,
 * `assistant`) pour un peuple : les rôles du jour (lot `roles-1`). `null` sans carte.
 *
 * @param {string|null} role
 * @param {string|null} [peuple]
 * @returns {string|null}
 */
export function carteJobDuRole(role, peuple = null) {
  const p = peupleDesCartes(peuple);
  const r = String(role || '');
  if (!p || !Object.values(CARTE_DU_GESTE).includes(r)) return null;
  return `GL_carte_job_${p}_${r}`;
}

/**
 * La vignette du rôle d'un geste : sa clé d'image et le nom du rôle (son texte alternatif), ou
 * `null` quand le geste n'appelle aucun rôle.
 */
export function vignetteDeRole(geste, effectif = 5, peuple = null) {
  const cle = carteDeRole(geste, effectif, peuple);
  const nom = roleDuGeste(geste, effectif);
  return cle && nom ? { cle, nom } : null;
}

/**
 * En lecture seule, à la projection : le geste qui attend l'équipe active, dans l'ordre de la
 * phrase du bandeau (`actionDeLEquipeActive`) — répondre à la question due, lancer, sonder,
 * fouiller —, ou `null` quand elle n'a plus de geste (ou hors jeu, ou pour une autre équipe).
 *
 * @param {{ round?: object|null, team?: object|null, questionPosee?: boolean,
 *   events?: Array<object>, pagesALire?: number }} p
 * @returns {'repondre'|'lancer'|'sonder'|'fouiller'|'lire'|null}
 */
export function gesteQuiAttendLEquipe({
  round = null,
  team = null,
  questionPosee = false,
  events = [],
  pagesALire = 0,
} = {}) {
  if (!round || round.phase !== 'jeu' || round.equipeActiveId == null || !team) return null;
  if (Number(team.id) !== Number(round.equipeActiveId)) return null;
  // Pendant un coup de main (`DEC-192`), l'équipe active attend : aucun de ses gestes.
  if (Number(round.coupDeMain?.teamId) === Number(team.id)) return null;
  const due = questionDueDe(round, team.id);
  if (questionPosee || (due && !questionDejaTentee({ round, events, question: due }))) {
    return 'repondre';
  }
  if (!team.hasRolledDiceThisRound && !team.auCamp) return 'lancer';
  if (team.sondeDue === true) return 'sonder';
  if (Number(team.fouilles?.restantes) > 0) return 'fouiller';
  if (due) return 'repondre';
  return pagesALire > 0 ? 'lire' : null;
}

/**
 * Les six cartes Team Spirit d'une équipe, dans l'ordre des règles (§ 11 ; `DEC-160`) : 1 et 2
 * Question, 3 Écoute, 4 Orga, 5 Règles, 6 Équipe. Le numéro est celui qu'enregistre le bilan
 * (`cartes`) : il ne change pas.
 */
export const CARTES_TEAM_SPIRIT = Object.freeze([
  Object.freeze({ numero: 1, carte: 'question', nom: 'Question' }),
  Object.freeze({ numero: 2, carte: 'question', nom: 'Question' }),
  Object.freeze({ numero: 3, carte: 'ecoute', nom: 'Écoute' }),
  Object.freeze({ numero: 4, carte: 'orga', nom: 'Orga' }),
  Object.freeze({ numero: 5, carte: 'regles', nom: 'Règles' }),
  Object.freeze({ numero: 6, carte: 'equipe', nom: 'Équipe' }),
]);

/** Les cinq dessins des cartes Team Spirit (la Question est imprimée deux fois). */
export const DESSINS_TEAM_SPIRIT = Object.freeze([
  'question',
  'ecoute',
  'orga',
  'regles',
  'equipe',
]);

/**
 * La carte Team Spirit d'un numéro (1 à 6) pour un peuple : `{ numero, carte, nom, cle }`, `cle`
 * à `null` quand le peuple n'a pas de cartes ; `null` pour un numéro hors de 1 à 6.
 */
export function carteTeamSpirit(numero, peuple = null) {
  const def = CARTES_TEAM_SPIRIT.find((c) => c.numero === Number(numero)) || null;
  if (!def) return null;
  const p = peupleDesCartes(peuple);
  return { ...def, cle: p ? `GL_carte_ts_${p}_${def.carte}` : null };
}

/** Au plus tant de cartes montent vers la jauge pendant le moment Lumière. */
export const LUMIERE_VIGNETTES_MAX = 12;
/** Durée du moment Lumière à la projection (ms). */
export const LUMIERE_MOMENT_MS = 6000;

/** Générateur pseudo-aléatoire déterministe (mulberry32) : le même bilan, les mêmes cartes. */
function aleatoire(graine) {
  let a = Number(graine) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Les vignettes du moment Lumière (`DEC-158`) : `min(n, 12)` cartes Team Spirit, mélangées, des
 * deux peuples à parts égales (à une près). Elles disent « des cartes gardées par la caravane »,
 * jamais lesquelles ni par qui : le bilan public n'a aucun détail par équipe. Mélange fixé par la
 * graine (l'identifiant de l'évènement), pour qu'un rechargement montre les mêmes.
 *
 * @param {number} n cartes gardées par la classe
 * @param {number} [graine]
 * @returns {string[]} clés d'image
 */
export function vignettesDuBilan(n, graine = 1) {
  const total = Math.max(0, Math.min(LUMIERE_VIGNETTES_MAX, Math.trunc(Number(n) || 0)));
  if (!total) return [];
  const tirer = aleatoire(graine);
  const out = [];
  for (let i = 0; i < total; i += 1) {
    const peuple = PEUPLES_DES_CARTES[i % 2];
    const dessin = DESSINS_TEAM_SPIRIT[Math.floor(tirer() * DESSINS_TEAM_SPIRIT.length)];
    out.push(`GL_carte_ts_${peuple}_${dessin}`);
  }
  // Fisher-Yates : les deux peuples se mêlent.
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(tirer() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * La phrase du moment Lumière (`DEC-158`, mot pour mot) : « La caravane garde {n} cartes : la
 * Lumière grandit. » quand la jauge est montrée ; sans elle (séances 1 à 3 de l'escalier),
 * « La caravane garde {n} cartes. ». Une seule carte : « 1 carte ».
 */
export function texteDuBilanLumiere(n, jaugeVisible = true) {
  const k = Math.max(0, Math.trunc(Number(n) || 0));
  const cartes = `${k} ${k > 1 ? 'cartes' : 'carte'}`;
  return jaugeVisible
    ? `La caravane garde ${cartes} : la Lumière grandit.`
    : `La caravane garde ${cartes}.`;
}

/**
 * Le dernier bilan de Lumière (`lumiere_bilan`) plus récent que `depuisId`, à jouer : `null`
 * sans lui, quand la séance a déjà eu son moment (`dejaJoues`), ou quand la caravane ne garde
 * aucune carte (rien à rendre visible).
 *
 * @param {Array<object>} events évènements servis à la projection
 * @param {{ depuisId?: number, dejaJoues?: Set<number>|Array<number> }} [options]
 * @returns {null|{ id: number, cartesGardees: number, seance: number|null }}
 */
export function bilanLumiereAJouer(events, { depuisId = 0, dejaJoues = [] } = {}) {
  const seuil = Number(depuisId) || 0;
  const joues = new Set([...(dejaJoues || [])].map(Number));
  let dernier = null;
  for (const e of Array.isArray(events) ? events : []) {
    if (e?.eventType !== 'lumiere_bilan') continue;
    const id = Number(e.id) || 0;
    if (id <= seuil) continue;
    if (!dernier || id > dernier.id) dernier = { ...e, id };
  }
  if (!dernier) return null;
  const p = dernier.payload || {};
  const seance = Number.isInteger(Number(p.seance)) && p.seance != null ? Number(p.seance) : null;
  if (seance != null && joues.has(seance)) return null;
  const cartesGardees = Math.max(0, Math.trunc(Number(p.cartesGardees) || 0));
  if (!cartesGardees) return null;
  return { id: dernier.id, cartesGardees, seance };
}
