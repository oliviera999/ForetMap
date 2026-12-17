import { retourDuJet, casesEnPastilles } from './glTenirMoment.js';
import { tenirCaseEffetSummary } from '../../shared/glTenirCaseEffetCore.js';
import { sortMarkersByPath } from '../../shared/glBoardPathCore.js';

/**
 * Projection, mode tableau — la colonne (lot L4b du plan « le tour au tableau », 14/12/2026) :
 * qui joue, quoi faire, qui suit, le sablier de l'équipe, la phrase d'arrivée, les cases à venir
 * et les pages à faire tenir. Fonctions pures : elles rangent ce que le serveur sert
 * (`GET /tenir/tour`, `GET /games/:id`, `GET /chasse`), n'inventent aucun texte d'effet (le
 * résumé écrit par le moteur à l'arrivée, ou le noyau `glTenirCaseEffetCore.js` pour les cases à
 * venir) et ne montrent jamais une bourse, une réserve, un prénom ni un indice.
 */

/** Durée d'affichage de la phrase d'arrivée sous le bandeau (ms). */
export const PHRASE_ARRIVEE_MS = 6000;

const memeId = (a, b) => a != null && b != null && Number(a) === Number(b);

function nomDe(team) {
  return String(team?.name || '').trim();
}

/**
 * Ce que l'équipe active doit faire, en une ligne lue du fond de la salle (T5). Pendant le jeu
 * seulement, et pour l'équipe qui a la main (`round.equipeActiveId`) :
 *
 * - une question de case lui est posée → « {nom} : répondez à la question » ;
 * - elle n'a pas encore lancé → « {nom} : lancez les dés » (un seul dé dû : « lancez le dé ») ;
 * - une sonde lui reste à jouer (`sondeDue`, booléen servi à la projection, sans le nombre) →
 *   « {nom} : sondez le paysage » ;
 * - il lui reste des fouilles (`fouilles.restantes`, servi à la projection par L3) →
 *   « {nom} : fouillez le paysage » ;
 * - sinon « {nom} a joué ses dés et ses fouilles. »
 *
 * @param {object} p
 * @param {{ phase?: string, equipeActiveId?: number|null }|null} p.round tour servi
 * @param {{ id: number, name: string, hasRolledDiceThisRound?: boolean, desProchainJet?: number,
 *   sondeDue?: boolean, fouilles?: { restantes?: number } }|null} p.team entrée de `tour.teams`
 *   de l'équipe active
 * @param {boolean} [p.questionPosee] une question de case est posée à cette équipe
 * @returns {null|{ texte: string }}
 */
export function actionDeLEquipeActive({ round = null, team = null, questionPosee = false } = {}) {
  if (!round || round.phase !== 'jeu' || round.equipeActiveId == null || !team) return null;
  if (!memeId(team.id, round.equipeActiveId)) return null;
  const nom = nomDe(team);
  if (!nom) return null;
  if (questionPosee) return { texte: `${nom} : répondez à la question` };
  if (!team.hasRolledDiceThisRound) {
    return {
      texte:
        Number(team.desProchainJet) === 1 ? `${nom} : lancez le dé` : `${nom} : lancez les dés`,
    };
  }
  if (team.sondeDue === true) return { texte: `${nom} : sondez le paysage` };
  if (Number(team.fouilles?.restantes) > 0) return { texte: `${nom} : fouillez le paysage` };
  return { texte: `${nom} a joué ses dés et ses fouilles.` };
}

/**
 * L'ordre du tour, dans `round.ordre` (identifiants d'équipe) : une équipe absente de `teams`
 * est sautée, une équipe hors de l'ordre n'y figure pas.
 *
 * @param {{ ordre?: Array<number|string>, equipeActiveId?: number|null }|null} round
 * @param {Array<{ id: number, name: string }>} teams
 * @returns {Array<{ id: number, name: string, active: boolean }>}
 */
export function ordreDuTour(round, teams = []) {
  const ordre = Array.isArray(round?.ordre) ? round.ordre : [];
  const liste = Array.isArray(teams) ? teams : [];
  const out = [];
  for (const id of ordre) {
    const team = liste.find((t) => memeId(t?.id, id));
    if (!team) continue;
    out.push({
      id: Number(team.id),
      name: nomDe(team),
      active: memeId(team.id, round?.equipeActiveId),
    });
  }
  return out;
}

/**
 * Les équipes qui suivent l'équipe active dans l'ordre du tour (« Puis : … »). Rien quand aucune
 * équipe n'a la main, ou que l'équipe active est la dernière.
 */
export function equipesQuiSuivent(round, teams = []) {
  const ordre = ordreDuTour(round, teams);
  const i = ordre.findIndex((t) => t.active);
  return i < 0 ? [] : ordre.slice(i + 1).filter((t) => t.name);
}

function instantDe(e) {
  const t = Date.parse(e?.createdAt ?? '');
  return Number.isFinite(t) ? t : null;
}

/**
 * Le sablier de l'équipe active (T7), au tableau : le serveur sert sa durée
 * (`tour.sablier.equipeSecondes`) mais pas son départ ; la projection le lit dans les
 * évènements du tour — le dernier `turn_change` (« Équipe suivante »), sinon l'entrée en phase
 * `jeu` (`tour_phase`). Fin = départ + durée. Comme la console, il se réarme à chaque passage de
 * main ; il n'annule jamais rien.
 *
 * @param {object} p
 * @param {{ number?: number, phase?: string }|null} p.round
 * @param {Array<object>} [p.events] évènements de la partie, dans l'ordre (`GET /games/:id`)
 * @param {number|null} p.equipeSecondes durée servie (`null` : sablier éteint)
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * @param {string|null} [p.surface] surface du tour (`tour.surface`)
 * @returns {null|{ secondes: number, restantSecondes: number }}
 */
export function sablierDEquipe({
  round = null,
  events = [],
  equipeSecondes = null,
  maintenant = Date.now(),
  surface = null,
} = {}) {
  if (!round || round.phase !== 'jeu' || surface !== 'tableau') return null;
  const secondes = Math.floor(Number(equipeSecondes) || 0);
  if (secondes <= 0) return null;
  const numero = Number(round.number);
  let depart = null;
  let departPhase = null;
  for (const e of Array.isArray(events) ? events : []) {
    if (Number(e?.payload?.roundNumber) !== numero) continue;
    if (e.eventType === 'turn_change') depart = e;
    else if (e.eventType === 'tour_phase' && e.payload?.phase === 'jeu') departPhase = e;
  }
  // Un `turn_change` plus ancien que l'entrée en jeu ne compte pas.
  if (depart && departPhase && (Number(departPhase.id) || 0) > (Number(depart.id) || 0)) {
    depart = departPhase;
  }
  const at = instantDe(depart || departPhase);
  if (at == null) return null;
  const ecoule = Math.max(0, Math.floor((Number(maintenant) - at) / 1000));
  return { secondes, restantSecondes: Math.max(0, secondes - ecoule) };
}

/**
 * La phrase d'arrivée de l'équipe active (D4) : « {nom} avance de {n} cases : {case}. {effet} ».
 *
 * Même fenêtre que la ligne « Vous avancez de… » de la carte du moment (`retourDuJet` de
 * `glTenirMoment.js` : du jet au geste suivant de l'équipe, pendant le jeu). Relecture de la
 * vague 1 :
 *
 * - `{n}` et `{case}` sont ceux du **jet seul** : le total des dés et la case où il a posé
 *   l'équipe (le premier `move` qui n'est pas l'effet d'une case). Une case « avance de N » qui
 *   enchaîne ne s'additionne pas : son effet le dit ;
 * - l'effet est celui que le moteur a écrit à l'arrivée sur cette case, et lui seul
 *   (`marker_effect.payload.effectSummary`, qui sait un Sentier ou le réglage des cases
 *   positives). Sans `marker_effect` — case posée sans se jouer, relance encore possible —,
 *   aucun effet : la projection ne recalcule rien. Aucun texte d'effet n'est écrit ici.
 *
 * @param {object} p
 * @param {Array<object>} [p.events] évènements de la partie, dans l'ordre
 * @param {Array<{ id: number, name: string, type?: string }>} [p.teams] `tour.teams`
 * @param {Array<object>} [p.markers] cases du chapitre (`gameState.markers`)
 * @param {{ number?: number, phase?: string, equipeActiveId?: number|null }|null} p.round
 * @returns {null|{ cle: string, texte: string }}
 */
export function phraseDArrivee({ events = [], teams = [], markers = [], round = null } = {}) {
  if (!round || round.equipeActiveId == null) return null;
  const team = (Array.isArray(teams) ? teams : []).find((t) => memeId(t?.id, round.equipeActiveId));
  const nom = nomDe(team);
  if (!nom) return null;
  const liste = Array.isArray(events) ? events : [];
  const retour = retourDuJet({ events: liste, teamId: team.id, round, markers });
  if (!retour) return null;

  // Le jet et ce qui l'a suivi (tout est dans la fenêtre : `retourDuJet` l'a vérifié).
  const jetId = Number(String(retour.cle).replace(/^jet:/, ''));
  const debut = liste.findIndex((e) => Number(e?.id) === jetId);
  if (debut < 0) return null;
  const jet = liste[debut];
  const suite = liste.slice(debut + 1).filter((e) => memeId(e?.teamId, team.id));
  // La case où le jet seul a posé l'équipe : le premier `move` qui n'est pas l'effet d'une case.
  const pose = suite.find((e) => e.eventType === 'move' && e.payload?.source !== 'marker_effect');
  if (!pose) return null;
  const n = Math.abs(Math.trunc(Number(jet.payload?.total) || 0));
  if (!n) return null;
  const combien = n === 1 ? 'd’une case' : `de ${n} cases`;
  const marker = (Array.isArray(markers) ? markers : []).find(
    (m) => pose.payload?.markerId != null && memeId(m?.id, pose.payload.markerId),
  );
  const libelle =
    String(pose.payload?.markerLabel || '').trim() ||
    String(marker?.label || '').trim() ||
    // Sans nom de case : celui de `retourDuJet` quand aucune case n'a enchaîné.
    (suite.some((e) => e.eventType === 'move' && e.payload?.source === 'marker_effect')
      ? ''
      : String(retour.libelle || '').trim());
  if (!libelle) return null;
  const fin = /[.!?…]$/.test(libelle) ? '' : '.';

  // L'effet de cette case, tel que le moteur l'a écrit à l'arrivée (le premier `marker_effect`
  // après la pose : une case enchaînée par un effet ne se joue pas, `skipDestinationEffects`).
  const effetMoteur = suite.find(
    (e) =>
      e.eventType === 'marker_effect' &&
      (e.payload?.markerId == null || memeId(e.payload.markerId, pose.payload?.markerId)),
  );
  const effet = String(effetMoteur?.payload?.effectSummary || '').trim();
  return {
    cle: retour.cle,
    texte: `${nom} avance ${combien} : ${libelle}${fin}${effet ? ` ${effet}` : ''}`,
  };
}

/**
 * Les cases à venir de l'équipe (`tour.teams[].casesAVenir`) en lignes de légende (D4) : la
 * pastille du tiroir (`casesEnPastilles` : numéro, pictogramme, symbole gravé, libellé) et
 * l'effet de la case en une ligne, par le noyau (`tenirCaseEffetSummary`), la case retrouvée par
 * son `index` dans le chemin trié. Une case sans effet n'a pas de seconde ligne (`effet: ''`).
 *
 * @param {object} p
 * @param {{ type?: string, casesAVenir?: Array<object> }|null} p.team
 * @param {Array<object>} [p.markers] cases du chapitre (`gameState.markers`)
 * @returns {Array<{ cle: string, numero: number|null, icone: string, symbole: string,
 *   complet: string, effet: string }>}
 */
export function casesAVenirEnProjection({ team = null, markers = [] } = {}) {
  const cases = Array.isArray(team?.casesAVenir) ? team.casesAVenir : [];
  if (!cases.length) return [];
  const chemin = sortMarkersByPath(Array.isArray(markers) ? markers : []);
  const pastilles = casesEnPastilles(cases);
  return pastilles.map((p, i) => {
    const marker = chemin[Number(cases[i]?.index)] || null;
    const effet = marker ? String(tenirCaseEffetSummary(marker, team?.type) || '').trim() : '';
    return { ...p, effet };
  });
}

/** Le peuple qui lit une page trouvée par une équipe de ce type (l'autre peuple). */
const PEUPLE_QUI_LIT = Object.freeze({ gnome: 'Licornes', unicorn: 'Gnomes', licorne: 'Gnomes' });

/** Le peuple d'une équipe, d'après son type servi (`gnome`, `unicorn` ou `licorne`), ou `null`. */
function peupleDe(type) {
  const t = String(type || '')
    .trim()
    .toLowerCase();
  if (t === 'gnome') return 'gnome';
  if (t === 'unicorn' || t === 'licorne') return 'licorne';
  return null;
}

/**
 * Les équipes qui peuvent lire une page qui attend son lecteur (lot projection-3, `DEC-129`) :
 * celles de l'autre peuple que l'équipe qui l'a trouvée — le serveur ne joint la question de
 * lecture qu'à elles (`ouvrirPageTx`), et il rejoue ce droit à chaque geste. Dans l'ordre du
 * tour quand il est servi.
 *
 * @param {{ page: { trouveePar?: { type?: string }|null }|null,
 *   teams?: Array<{ id: number, name: string, type?: string }>, ordre?: Array<number> }} p
 * @returns {Array<{ id: number, name: string }>}
 */
export function equipesLectrices({ page = null, teams = [], ordre = [] } = {}) {
  const peuple = peupleDe(page?.trouveePar?.type);
  if (!peuple) return [];
  const liste = (Array.isArray(teams) ? teams : []).filter(
    (t) => t?.id != null && nomDe(t) && peupleDe(t.type) && peupleDe(t.type) !== peuple,
  );
  const rang = (t) => {
    const i = (Array.isArray(ordre) ? ordre : []).findIndex((id) => memeId(id, t.id));
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...liste]
    .sort((a, b) => rang(a) - rang(b))
    .map((t) => ({ id: Number(t.id), name: nomDe(t) }));
}

/**
 * Les pages trouvées qui attendent un lecteur de l'autre peuple (5.2 : la coopération se voit).
 * Le serveur dit quand une page attend un lecteur (`attendUnLecteur` : trouvée, pas encore
 * tenue, et « tenir » ouvert par l'escalier) ; sans ce champ, une page `trouvee` ou `reparee`.
 * Le titre est celui que le carnet montre (« Page 3 » tant qu'il manque) ; jamais l'indice.
 *
 * @param {{ pages?: Array<object> }|null} carnet `GET /chasse`
 * @returns {Array<{ titre: string, peupleQuiLit: 'Gnomes'|'Licornes', zoneKey: string|null,
 *   trouveePar: object|null }>}
 */
export function pagesEnAttenteDeLecteur(carnet) {
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  const out = [];
  pages.forEach((p, i) => {
    const attend =
      typeof p?.attendUnLecteur === 'boolean'
        ? p.attendUnLecteur
        : p?.etat === 'trouvee' || p?.etat === 'reparee';
    if (!attend || p?.etat === 'tenue') return;
    const peupleQuiLit =
      PEUPLE_QUI_LIT[
        String(p?.trouveePar?.type || '')
          .trim()
          .toLowerCase()
      ];
    if (!peupleQuiLit) return;
    out.push({
      titre: String(p?.titre || '').trim() || `Page ${i + 1}`,
      peupleQuiLit,
      zoneKey: p?.zoneKey ?? null,
      trouveePar: p?.trouveePar || null,
    });
  });
  return out;
}

/**
 * Les compteurs d'une pastille d'équipe, pendant le jeu (5.2) : « dés lancés » quand l'équipe a
 * lancé ce tour, et ses fouilles restantes quand le serveur les sert (L3 ; absentes, rien).
 *
 * @param {{ hasRolledDiceThisRound?: boolean, fouilles?: { restantes?: number } }|null} team
 * @param {{ phase?: string }|null} round
 * @returns {string[]}
 */
export function compteursDEquipe(team, round) {
  if (!team || round?.phase !== 'jeu') return [];
  const out = [];
  if (team.hasRolledDiceThisRound) out.push('dés lancés');
  const restantes = team.fouilles?.restantes;
  if (restantes != null && Number.isFinite(Number(restantes))) {
    const r = Math.max(0, Math.trunc(Number(restantes)));
    out.push(r > 1 ? `${r} fouilles restantes` : `${r} fouille restante`);
  }
  return out;
}

/** Cases à venir montrées au plus dans la colonne (lot projection-4, étape 4). */
export const CASES_A_VENIR_MAX = 5;

/** Le symbole d'une case sans sorte (une étape du chemin) : rien à en dire au tableau. */
const SYMBOLE_SANS_SORTE = 'GL_symbole_etape';

/**
 * Les cases à venir qui valent une ligne dans la colonne (lot projection-4, `DEC-137`) : celles
 * qui ont un effet ou un symbole, jamais une simple étape du chemin ; `CASES_A_VENIR_MAX` au plus.
 *
 * @param {Array<{ symbole?: string, effet?: string }>} cases `casesAVenirEnProjection`
 * @returns {Array<object>}
 */
export function casesAVenirUtiles(cases = []) {
  return (Array.isArray(cases) ? cases : [])
    .filter(
      (c) => String(c?.effet || '').trim() || (c?.symbole && c.symbole !== SYMBOLE_SANS_SORTE),
    )
    .slice(0, CASES_A_VENIR_MAX);
}

/** L'équipe qui joue après l'équipe active (mention « ensuite »), ou `null`. */
export function equipeEnsuite(round, teams = []) {
  return equipesQuiSuivent(round, teams)[0] || null;
}

/** Une question de zone ou de lecture ne vaut que ce temps-là (ms), comme une question de case. */
export const QUESTION_HORS_CASE_MAX_MS = 15 * 60 * 1000;

/** Le peuple d'une équipe (`gnome` ou `licorne`), d'après une entrée de `tour.teams`. */
function peupleDeLEquipe(teams, teamId) {
  const team = (Array.isArray(teams) ? teams : []).find((t) => memeId(t?.id, teamId));
  return peupleDe(team?.type);
}

/**
 * Les questions de zone et de lecture ouvertes sur une tablette, lues dans le journal (pur ; lot
 * projection-4, `DEC-141`) : la projection en lecture seule floute son plateau tant qu'il y en a
 * une, et ne montre qu'une carte neutre — jamais l'énoncé (une question de zone dirait où dort la
 * page).
 *
 * - **zone** : une `fouille` au verdict `zone` d'une équipe, sans `page_trouvee` ni `pas_encore`
 *   (`kind: 'chasse'`) de cette équipe après elle ; une nouvelle fouille de l'équipe la referme ;
 * - **lecture** : une `page_lue` d'une équipe qui peut faire tenir la page (l'autre peuple que
 *   l'équipe qui l'a trouvée, page pas encore tenue), sans `page_tenue` ni `pas_encore`
 *   (`kind: 'lecture'`) de cette équipe après elle ; une autre page lue la remplace.
 *
 * Pendant le jeu, sur le tour en cours seulement ; une question plus vieille que
 * `QUESTION_HORS_CASE_MAX_MS` n'est plus ouverte (aucune attente sans sortie).
 *
 * @param {object} p
 * @param {object|null} p.round tour servi
 * @param {Array<object>} [p.events] évènements de la partie, dans l'ordre
 * @param {{ pages?: Array<object> }|null} [p.carnet] `GET /chasse`
 * @param {Array<{ id: number, name?: string, type?: string }>} [p.teams] `tour.teams`
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * @returns {Array<{ teamId: number, kind: 'zone'|'lecture' }>}
 */
export function questionsHorsCaseEnProjection({
  round = null,
  events = [],
  carnet = null,
  teams = [],
  maintenant = Date.now(),
} = {}) {
  if (!round || round.phase !== 'jeu') return [];
  const liste = Array.isArray(events) ? events : [];
  let debut = 0;
  for (const e of liste) {
    if (e?.eventType === 'tour_ouvert' && Number(e.payload?.roundNumber) === Number(round.number)) {
      debut = Number(e.id) || 0;
    }
  }
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  const ouvertes = new Map();
  for (const e of liste) {
    if ((Number(e?.id) || 0) < debut || e?.teamId == null) continue;
    const teamId = Number(e.teamId);
    const cle = (kind) => `${kind}:${teamId}`;
    if (e.eventType === 'fouille') {
      if (e.payload?.verdict === 'zone') ouvertes.set(cle('zone'), { teamId, kind: 'zone', e });
      else ouvertes.delete(cle('zone'));
    } else if (e.eventType === 'page_trouvee' || e.eventType === 'page_reparee') {
      ouvertes.delete(cle('zone'));
    } else if (e.eventType === 'pas_encore') {
      if (e.payload?.kind === 'chasse') ouvertes.delete(cle('zone'));
      if (e.payload?.kind === 'lecture') ouvertes.delete(cle('lecture'));
    } else if (e.eventType === 'page_lue') {
      const page = pages.find((p) => p?.zoneKey != null && p.zoneKey === e.payload?.zoneKey);
      const trouveur = peupleDe(page?.trouveePar?.type);
      const lecteur = peupleDeLEquipe(teams, teamId);
      const peutTenir =
        !!page && page.etat !== 'tenue' && !!trouveur && !!lecteur && trouveur !== lecteur;
      if (peutTenir) ouvertes.set(cle('lecture'), { teamId, kind: 'lecture', e });
      else ouvertes.delete(cle('lecture'));
    } else if (e.eventType === 'page_tenue') {
      ouvertes.delete(cle('lecture'));
    }
  }
  const out = [];
  for (const { teamId, kind, e } of ouvertes.values()) {
    const at = Date.parse(e?.createdAt ?? '');
    if (Number.isFinite(at) && maintenant - at > QUESTION_HORS_CASE_MAX_MS) continue;
    out.push({ teamId, kind });
  }
  return out;
}
