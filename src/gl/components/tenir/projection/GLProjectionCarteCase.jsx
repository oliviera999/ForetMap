import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GLDepart } from '../../GLDepart.jsx';
import { GLSymboleGrave } from '../glSymbolesGraves.jsx';
import { useGlOverlay, glOverlayQueue } from '../../../utils/glOverlayQueue.js';
import { plusGrandId } from '../../../utils/glProjectionMoments.js';
import {
  CARTE_CASE_ATTENTE_MAX_MS,
  CARTE_CASE_MS,
  carteDeLaCase,
  placerCarteDeCase,
} from './glCarteDeLaCase.js';

/** Plateau et carte de repli (px), quand l'écran ne se mesure pas (tests, premier rendu). */
const PLATEAU_REPLI = Object.freeze({ w: 1000, h: 560 });
const CARTE_REPLI = Object.freeze({ w: 340, h: 150 });
/** Rayon de l'anneau doré autour de la case (px de repli : la case mesurée le remplace). */
const ANNEAU_REPLI = 18;

/** Un saut de pion d'une case (ms) : le pas de `useGLBoardMascotMotion`. */
const PION_CASE_MS = 550;
const delaiDuPionParDefaut = (cases) =>
  Math.min(12, Math.max(1, Math.trunc(Math.abs(Number(cases) || 0)) || 1)) * PION_CASE_MS + 300;

function rectDans(el, origine) {
  const r = el?.getBoundingClientRect?.();
  if (!r || !(r.width > 0) || !(r.height > 0)) return null;
  return {
    left: r.left - origine.left,
    top: r.top - origine.top,
    right: r.right - origine.left,
    bottom: r.bottom - origine.top,
  };
}

/**
 * La carte de la case en projection (lot `case-1`, `DEC-138`) : quand une équipe arrive sur une
 * case par son jet, par la case de plus d'une bonne réponse ou par le vent de la caravane, la
 * classe lit sur le plateau le nom de la case, sa description et son effet. Lecture seule et
 * pilotée, toutes surfaces. Montée par `GLProjectionView` dans la cellule du plateau.
 *
 * - **Quand** (`carteDeLaCase`) : après les dés et l'avance du pion (`jetFiniJusqua`, `DEC-130`) ;
 *   jamais sur une case question, au départ, au camp, avec une péripétie, ni pour une équipe
 *   posée par un sort. La première lecture ne montre rien (ce qui était déjà dans la partie est vu).
 * - **Où** (`placerCarteDeCase`) : accrochée à la case (anneau doré, trait de rappel), du côté
 *   opposé au pion, jamais par-dessus un pion, jamais hors du plateau ; 18 em de large au plus.
 * - **Combien de temps** : `CARTE_CASE_MS`, ou jusqu'au geste suivant de l'équipe (un évènement du
 *   journal, ou `geste` qui passe à vrai : fouille ou sonde armée, « Nous avons fini ») ; en
 *   pilotée, un toucher la ferme. Mouvement réduit : même durée, sans animation (CSS).
 * - **File des surcouches** : rang `case`, une aide — une question ou une péripétie la ferme
 *   d'office ; une carte qui n'a pas sa place en `CARTE_CASE_ATTENTE_MAX_MS` est oubliée (aucune
 *   attente sans sortie). Olu se tait pendant (`OLU_SE_TAIT`).
 *
 * @param {object} p
 * @param {boolean} p.pret la projection a lu la partie et le tour
 * @param {Array<object>} [p.events] évènements de la partie
 * @param {Array<object>} [p.markers] cases du chapitre
 * @param {number} [p.jetFiniJusqua] dernier jet joué en entier par la projection (`Infinity`
 *   quand elle n'anime pas les dés)
 * @param {boolean} [p.pionAttendu] la projection a déjà attendu le pion avec les dés (au tableau,
 *   animé) : la carte ne l'attend pas une seconde fois
 * @param {boolean} [p.animer] le pion s'anime (mouvement non réduit)
 * @param {boolean} [p.geste] geste suivant de l'équipe en cours (fouille ou sonde armée…)
 * @param {boolean} [p.pilotee] projection pilotée : un toucher ferme la carte
 * @param {boolean} [p.table] table de jeu allumée (symbole gravé)
 * @param {Function} [p.delaiDuPion] `(cases) => ms`
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionCarteCase({
  pret = false,
  events = [],
  markers = [],
  jetFiniJusqua = Number.POSITIVE_INFINITY,
  pionAttendu = false,
  animer = true,
  geste = false,
  pilotee = false,
  table = false,
  delaiDuPion = delaiDuPionParDefaut,
  queue = glOverlayQueue,
}) {
  // Plus grand identifiant lu à la première lecture : ce qui était déjà là est vu.
  const [base, setBase] = useState(null);
  useEffect(() => {
    if (pret && base == null) setBase(plusGrandId(events));
  }, [pret, events, base]);
  const carte = useMemo(
    () => (base == null ? null : carteDeLaCase({ events, markers, depuisId: base })),
    [base, events, markers],
  );
  const cle = carte?.cle || '';
  const [fermees, setFermees] = useState(() => new Set());
  const fermer = useCallback((c) => {
    if (!c) return;
    setFermees((s) => (s.has(c) ? s : new Set([...s, c])));
  }, []);

  // Les dés et le pion d'abord (`DEC-130`).
  const enAttenteDuJet = !!carte && carte.jetId > 0 && carte.jetId > jetFiniJusqua;
  const pionDejaAttendu = !animer || (pionAttendu && carte?.source === 'jet');
  const [pionArrive, setPionArrive] = useState('');
  const delaiRef = useRef(delaiDuPion);
  delaiRef.current = delaiDuPion;
  const cases = carte?.cases ?? 0;
  useEffect(() => {
    if (!cle || enAttenteDuJet) return undefined;
    if (pionDejaAttendu) {
      setPionArrive(cle);
      return undefined;
    }
    const timer = setTimeout(() => setPionArrive(cle), delaiRef.current(cases));
    return () => clearTimeout(timer);
  }, [cle, enAttenteDuJet, pionDejaAttendu, cases]);

  const prete =
    !!carte && !carte.fermee && !fermees.has(cle) && !enAttenteDuJet && pionArrive === cle;
  const cleRef = useRef(cle);
  cleRef.current = cle;
  const visible = useGlOverlay('case', prete, {
    onEvict: () => fermer(cleRef.current),
    queue,
  });

  // Montrée : `CARTE_CASE_MS` ; prête sans place dans la file : oubliée après l'attente maximale.
  useEffect(() => {
    if (!prete) return undefined;
    const timer = setTimeout(
      () => fermer(cle),
      visible ? CARTE_CASE_MS : CARTE_CASE_ATTENTE_MAX_MS,
    );
    return () => clearTimeout(timer);
  }, [prete, visible, cle, fermer]);

  // Le geste suivant : `geste` qui passe à vrai pendant que la carte est montrée (une sonde armée
  // d'office à l'arrivée ne la ferme pas : elle était là avant).
  const gesteAvant = useRef(geste);
  useEffect(() => {
    const avant = gesteAvant.current;
    gesteAvant.current = geste;
    if (visible && geste && !avant) fermer(cle);
  }, [geste, visible, cle, fermer]);

  const montree = visible && prete;
  const coucheRef = useRef(null);
  const carteRef = useRef(null);
  const [place, setPlace] = useState(null);
  const markerId = carte?.markerId ?? null;
  const cx = carte?.x ?? 50;
  const cy = carte?.y ?? 50;
  const placer = useCallback(() => {
    const couche = coucheRef.current;
    const boite = couche?.getBoundingClientRect?.();
    const mesure = !!boite && boite.width > 0 && boite.height > 0;
    const plateau = mesure ? { w: boite.width, h: boite.height } : PLATEAU_REPLI;
    const origine = mesure ? boite : { left: 0, top: 0 };
    const r = carteRef.current?.getBoundingClientRect?.();
    const taille = r && r.width > 0 && r.height > 0 ? { w: r.width, h: r.height } : CARTE_REPLI;
    const cellule = couche?.parentElement || null;
    const repere =
      mesure && cellule && markerId != null
        ? rectDans(cellule.querySelector(`[data-marker-id="${markerId}"]`), origine)
        : null;
    const centre = repere
      ? { x: (repere.left + repere.right) / 2, y: (repere.top + repere.bottom) / 2 }
      : { x: (cx / 100) * plateau.w, y: (cy / 100) * plateau.h };
    const rayon = repere
      ? Math.max(repere.right - repere.left, repere.bottom - repere.top) * 0.75
      : ANNEAU_REPLI;
    const pions = mesure
      ? [...(cellule?.querySelectorAll?.('.gl-board-mascot') || [])]
          .map((el) => rectDans(el, origine))
          .filter(Boolean)
      : [];
    // L'écart laisse la place du pion qui vient d'arriver, debout sur la case.
    const demiPion = pions.reduce((m, p) => {
      const dedans = p.left <= centre.x && centre.x <= p.right;
      return dedans ? Math.max(m, Math.max(centre.x - p.left, p.right - centre.x)) : m;
    }, 0);
    const ecart = Math.max(rayon + 8, demiPion + 8);
    const pl = placerCarteDeCase({ centre, plateau, carte: taille, ecart, pions });
    const pct = (v, total) => (total > 0 ? (v / total) * 100 : 0);
    setPlace({
      left: pct(pl.left, plateau.w),
      top: pct(pl.top, plateau.h),
      cote: pl.cote,
      vers: pl.vers,
      centre: { x: pct(centre.x, plateau.w), y: pct(centre.y, plateau.h) },
      ancre: { x: pct(pl.ancre.x, plateau.w), y: pct(pl.ancre.y, plateau.h) },
      rayon: pct(rayon, plateau.w),
    });
  }, [markerId, cx, cy]);
  useLayoutEffect(() => {
    if (!montree) {
      setPlace(null);
      return undefined;
    }
    placer();
    // Le plateau se recalcule après la fenêtre (calque d'ajustement, rapport de la peinture) : la
    // carte se replace à l'image suivante, chaque fois que la cellule ou le calque changent.
    let image = 0;
    const replacer = () => {
      if (image) cancelAnimationFrame(image);
      image = requestAnimationFrame(() => {
        image = 0;
        placer();
      });
    };
    window.addEventListener('resize', replacer);
    const cellule = coucheRef.current?.parentElement || null;
    const observateur =
      typeof ResizeObserver === 'function' && cellule ? new ResizeObserver(replacer) : null;
    if (observateur) {
      observateur.observe(cellule);
      const calque = cellule.querySelector('.gl-board-fit-layer');
      if (calque) observateur.observe(calque);
    }
    return () => {
      if (image) cancelAnimationFrame(image);
      window.removeEventListener('resize', replacer);
      observateur?.disconnect();
    };
  }, [montree, cle, placer]);

  if (!montree) return null;
  const Corps = pilotee ? 'button' : 'div';
  // Des propriétés personnalisées seulement : la feuille décide (`gl-tenir.css`).
  const style = place
    ? { '--gl-cc-left': `${place.left}%`, '--gl-cc-top': `${place.top}%` }
    : { '--gl-cc-left': '0%', '--gl-cc-top': '0%' };
  return (
    <div
      ref={coucheRef}
      className="gl-projection-carte-case"
      data-testid="gl-projection-carte-case"
      data-source={carte.source}
      data-cote={place?.cote}
      data-vers={place?.vers}
      data-marker-id={carte.markerId}
    >
      {place ? (
        <>
          <svg className="gl-projection-carte-case__trait" aria-hidden="true" focusable="false">
            <line
              x1={`${place.centre.x}%`}
              y1={`${place.centre.y}%`}
              x2={`${place.ancre.x}%`}
              y2={`${place.ancre.y}%`}
            />
          </svg>
          <span
            className="gl-projection-carte-case__anneau"
            aria-hidden="true"
            data-testid="gl-projection-carte-case-anneau"
            style={{
              '--gl-cc-x': `${place.centre.x}%`,
              '--gl-cc-y': `${place.centre.y}%`,
              '--gl-cc-diametre': `${place.rayon * 2}%`,
            }}
          />
        </>
      ) : null}
      <Corps
        ref={carteRef}
        {...(pilotee
          ? {
              type: 'button',
              onClick: () => fermer(cle),
              'data-testid': 'gl-projection-carte-case-fermer',
            }
          : { role: 'status' })}
        className={`gl-projection-carte-case__carte${
          pilotee ? ' gl-projection-carte-case__carte--pilotee' : ''
        }${place ? '' : ' is-mesure'}`}
        style={style}
        aria-live="polite"
      >
        <strong
          className="gl-projection-carte-case__titre"
          data-testid="gl-projection-carte-case-titre"
        >
          <span className="gl-projection-carte-case__symbole" aria-hidden="true">
            {table ? <GLSymboleGrave symbole={carte.symbole} /> : carte.icone}
          </span>
          <span>{carte.libelle}</span>
        </strong>
        {carte.description ? (
          <span
            className="gl-projection-carte-case__description"
            data-testid="gl-projection-carte-case-description"
          >
            {carte.description}
          </span>
        ) : null}
        {carte.effet ? (
          <span
            className="gl-projection-carte-case__effet"
            data-testid="gl-projection-carte-case-effet"
          >
            {carte.effet}
          </span>
        ) : null}
        {carte.puis ? (
          <span
            className="gl-projection-carte-case__puis"
            data-testid="gl-projection-carte-case-puis"
          >
            {carte.puis}
          </span>
        ) : null}
      </Corps>
      <GLDepart racine=".gl-projection-carte-case" queue={queue} />
    </div>
  );
}
