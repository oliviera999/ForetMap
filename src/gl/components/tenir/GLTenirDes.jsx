import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GLDiceCube } from '../GLDiceCube.jsx';
import { GL_BOARD_HOP_MAX_CASES } from '../../utils/glBoardHops.js';

/**
 * Les dés de l'équipe, sur sa tablette (chantier « recette », lot des-1, DEC-130).
 *
 * Ordre d'un jet : les cubes roulent (dés tirés par l'application), retombent sur les faces
 * servies ; puis le pion avance ; puis seulement la carte du moment reprend (« Vous avancez de
 * {n} cases : {case}. » et le geste suivant). Rien ne s'écrit sous les dés, les faces suffisent :
 * l'addition n'est dite qu'à un lecteur d'écran, et le total ne s'écrit que s'il n'est pas celui
 * des faces (`totalHorsDesDes`).
 * Le tirage est fait par le serveur : l'animation ne décide rien, elle montre l'évènement
 * `dice_roll` de l'équipe tel qu'il est servi — sur l'appareil qui a lancé comme sur un autre
 * appareil de la même équipe (temps réel).
 */

/** Roulement des dés tirés par l'application, compté depuis le toucher (ms). */
export const TENIR_DES_ROULEMENT_MS = 1000;
/** Les faces connues, les cubes roulent encore au moins ce temps (ms). */
export const TENIR_DES_ROULEMENT_APRES_MS = 400;
/** Les faces posées, avant que le pion n'avance (ms). */
export const TENIR_DES_RESULTAT_MS = 1200;
/**
 * Un saut du pion d'une case à la suivante (ms) : la durée d'un pas du plateau
 * (`MAP_VIEW_MASCOT_MOVE_MS`, `src/shared/mascot/mapViewMascotMotion.js`). Recopiée ici ;
 * `tests-ui/gl/GLTenirDes.test.jsx` vérifie que les deux valeurs sont égales.
 */
export const TENIR_DES_SAUT_MS = 550;
/** Le pion avance : au plus ce temps avant le geste suivant (ms). */
export const TENIR_DES_PION_MAX_MS = 3000;
/** Le toucher fait, aucun jet n'est arrivé : les cubes s'arrêtent d'eux-mêmes (ms). */
export const TENIR_DES_ATTENTE_MAX_MS = 15000;

/** Champs de la position d'une équipe sur le plateau, retenus pendant les dés. */
const CHAMPS_DE_POSITION = Object.freeze([
  'position_marker_id',
  'position_x_pct',
  'position_y_pct',
  'path_index',
]);

function face(v) {
  const n = Math.trunc(Number(v));
  return n >= 1 && n <= 6 ? n : null;
}

/** Le plus grand identifiant d'évènement de la liste (0 si aucun). */
export function plusGrandIdDesEvenements(events) {
  let max = 0;
  for (const e of Array.isArray(events) ? events : []) {
    const id = Number(e?.id) || 0;
    if (id > max) max = id;
  }
  return max;
}

/**
 * Le dernier jet de dés (`dice_roll`) de l'équipe `teamId`, d'identifiant supérieur à
 * `depuisId`, ou `null`. Une avance libre n'est pas un jet : aucun dé.
 *
 * @param {Array<object>} events
 * @param {number|string|null} teamId
 * @param {{ depuisId?: number }} [options]
 * @returns {null|{ id: number, beneficiaireId: number, faces: number[], total: number,
 *   mode: 'serveur'|'physique' }}
 */
export function jetDeLEquipe(events, teamId, { depuisId = 0 } = {}) {
  if (teamId == null) return null;
  const equipe = Number(teamId);
  let jet = null;
  for (const e of Array.isArray(events) ? events : []) {
    if (!e || e.eventType !== 'dice_roll' || e.teamId == null) continue;
    if (Number(e.teamId) !== equipe) continue;
    const id = Number(e.id) || 0;
    if (id <= depuisId || (jet && id <= jet.id)) continue;
    jet = { id, e };
  }
  if (!jet) return null;
  const p = jet.e.payload && typeof jet.e.payload === 'object' ? jet.e.payload : {};
  const brutes = Array.isArray(p.faces) ? p.faces : Array.isArray(p.values) ? p.values : [];
  const faces = brutes.map(face).filter((f) => f != null);
  const total = Number(p.total);
  return {
    id: jet.id,
    beneficiaireId: p.beneficiaryTeamId != null ? Number(p.beneficiaryTeamId) : equipe,
    faces,
    total: Number.isFinite(total) ? total : faces.reduce((s, f) => s + f, 0),
    mode: p.mode === 'serveur' || p.serverRoll === true ? 'serveur' : 'physique',
  };
}

/**
 * Le total servi quand il ne se lit pas sur les dés : différent de la somme des faces, ou aucune
 * face lisible. `null` sinon — les faces suffisent.
 */
export function totalHorsDesDes(jet) {
  const faces = Array.isArray(jet?.faces) ? jet.faces : [];
  const total = Number(jet?.total);
  if (!Number.isFinite(total) || total <= 0) return null;
  return faces.length && total === faces.reduce((s, f) => s + f, 0) ? null : total;
}

/**
 * Les dés, dits à un lecteur d'écran : « {a} + {b} = {total} », un seul dé « {a} ». Quand le
 * total s'écrit à part (`totalHorsDesDes`), les faces seules : il se lit juste après.
 */
export function additionDesDes(jet) {
  const faces = Array.isArray(jet?.faces) ? jet.faces : [];
  if (faces.length < 2 || totalHorsDesDes(jet) != null) return faces.join(' + ');
  return `${faces.join(' + ')} = ${faces.reduce((s, f) => s + f, 0)}`;
}

/** Le temps que le pion met à avancer de `total` cases (ms), borné. */
export function dureeDuPion(total, reducedMotion = false) {
  if (reducedMotion) return 0;
  const n = Math.abs(Math.trunc(Number(total) || 0));
  // Au-delà de l'écart des sauts, la mascotte est placée d'un coup.
  const sauts = n > GL_BOARD_HOP_MAX_CASES ? 1 : Math.max(1, n);
  return Math.min(sauts * TENIR_DES_SAUT_MS, TENIR_DES_PION_MAX_MS);
}

function positionDe(team) {
  const pos = {};
  for (const k of CHAMPS_DE_POSITION) if (team && k in team) pos[k] = team[k];
  return pos;
}

/**
 * Les dés de l'équipe sur son écran : quoi montrer, et où le pion doit rester tant que les dés
 * ne sont pas posés.
 *
 * - Un jet `dice_roll` de l'équipe plus récent que la première lecture de l'écran (un jet déjà
 *   vu à l'ouverture ne roule pas) : `roule` (dés tirés par l'application, hors mouvement
 *   réduit), `pose` (les faces, `TENIR_DES_RESULTAT_MS`), `pion` (le pion avance,
 *   `dureeDuPion`), puis plus rien : la carte du moment reprend.
 * - `attendre(n)` : l'équipe vient de toucher « Lancer les dés » ; `n` cubes roulent jusqu'à
 *   l'arrivée du jet (`TENIR_DES_ATTENTE_MAX_MS` au plus : aucune attente sans sortie).
 *   `annuler()` : le jet a été refusé.
 * - `teams` : les équipes à donner au plateau ; pendant `roule` et `pose`, l'équipe que le jet
 *   fait avancer garde la position où elle était affichée avant le jet.
 *
 * @param {object} p
 * @param {boolean} [p.pret] l'écran a lu la partie
 * @param {Array<object>|null} [p.events] évènements servis (`gameState.events`)
 * @param {number|string|null} [p.teamId]
 * @param {Array<object>|null} [p.teams] équipes servies (`gameState.teams`)
 * @param {boolean} [p.reducedMotion]
 * @returns {{ vue: null|{ id?: number, etape: string, faces: number[], nombre: number, texte: string|null,
 *   total: number|null,
 *   reduit: boolean }, teams: Array<object>|null, attendre: Function, annuler: Function }}
 */
export function useGlTenirDes({
  pret = true,
  events = null,
  teamId = null,
  teams = null,
  reducedMotion = false,
} = {}) {
  const liste = Array.isArray(events) ? events : null;
  // Première lecture de l'écran (par équipe) : les jets d'avant ne roulent pas.
  const baseRef = useRef(null);
  if (
    pret &&
    liste &&
    teamId != null &&
    (baseRef.current == null || baseRef.current.teamId !== Number(teamId))
  ) {
    baseRef.current = { teamId: Number(teamId), id: plusGrandIdDesEvenements(liste) };
  }
  const base = baseRef.current?.teamId === Number(teamId) ? baseRef.current.id : null;
  const [fini, setFini] = useState(0);
  const jet =
    base == null || !liste ? null : jetDeLEquipe(liste, teamId, { depuisId: Math.max(base, fini) });
  const [etape, setEtape] = useState(null);
  const [attente, setAttente] = useState(null);
  const attenteRef = useRef(attente);
  attenteRef.current = attente;
  const jetRef = useRef(jet);
  jetRef.current = jet;
  const reduitRef = useRef(reducedMotion);
  reduitRef.current = reducedMotion;

  const roule = (j) => !!j && j.mode === 'serveur' && !reducedMotion;
  const etapeCourante = jet
    ? etape?.id === jet.id
      ? etape.nom
      : roule(jet)
        ? 'roule'
        : 'pose'
    : null;

  const idDuJet = jet?.id ?? null;
  useEffect(() => {
    const j = jetRef.current;
    if (idDuJet == null || !j) return undefined;
    const reduit = reduitRef.current;
    const tourne = j.mode === 'serveur' && !reduit;
    const enAttente = attenteRef.current;
    const rouleMs = tourne
      ? Math.max(
          TENIR_DES_ROULEMENT_MS - (enAttente ? Date.now() - enAttente.debut : 0),
          enAttente ? TENIR_DES_ROULEMENT_APRES_MS : TENIR_DES_ROULEMENT_MS,
        )
      : 0;
    setAttente(null);
    setEtape({ id: idDuJet, nom: tourne ? 'roule' : 'pose' });
    const timers = [];
    if (tourne) timers.push(setTimeout(() => setEtape({ id: idDuJet, nom: 'pose' }), rouleMs));
    const pion = rouleMs + TENIR_DES_RESULTAT_MS;
    timers.push(setTimeout(() => setEtape({ id: idDuJet, nom: 'pion' }), pion));
    timers.push(
      setTimeout(
        () => {
          setFini((f) => Math.max(f, idDuJet));
          setEtape(null);
        },
        pion + dureeDuPion(j.total, reduit),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [idDuJet]);

  // Aucune attente sans sortie : sans jet, les cubes s'arrêtent d'eux-mêmes.
  useEffect(() => {
    if (!attente) return undefined;
    const timer = setTimeout(() => setAttente(null), TENIR_DES_ATTENTE_MAX_MS);
    return () => clearTimeout(timer);
  }, [attente]);

  // Le pion de l'équipe que le jet fait avancer reste où il était tant que les dés roulent et
  // que les faces se lisent ; il avance ensuite (étape `pion`).
  const retient = etapeCourante === 'roule' || etapeCourante === 'pose';
  const vuesRef = useRef(new Map());
  const retenueRef = useRef(null);
  if (retient && retenueRef.current?.jetId !== jet.id) {
    const pos = vuesRef.current.get(jet.beneficiaireId);
    retenueRef.current = { jetId: jet.id, teamId: jet.beneficiaireId, pos: pos || null };
  }
  const retenue = retient ? retenueRef.current : null;
  // La position retenue est un objet stable le temps d'un jet (une nouvelle retenue, un autre).
  const posRetenue = retenue?.pos || null;
  const retenueId = posRetenue ? retenue.teamId : null;
  const listeEquipes = Array.isArray(teams) ? teams : null;
  const teamsAffichees = useMemo(() => {
    if (!listeEquipes || !posRetenue) return teams;
    return listeEquipes.map((t) => (Number(t?.id) === retenueId ? { ...t, ...posRetenue } : t));
  }, [teams, listeEquipes, retenueId, posRetenue]);
  // Ce que le plateau montre, hors de l'équipe retenue : la position de départ d'un prochain jet.
  useEffect(() => {
    if (!listeEquipes) return;
    for (const t of listeEquipes) {
      const id = Number(t?.id);
      if (!Number.isFinite(id) || id === retenueId) continue;
      vuesRef.current.set(id, positionDe(t));
    }
  }, [listeEquipes, retenueId]);

  const attendre = useCallback((nombre = 2) => {
    setAttente({ debut: Date.now(), nombre: Number(nombre) === 1 ? 1 : 2 });
  }, []);
  const annuler = useCallback(() => setAttente(null), []);

  let vue = null;
  if (jet && etapeCourante) {
    const nombre = jet.faces.length || 2;
    vue = {
      id: jet.id,
      etape: etapeCourante,
      faces: jet.faces,
      nombre,
      texte: etapeCourante === 'roule' ? null : additionDesDes(jet) || null,
      total: etapeCourante === 'roule' ? null : totalHorsDesDes(jet),
      reduit: !!reducedMotion,
    };
  } else if (attente) {
    vue = {
      etape: 'attente',
      faces: [],
      nombre: attente.nombre,
      texte: null,
      total: null,
      reduit: !!reducedMotion,
    };
  }
  return { vue, teams: teamsAffichees, attendre, annuler };
}

/**
 * Les cubes, à la place du contenu de la carte du moment pendant le jet.
 * `attente` et `roule` : les cubes roulent (mouvement réduit : posés, en pointillé, sans face) ;
 * `pose` et `pion` : les faces servies, sans texte dessous (l'addition est pour un lecteur
 * d'écran) — sauf le total seul quand les dés ne le disent pas. Aucun bouton : rien à toucher.
 */
export function GLTenirDes({ vue = null }) {
  if (!vue) return null;
  const enRoulement = vue.etape === 'attente' || vue.etape === 'roule';
  const nombre = enRoulement ? Math.max(1, Number(vue.nombre) || 1) : vue.faces.length;
  const cubes = Array.from({ length: nombre }, (_, i) => (enRoulement ? null : vue.faces[i]));
  return (
    <section
      className={`gl-tenir-des${vue.reduit ? ' is-reduit' : ''}`}
      data-testid="gl-tenir-des"
      data-etape={vue.etape}
      aria-live="polite"
    >
      <div className="gl-tenir-des__cubes">
        {cubes.map((f, i) => (
          <GLDiceCube
            key={i}
            value={f}
            rolling={enRoulement && !vue.reduit}
            placeholder={enRoulement && vue.reduit}
            staggerIndex={i}
          />
        ))}
      </div>
      {/* Quand les dés sont posés seulement : jamais pendant le roulement. La section est déjà
          une région annoncée (`aria-live`). */}
      {!enRoulement && vue.texte ? (
        <p className="gl-visually-hidden" data-testid="gl-tenir-des-texte">
          {vue.texte}
        </p>
      ) : null}
      {!enRoulement && vue.total != null ? (
        <p className="gl-tenir-des__texte" data-testid="gl-tenir-des-total">
          {vue.total}
        </p>
      ) : null}
    </section>
  );
}
