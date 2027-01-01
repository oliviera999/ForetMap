import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { useGlNarrator } from './useGlNarrator.js';
import { TENIR_OLU_FALLBACK } from '../constants/tenirTextes.js';
import {
  ligneConvient,
  lignesLesPlusPrecises,
  MOMENTS_A_QUAND,
} from '../../shared/glOluQuandCore.js';

// J21 (audit 30/11/2026) : un catalogue et une lecture en cours par partie (le catalogue est
// servi par partie). Un échec n'est pas retenu : la lecture renvoie un vide marqué `echec`, et
// le catalogue se relit au prochain évènement ou au prochain montage.
const cache = new Map();
const loading = new Map();

/** Le catalogue d'Olu d'une partie, lu une fois (la veillée le relit aussi : DEC-133). */
export function loadOlu(gameId) {
  const cle = String(gameId);
  if (cache.has(cle)) return Promise.resolve(cache.get(cle));
  if (!loading.has(cle)) {
    loading.set(
      cle,
      apiGL(`/api/gl/games/${gameId}/tenir/olu`)
        .then((data) => {
          const lu = {
            lignes: Array.isArray(data?.lignes) ? data.lignes : [],
            moments: data?.moments && typeof data.moments === 'object' ? data.moments : {},
          };
          cache.set(cle, lu);
          return lu;
        })
        .catch(() => ({ lignes: [], moments: {}, echec: true }))
        .finally(() => {
          loading.delete(cle);
        }),
    );
  }
  return loading.get(cle);
}

/** Test helper. */
export function resetGlTenirOluCache() {
  cache.clear();
  loading.clear();
}

/** Substitue `{equipe}`, `{n}`, `{biome}`, `{case}` (miroir de `lib/glTenirOlu.js`). */
export function renderOluLine(texte, vars = {}) {
  return String(texte || '').replace(/\{(equipe|n|biome|case)\}/g, (m, key) =>
    vars[key] != null && vars[key] !== '' ? String(vars[key]) : m,
  );
}

/** Toutes les variables de `texte` (`{equipe}`, `{n}`, `{biome}`, `{case}`) ont-elles une valeur ? */
export function lignePleine(texte, vars = {}) {
  const manquantes = String(texte || '').match(/\{(equipe|n|biome|case)\}/g) || [];
  return manquantes.every((m) => {
    const v = vars[m.slice(1, -1)];
    return v != null && v !== '';
  });
}

function pick(list, seed) {
  if (!list?.length) return null;
  const idx = Math.abs(Number(seed) || 0) % list.length;
  return list[idx];
}

/** Temps laissé à une ligne « première fois » avant que la suivante (ou une autre) la remplace. */
export const OLU_PREMIERE_FOIS_MS = 9000;

/** Phases où l'erreur du jour d'Olu se lit à la tablette d'équipe (décision 15). */
const PHASES_DE_L_ERREUR = new Set(['ouverture', 'jeu']);

/**
 * L'erreur du jour d'Olu, telle que la bulle de la tablette la dit (pur, décision 15, DEC-107) :
 * la phrase servie (`round.oluErreur.texte`) pendant l'ouverture et le jeu ; une fois qu'une
 * équipe l'a trouvée (le prof l'a désignée : `round.oluCorrigeTeamId`, la correction est alors
 * servie), la phrase reste et la ligne « {équipe} a trouvé : {correction} » la suit
 * (`trouvee`). Rien hors de ces phases, rien sans erreur (réglage coupé, marche 2 de l'escalier
 * pas encore montée : `round.oluErreur` vaut `null`). La correction ne se montre jamais avant le
 * geste du prof : le serveur ne la sert pas avant.
 *
 * @param {object|null} round tour servi (`tenir.round`)
 * @param {Map<number, string>} [teamNames] nom des équipes par identifiant
 * @param {Array<{ id: string, expression?: string }>} [lignes] catalogue d'Olu (expression)
 * @returns {null|{ id: string, texte: string, trouvee: string|null, expression: string,
 *   moment: 'erreur' }}
 */
export function ligneErreurDuJour(round, teamNames = new Map(), lignes = []) {
  const erreur = round?.oluErreur;
  const texte = String(erreur?.texte || '').trim();
  if (!texte || !PHASES_DE_L_ERREUR.has(String(round?.phase || ''))) return null;
  const expression =
    (Array.isArray(lignes) ? lignes : []).find((l) => l.id === erreur.id)?.expression || 'pensif';
  const correction = round.oluCorrigeTeamId != null ? String(erreur.correction || '').trim() : '';
  if (!correction) {
    return { id: `erreur-${round.number}`, texte, trouvee: null, expression, moment: 'erreur' };
  }
  const equipe = teamNames.get(Number(round.oluCorrigeTeamId)) || '';
  return {
    id: `erreur-trouvee-${round.number}`,
    texte,
    trouvee: equipe ? `${equipe} a trouvé : ${correction}` : correction,
    expression,
    moment: 'erreur',
  };
}

/**
 * Les états où l'équipe réfléchit (DEC-107), et les évènements dont la ligne d'Olu leur est
 * propre : pendant une question (de case, de zone, de lecture), une fouille, une sonde ou une
 * lecture, la bulle ne dit que la ligne d'un de ces évènements de l'équipe, sinon elle se tait.
 */
export const EVENEMENTS_PROPRES_A_L_ETAT = Object.freeze({
  // La question posée (lot L1) : « parlez-en ensemble, puis choisissez » est la ligne de l'état.
  question: Object.freeze([
    'marker_question_presented',
    'qcm_answer',
    'relance_bonus',
    'pas_encore',
  ]),
  fouille: Object.freeze(['fouille', 'page_trouvee', 'page_reparee', 'page_revelee']),
  sonde: Object.freeze(['chasse_sonde', 'fouille', 'page_trouvee', 'page_revelee']),
  lecture: Object.freeze(['page_lue', 'page_tenue', 'carnet_complet', 'pas_encore']),
});

/** La bulle repliée sur la tête d'Olu, sans texte (DEC-107). */
export const OLU_REPLIEE = Object.freeze({ id: 'olu-repliee', texte: '', moment: 'repliee' });

/**
 * La ligne que la bulle d'Olu montre sur l'écran d'équipe (pur, DEC-107). Hors d'un état de
 * réflexion : la ligne du hook telle quelle, l'erreur du jour comprise. Pendant une question,
 * une fouille, une sonde ou une lecture (`reflexion`), **jamais** l'erreur du jour : la dernière
 * ligne dite si elle vient d'un évènement de cette équipe propre à l'état
 * (`EVENEMENTS_PROPRES_A_L_ETAT`), sinon la bulle repliée (`OLU_REPLIEE`).
 *
 * @param {'question'|'fouille'|'sonde'|'lecture'|null} reflexion
 * @param {{ line?: object|null, ligneDuFil?: object|null }|null} olu résultat de `useGlTenirOlu`
 * @param {number|null} [teamId] équipe de l'écran
 * @returns {null|{ id: string, texte: string, expression?: string, moment: string }}
 */
export function ligneDOluPendant(reflexion, olu, teamId = null) {
  if (!reflexion) return olu?.line || null;
  const propres = EVENEMENTS_PROPRES_A_L_ETAT[reflexion] || [];
  const fil = olu?.ligneDuFil || null;
  const deLEquipe =
    fil?.equipeEvt == null || teamId == null || Number(fil.equipeEvt) === Number(teamId);
  if (fil && fil.moment !== 'erreur' && propres.includes(fil.evenement) && deLEquipe) {
    return { id: fil.id, texte: fil.texte, expression: fil.expression, moment: fil.moment };
  }
  return OLU_REPLIEE;
}

/** Suffixe de la variante d'une ligne « première fois » dite pour plusieurs équipes (DEC-139). */
export const SUFFIXE_PLUSIEURS = '-plusieurs';

/**
 * DEC-139 — « une ligne première fois dite une fois » (pur). Sur un écran sans équipe
 * (projection, console), quand un même lot d'évènements désigne la même ligne pour plusieurs
 * équipes, elle se dit une fois, à la place de sa première occurrence : si elle nomme l'équipe
 * (`{equipe}`) et que le catalogue a sa variante `<id>-plusieurs`, la variante, avec `n` = nombre
 * d'équipes ; sinon la première occurrence seulement. L'écran d'une équipe n'appelle pas ceci :
 * chacune entend la sienne.
 *
 * @param {Array<{ ligne: { id: string, texte: string }, e: object, equipeId: any }>} designees
 *   les lignes désignées du lot, dans l'ordre
 * @param {Array<{ id: string }>} [lignes] catalogue d'Olu
 * @param {(d: object) => boolean} [peutDire] l'écran sait-il dire cette occurrence (le nom de
 *   son équipe connu) ? Sans variante, c'est la première qu'il sait dire qui reste.
 * @returns {Array<{ ligne: object, e: object, equipeId: any, n?: number }>}
 */
export function premieresFoisUneFois(designees = [], lignes = [], peutDire = () => true) {
  const parLigne = new Map();
  for (const d of designees) {
    const id = d?.ligne?.id;
    if (!parLigne.has(id)) parLigne.set(id, []);
    parLigne.get(id).push(d);
  }
  const out = [];
  for (const [id, occurrences] of parLigne) {
    const premiere = occurrences[0];
    const equipes = new Set(
      occurrences
        .map((d) => d.equipeId)
        .filter((v) => v != null && v !== '')
        .map(Number),
    );
    const variante =
      equipes.size > 1 && /\{equipe\}/.test(String(premiere.ligne.texte || ''))
        ? (Array.isArray(lignes) ? lignes : []).find((l) => l.id === `${id}${SUFFIXE_PLUSIEURS}`)
        : null;
    if (variante) {
      out.push({ ligne: variante, e: premiere.e, equipeId: null, n: equipes.size });
      continue;
    }
    // Sans variante : la première occurrence qu'on sait dire (une ligne qui nomme une équipe
    // inconnue de l'écran ne se dit pas).
    out.push(occurrences.find((d) => peutDire(d)) || premiere);
  }
  return out;
}

/**
 * Évènements qui changent la phase du tour : la file des lignes de l'ancienne phase est
 * abandonnée, et la ligne de la nouvelle passe aussitôt (DEC-107).
 */
const EVENEMENTS_DE_PHASE = new Set(['tour_ouvert', 'tour_phase', 'tour_clos']);

/** L'équipe d'un évènement (celle qu'il nomme, sinon celle qui l'a fait), ou `null`. */
const equipeDe = (e) => {
  const id = e?.payload?.teamId ?? e?.teamId;
  return id == null || id === '' ? null : Number(id);
};

const cleDe = (e) => e?.id ?? `${e?.eventType}-${e?.createdAt}`;

/**
 * DEC-128 — « Olu ne parle pas après coup » : la ligne portée par l'évènement de clé `cleEvt`
 * (équipe `equipeEvt`) est-elle dépassée, c'est-à-dire qu'un évènement plus récent de la même
 * équipe est déjà au journal (`list`, dans l'ordre) ? Une ligne sans équipe ne l'est jamais.
 */
export function ligneDepassee(ligne, list = []) {
  if (!ligne || ligne.equipeEvt == null || ligne.cleEvt == null) return false;
  const idx = list.findIndex((e) => cleDe(e) === ligne.cleEvt);
  if (idx < 0) return false;
  for (let i = idx + 1; i < list.length; i += 1) {
    if (equipeDe(list[i]) === Number(ligne.equipeEvt)) return true;
  }
  return false;
}

/**
 * DEC-128 — « Olu parle à l'équipe, pas d'elle » : sur l'écran d'une équipe (`teamId`), une
 * ligne qui nomme cette équipe (`{equipe}`) ne se dit pas ; la carte du moment dit déjà le geste.
 */
const nommeLEquipeDeLEcran = (texte, equipeEvt, teamId) =>
  teamId != null &&
  equipeEvt != null &&
  Number(equipeEvt) === Number(teamId) &&
  /\{equipe\}/.test(String(texte || ''));

/**
 * Olu commentateur (« Tenir à deux », spec § 13) : à chaque nouvel événement du journal, une
 * ligne tirée par `moment` (table servie par `GET /tenir/olu`), variables substituées côté
 * client, repli local. Les lignes `moment = oiseau` attendent la fin de l'animation de
 * l'oiseau (Olu est figé pendant : `useGlNarrator().frozen`).
 *
 * La phrase qui correspond (lot L1, audit du 14/12/2026 § 5.5) : seules se tirent les lignes
 * dont le `quand` convient à l'évènement (`ligneConvient`), les plus précises d'abord
 * (`lignesLesPlusPrecises` : une ligne à `quand` avant une générique, un double ou des dés
 * prêtés avant le reste). Sans ligne qui convienne, Olu se tait ; les moments de
 * `MOMENTS_A_QUAND` (jet, question, fouille, tenir, voile, sort, sonde) n'ont aucun repli.
 *
 * Ensemble unifié (M8) — « première fois » : le serveur désigne, sur l'évènement qui la
 * déclenche, la ou les lignes à dire une seule fois dans la partie (`payload.olu`). Elles
 * passent avant toute autre, se disent une à une, et tiennent la bulle le temps d'être lues.
 *
 * `ligneDeLEcran` (`{ id, texte, expression }`) : une ligne que l'écran dit **lui-même**, une
 * fois, sans qu'aucun évènement la désigne (la tablette d'équipe : « Le Marché et le Seuil
 * s'ouvrent depuis le compte de chacun. »). Le texte du catalogue passe devant celui reçu, qui
 * sert de repli quand le catalogue n'a pas pu être lu (une ligne retirée du catalogue ne se dit
 * plus) ; elle prend son tour dans la même file. `onLigneDeLEcranDite(id)` : c'est fait.
 *
 * `round` (facultatif, seul l'écran d'équipe le passe ; la console ne le passe pas) : l'erreur
 * du jour d'Olu devient la ligne **de fond** de la bulle pendant l'ouverture et le jeu
 * (`ligneErreurDuJour`). Une autre ligne (évènement, « première fois ») passe devant le temps
 * d'être lue (`OLU_PREMIERE_FOIS_MS`), puis la bulle revient à l'erreur du jour ; elle s'efface
 * avec la phase `souffle`. Sans `round`, le moment `erreur` reste muet, comme avant.
 *
 * `phaseDAbord` (l'écran d'équipe seulement, DEC-107) : au changement de phase (`tour_ouvert`,
 * `tour_phase`, `tour_clos`), les lignes encore en file sont abandonnées, comme la ligne
 * « première fois » en cours d'affichage, et la ligne de la nouvelle phase passe aussitôt — celle
 * que désigne le lot d'évènements, ou la ligne ordinaire du dernier évènement du lot qui en a
 * une (le dé gris, avant le `tour_phase` qui le suit). Sans ligne nouvelle, l'ancienne s'efface.
 *
 * `enPause` (DEC-139, lot olu-1 ; la projection le passe quand Olu se tait) : tant qu'il est
 * vrai, la ligne en cours garde son temps restant gelé, aucune ligne de la file ne passe, et les
 * nouveaux évènements s'ajoutent à la file comme d'habitude. À la reprise, le temps restant
 * repart, puis la file ; une ligne qu'un évènement plus récent de la même équipe a dépassée
 * pendant la pause tombe (DEC-128). Absent ou faux : rien ne change.
 *
 * `ligneDuFil` : la dernière ligne dite, hors erreur du jour, avec l'évènement qui l'a portée
 * (`evenement`, `equipeEvt`) ; l'écran d'équipe y lit la ligne propre à l'état
 * (`ligneDOluPendant`).
 * @returns {{ line: null|{ id, texte, expression, moment }, ligneDuFil: null|object,
 *   speakerName, frozen }}
 */
export function useGlTenirOlu({
  gameId,
  events = [],
  teams = [],
  enabled = true,
  teamId = null,
  ligneDeLEcran = null,
  onLigneDeLEcranDite = null,
  round = null,
  phaseDAbord = false,
  enPause = false,
}) {
  // Catalogue lu, rangé avec sa partie : au changement de partie, celui de l'ancienne ne sert
  // pas un instant de trop (le cache de la nouvelle, s'il existe, est servi d'emblée).
  const clePartie = gameId ? String(gameId) : null;
  const [lu, setLu] = useState(() => ({ cle: clePartie, data: cache.get(clePartie) || null }));
  const data = lu.cle === clePartie ? lu.data : cache.get(clePartie) || null;
  // `at` : l'instant où la ligne a pris la bulle (sert à rendre la bulle à l'erreur du jour).
  const [line, setLineBrute] = useState(null);
  const setLine = useCallback((l) => setLineBrute(l ? { ...l, at: Date.now() } : null), []);
  const lineRef = useRef(line);
  lineRef.current = line;
  const [, setRelecture] = useState(0);
  const lastSeenRef = useRef(null);
  const fileRef = useRef([]);
  const timerRef = useRef(null);
  const tenueJusquaRef = useRef(0);
  const { speakerName, frozen } = useGlNarrator();
  // DEC-139 — Olu se tait (`enPause`) : `pauseRef` garde l'instant où la pause a commencé et le
  // temps qui restait à la ligne en cours ; `null` hors pause.
  const pauseEnCours = enPause === true;
  const pauseRef = useRef(null);
  const enPauseRef = useRef(pauseEnCours);
  enPauseRef.current = pauseEnCours;

  // Les lignes en file (« première fois », ligne de l'écran) se disent une à une, chacune le
  // temps d'être lue.
  const direSuivanteRef = useRef(null);
  direSuivanteRef.current = () => {
    timerRef.current = null;
    const suivante = fileRef.current.shift();
    if (!suivante) return;
    setLine(suivante);
    tenueJusquaRef.current = Date.now() + OLU_PREMIERE_FOIS_MS;
    if (fileRef.current.length) {
      timerRef.current = setTimeout(() => direSuivanteRef.current(), OLU_PREMIERE_FOIS_MS);
    }
  };
  const lancerLaFile = useRef(() => {
    // En pause, la file attend la reprise.
    if (enPauseRef.current || !fileRef.current.length || timerRef.current) return;
    const attente = tenueJusquaRef.current - Date.now();
    if (attente > 0) timerRef.current = setTimeout(() => direSuivanteRef.current(), attente);
    else direSuivanteRef.current();
  }).current;

  // Lecture au montage et au changement de partie. Après un échec (J21), le catalogue se relit
  // au prochain évènement : jamais sur l'évènement même qui a vu l'échec, pour ne pas boucler.
  const listeEvents = Array.isArray(events) ? events : [];
  const listeEventsRef = useRef(listeEvents);
  listeEventsRef.current = listeEvents;
  const derniereCle = listeEvents.length ? cleDe(listeEvents[listeEvents.length - 1]) : null;
  const derniereCleRef = useRef(derniereCle);
  derniereCleRef.current = derniereCle;
  const echecSurRef = useRef(undefined);
  const [relectureOlu, setRelectureOlu] = useState(0);
  useEffect(() => {
    if (!gameId || !enabled) return undefined;
    let cancelled = false;
    const cle = String(gameId);
    loadOlu(gameId).then((d) => {
      if (cancelled) return;
      if (d.echec) echecSurRef.current = derniereCleRef.current;
      setLu({ cle, data: d });
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, enabled, relectureOlu]);
  const echec = data?.echec === true;
  useEffect(() => {
    if (!echec || derniereCle === echecSurRef.current) return;
    setRelectureOlu((n) => n + 1);
  }, [echec, derniereCle]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const teamNames = useMemo(
    () => new Map((teams || []).map((t) => [Number(t.id), t.name])),
    [teams],
  );

  useEffect(() => {
    // Catalogue pas encore lu (ou lecture en échec) : les évènements attendent ; une fois lu,
    // seul le dernier compte, comme au premier passage.
    if (!enabled || !data || data.echec) return;
    const list = Array.isArray(events) ? events : [];
    const last = list[list.length - 1];
    if (!last) return;
    const key = cleDe(last);
    if (lastSeenRef.current === key) return;
    // Évènements pas encore vus : au premier passage, seul le dernier compte (on ne rejoue pas
    // l'histoire) ; ensuite, tous ceux arrivés depuis — un lot peut en porter plusieurs.
    const vu =
      lastSeenRef.current == null ? -1 : list.findIndex((e) => cleDe(e) === lastSeenRef.current);
    const nouveaux = vu >= 0 ? list.slice(vu + 1) : [last];
    lastSeenRef.current = key;

    // DEC-107 (écran d'équipe) : un changement de phase abandonne ce qui reste de l'ancienne —
    // la file, et la ligne « première fois » en cours d'affichage. La nouvelle passe aussitôt.
    const changePhase = phaseDAbord && nouveaux.some((e) => EVENEMENTS_DE_PHASE.has(e?.eventType));
    if (changePhase) {
      fileRef.current = [];
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      tenueJusquaRef.current = 0;
      if (pauseRef.current) pauseRef.current.reste = 0;
    }

    // « Première fois » : les lignes désignées par le serveur, mises en file, dites une à une.
    // DEC-139 : sur un écran sans équipe (projection, console), une ligne désignée pour
    // plusieurs équipes dans le même lot se dit une fois (`premieresFoisUneFois`).
    const designees = [];
    for (const e of nouveaux) {
      for (const o of Array.isArray(e?.payload?.olu) ? e.payload.olu : []) {
        const ligne = data.lignes.find((l) => l.id === o?.id);
        if (!ligne) continue;
        designees.push({ ligne, e, equipeId: o.teamId ?? e.payload?.teamId ?? e.teamId });
      }
    }
    const aDire =
      teamId == null
        ? premieresFoisUneFois(designees, data.lignes, (d) =>
            lignePleine(d.ligne.texte, { equipe: teamNames.get(Number(d.equipeId)) || '' }),
          )
        : designees;
    for (const { ligne, e, equipeId, n } of aDire) {
      const equipe = teamNames.get(Number(equipeId)) || '';
      const vars = n != null ? { n } : { equipe };
      // Une ligne qui nomme une équipe ne se dit pas sans son nom, ni sur l'écran de
      // l'équipe qu'elle nomme (DEC-128).
      if (!lignePleine(ligne.texte, vars)) continue;
      if (nommeLEquipeDeLEcran(ligne.texte, equipeId, teamId)) continue;
      fileRef.current.push({
        id: `${ligne.id}-${cleDe(e)}`,
        texte: renderOluLine(ligne.texte, vars),
        expression: ligne.expression || 'neutre',
        moment: 'premiere_fois',
        evenement: e?.eventType || null,
        equipeEvt: equipeDe(e),
        cleEvt: cleDe(e),
      });
    }
    // DEC-128 : une ligne en file, ou à l'écran, qu'un évènement plus récent de la même équipe a
    // déjà dépassée ne se dit plus (« Olu ne parle pas après coup »).
    fileRef.current = fileRef.current.filter((l) => !ligneDepassee(l, list));
    const depassee = ligneDepassee(lineRef.current, list);
    if (depassee) {
      // La ligne à l'écran ne tient plus la bulle : la suivante passe aussitôt (à la reprise,
      // en pause).
      tenueJusquaRef.current = 0;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      if (pauseRef.current) pauseRef.current.reste = 0;
    }
    if (fileRef.current.length) {
      lancerLaFile();
      return;
    }
    // Une ligne « première fois » encore à l'écran garde la bulle le temps d'être lue (en
    // pause, tant qu'il lui restait du temps : `tenueJusquaRef` vaut alors l'infini).
    if (Date.now() < tenueJusquaRef.current) return;

    const ligneOrdinaire = (evt) => {
      const moment = data.moments[String(evt?.eventType || '')];
      if (!moment || moment === 'erreur') return null;
      // E5 : « vos bourses débordent » ne se dit qu'à l'écran de l'équipe concernée (jamais au
      // prof, jamais en projection : ces écrans n'ont pas de `teamId`).
      if (moment === 'bourse_pleine') {
        const cible = Number(evt.payload?.teamId ?? evt.teamId);
        if (teamId == null || !Number.isFinite(cible) || cible !== Number(teamId)) return null;
      }
      // « vos yeux de Licornes… » s'adresse à l'équipe qui a révélé la cachette : la tablette d'une
      // autre équipe se tait. La projection et la console, sans équipe, la disent.
      if (evt.eventType === 'page_revelee' && teamId != null) {
        if (Number(evt.payload?.teamId ?? evt.teamId) !== Number(teamId)) return null;
      }
      const payload = evt.payload || {};
      const vars = {
        equipe: teamNames.get(Number(payload.teamId ?? evt.teamId)) || '',
        // `pages` : le carnet complet (`carnet_complet`) compte ses pages tenues.
        n: payload.total ?? payload.cases ?? payload.delta ?? payload.n ?? payload.pages ?? '',
        biome: payload.biome || payload.biomeSlug || '',
        // L'arrivée sur une case la nomme (`marker_arrival`).
        case: payload.markerLabel || '',
      };
      // Une ligne dont une variable n'a pas de valeur ne se dit pas : jamais « {equipe} » brut
      // à l'écran (le voile, évènement de toute la classe, ne nomme aucune équipe). Lot L1 : une
      // ligne dont le `quand` ne convient pas à l'évènement ne se dit pas non plus.
      // DEC-128 : sur l'écran d'une équipe, aucune ligne qui la nomme elle-même.
      const equipeEvt = payload.teamId ?? evt.teamId;
      const candidates = data.lignes.filter(
        (l) =>
          l.moment === moment &&
          lignePleine(l.texte, vars) &&
          ligneConvient(l.quand, evt) &&
          !nommeLEquipeDeLEcran(l.texte, equipeEvt, teamId),
      );
      // Une ligne désignée par l'évènement (`payload.oluId`, ex. recul de Lumière) passe d'abord.
      const designee = evt.payload?.oluId
        ? candidates.find((l) => l.id === evt.payload.oluId) || null
        : null;
      // Repli local : jamais pour un moment où une phrase toute faite pourrait contredire
      // l'évènement (une fouille froide, une mauvaise réponse…) ; Olu se tait.
      const repli = MOMENTS_A_QUAND.includes(moment) ? [] : TENIR_OLU_FALLBACK[moment] || [];
      const chosen = designee || pick(lignesLesPlusPrecises(candidates), evt.id) || pick(repli, 0);
      if (!chosen) return null;
      return {
        id: chosen.id || `${moment}-${cleDe(evt)}`,
        texte: renderOluLine(chosen.texte, vars),
        expression: chosen.expression || 'neutre',
        moment,
        evenement: evt.eventType || null,
        equipeEvt: equipeDe(evt),
        cleEvt: cleDe(evt),
      };
    };
    // La ligne ordinaire : celle du dernier évènement ; au changement de phase, celle du dernier
    // évènement du lot qui en a une (le `tour_phase` du souffle suit le dé gris, et n'en a pas).
    const porteur = changePhase
      ? [...nouveaux].reverse().find((e) => ligneOrdinaire(e)) || last
      : last;
    const ligne = ligneOrdinaire(porteur);
    if (ligne && !ligneDepassee(ligne, list)) setLine(ligne);
    else if (changePhase || depassee) setLine(null);
  }, [events, data, enabled, teamNames, teamId, phaseDAbord, lancerLaFile, setLine]);

  // DEC-139 — la pause : la ligne en cours garde son temps restant, la file attend ; à la
  // reprise, le temps restant repart, puis la file. DEC-128 tient : une ligne dépassée pendant
  // la pause tombe.
  useEffect(() => {
    if (pauseEnCours) {
      if (pauseRef.current) return;
      const debut = Date.now();
      const reste = Math.max(0, tenueJusquaRef.current - debut);
      pauseRef.current = { debut, reste };
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      // Une ligne qui avait encore du temps tient la bulle toute la pause.
      tenueJusquaRef.current = reste > 0 ? Number.POSITIVE_INFINITY : 0;
      return;
    }
    const pause = pauseRef.current;
    if (!pause) return;
    pauseRef.current = null;
    const reprise = Date.now();
    tenueJusquaRef.current = pause.reste > 0 ? reprise + pause.reste : 0;
    // L'instant où la ligne a pris la bulle avance de la durée de la pause (le retour à
    // l'erreur du jour garde son compte).
    setLineBrute((l) =>
      l?.at ? { ...l, at: l.at + Math.max(0, reprise - Math.max(pause.debut, l.at)) } : l,
    );
    const list = listeEventsRef.current;
    fileRef.current = fileRef.current.filter((l) => !ligneDepassee(l, list));
    const depassee = ligneDepassee(lineRef.current, list);
    if (depassee) tenueJusquaRef.current = 0;
    if (fileRef.current.length) lancerLaFile();
    else if (depassee) setLine(null);
  }, [pauseEnCours, lancerLaFile, setLine]);

  // La ligne que l'écran dit lui-même : une fois par montage, dès que le catalogue est lu.
  const ligneDeLEcranId = ligneDeLEcran?.id || null;
  const ligneDeLEcranRef = useRef(ligneDeLEcran);
  ligneDeLEcranRef.current = ligneDeLEcran;
  const onDiteRef = useRef(onLigneDeLEcranDite);
  onDiteRef.current = onLigneDeLEcranDite;
  const diteRef = useRef(null);
  useEffect(() => {
    if (!enabled || !data || !ligneDeLEcranId || diteRef.current === ligneDeLEcranId) return;
    const servie = data.lignes.find((l) => l.id === ligneDeLEcranId) || null;
    // Catalogue lu, mais sans cette ligne : elle en a été retirée (`actif: false`), Olu ne la
    // dit plus. Le repli ne sert que si le catalogue n'a pas pu être lu du tout.
    if (!servie && data.lignes.length) return;
    const texte = String(servie?.texte || ligneDeLEcranRef.current?.texte || '').trim();
    if (!texte) return;
    diteRef.current = ligneDeLEcranId;
    fileRef.current.push({
      id: ligneDeLEcranId,
      texte,
      expression: servie?.expression || ligneDeLEcranRef.current?.expression || 'neutre',
      moment: 'premiere_fois',
    });
    lancerLaFile();
    onDiteRef.current?.(ligneDeLEcranId);
  }, [enabled, data, ligneDeLEcranId, lancerLaFile]);

  // L'erreur du jour (écran d'équipe seulement) : la ligne de fond de la bulle.
  const ligneErreur = useMemo(
    () => (round ? ligneErreurDuJour(round, teamNames, data?.lignes) : null),
    [round, teamNames, data],
  );
  const ligneAt = line?.at || 0;
  // Une ligne dite par-dessus l'erreur du jour lui rend la bulle, le temps d'être lue écoulé.
  useEffect(() => {
    if (!ligneErreur || !ligneAt || pauseEnCours) return undefined;
    const reste = ligneAt + OLU_PREMIERE_FOIS_MS - Date.now();
    if (reste <= 0) return undefined;
    const timer = setTimeout(() => setRelecture((n) => n + 1), reste + 20);
    return () => clearTimeout(timer);
  }, [ligneErreur, ligneAt, pauseEnCours]);

  let affichee = line
    ? { id: line.id, texte: line.texte, expression: line.expression, moment: line.moment }
    : null;
  // En pause, le temps de la ligne est gelé : on compte jusqu'au début de la pause.
  const maintenantVu = pauseEnCours && pauseRef.current ? pauseRef.current.debut : Date.now();
  if (ligneErreur && (!line || maintenantVu >= ligneAt + OLU_PREMIERE_FOIS_MS)) {
    affichee = ligneErreur;
  }
  const ligneDuFil = line
    ? {
        id: line.id,
        texte: line.texte,
        expression: line.expression,
        moment: line.moment,
        evenement: line.evenement || null,
        equipeEvt: line.equipeEvt ?? null,
      }
    : null;
  return { line: affichee, ligneDuFil, speakerName, frozen };
}
