import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../../styles/gl-trouvaille.css';
import { useGlOverlay } from '../../utils/glOverlayQueue.js';
import { GL_TABLE_COULEURS } from '../../utils/glTableDeJeu.js';

/** Durée du vol de la page, de sa zone au carnet. */
export const PAGE_ARRACHEE_MS = 1600;
/** Largeur de la feuille : 6 % de la largeur du plateau. */
export const PAGE_ARRACHEE_LARGEUR = 0.06;
/** Repère posé sur la cible du vol (bouton du tiroir sur la tablette, carnet au tableau). */
export const CIBLE_DE_LA_PAGE = 'data-gl-cible-page';

const ETATS_TROUVES = new Set(['trouvee', 'reparee']);

/**
 * Qui trouve quoi : la page passée à « trouvée » (ou « réparée ») depuis la lecture d'avant,
 * quand l'oiseau dit « page trouvée » avec un nouvel instant. Fonction pure.
 * @returns {{ zoneKey: string, rang: number, x: number, y: number, equipeId: number|null }|null}
 *   x, y en % du plateau (centre public de la zone) ; `rang` de la page dans le carnet (−1 sans)
 */
export function pageQuiVientDEtreTrouvee(avant, carnet) {
  const kraa = carnet?.kraa;
  if (!avant || !kraa || kraa.etat !== 'page_trouvee' || !kraa.at || kraa.at === avant.at) {
    return null;
  }
  const pages = Array.isArray(carnet.pages) ? carnet.pages : [];
  const rang = pages.findIndex(
    (p) => ETATS_TROUVES.has(p?.etat) && !ETATS_TROUVES.has(avant.etats.get(p.zoneKey)),
  );
  const page = pages[rang];
  const centre = page?.contour || { x: kraa.x, y: kraa.y };
  if (!Number.isFinite(Number(centre.x)) || !Number.isFinite(Number(centre.y))) return null;
  return {
    zoneKey: page?.zoneKey || `kraa-${kraa.at}`,
    rang,
    x: Math.max(0, Math.min(1, Number(centre.x))) * 100,
    y: Math.max(0, Math.min(1, Number(centre.y))) * 100,
    equipeId: page?.trouveePar?.id != null ? Number(page.trouveePar.id) : null,
  };
}

/** L'éclat de l'arrivée : le jeton (ou le bouton du tiroir) grossit et s'entoure d'or (ms). */
const ECLAT_MS = 700;
/** Le jeton de la page qui arrive reste éteint jusqu'à elle, et au plus ce temps (ms). */
const JETON_ETEINT_MAX_MS = 8000;

/** Où va la page : son propre jeton au tableau, sinon le bouton qui contient le carnet. */
function butDeLaPage(rang) {
  const carnetVu = document.querySelector(`[${CIBLE_DE_LA_PAGE}]`);
  const jeton = carnetVu?.querySelectorAll('[data-gl-jeton]')[rang] || null;
  return { but: jeton || carnetVu, jeton };
}

function faireBriller(el) {
  el?.animate?.(
    [
      { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
      {
        transform: 'scale(1.3)',
        boxShadow: `0 0 0.7em 0.35em ${GL_TABLE_COULEURS.laiton[0]}`,
        offset: 0.4,
      },
      { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
    ],
    { duration: ECLAT_MS, easing: 'ease-out' },
  );
}

const lecture = (carnet) => ({
  at: carnet?.kraa?.at || null,
  etats: new Map((carnet?.pages || []).map((p) => [p?.zoneKey, p?.etat])),
});

/**
 * La page s'arrache du paysage (table de jeu, lot ecrans-10, étape 4) : quand une équipe trouve
 * une page, une feuille de parchemin au bord déchiré sort du centre de la zone et vole en arc
 * jusqu'au carnet — le bouton du tiroir « L'équipe » sur la tablette (il contient le carnet),
 * le jeton de la page au tableau (repère `data-gl-cible-page`). Le jeton reste éteint jusqu'à elle,
 * puis s'allume et brille. 1,6 s ; mouvement réduit : la feuille paraît à l'arrivée et s'estompe.
 *
 * Jouée une fois par page trouvée, sur la tablette de l'équipe qui trouve et au tableau, jamais
 * sur la tablette d'une autre équipe. Jamais au-dessus d'une question : la feuille prend son
 * tour dans la file des surcouches (rang « gain ») et attend qu'une question ou un retour se
 * ferme ; une question qui arrive en plein vol passe devant, la feuille repart ensuite.
 * Décorative (`aria-hidden`), sans texte.
 *
 * @param {object} props
 * @param {object|null} props.carnet le carnet servi (`kraa`, `pages`)
 * @param {number|null} [props.equipeId] l'équipe de cette tablette (`null` au tableau)
 * @param {boolean} [props.projection] au tableau : la feuille vole pour toute la classe
 * @param {boolean} [props.bloquee] une question du plateau est ouverte
 */
export function GLPageArrachee({
  carnet,
  equipeId = null,
  projection = false,
  bloquee = false,
  prefersReducedMotion = false,
}) {
  const ancreRef = useRef(null);
  const avantRef = useRef(null);
  const jouees = useRef(new Set());
  const [attente, setAttente] = useState(null);
  const [vol, setVol] = useState(null);

  const cle = `${carnet?.kraa?.at || ''}|${(carnet?.pages || [])
    .map((p) => `${p?.zoneKey}:${p?.etat}`)
    .join(',')}`;
  // Avant la peinture : le jeton de la page ne s'allume pas une image trop tôt.
  useLayoutEffect(() => {
    const avant = avantRef.current;
    avantRef.current = lecture(carnet);
    const trouvee = pageQuiVientDEtreTrouvee(avant, carnet);
    if (!trouvee || jouees.current.has(trouvee.zoneKey)) return;
    if (!projection && (equipeId == null || trouvee.equipeId !== Number(equipeId))) return;
    jouees.current.add(trouvee.zoneKey);
    setAttente(trouvee);
    // Le carnet se relit à chaque évènement : seule la clé dit qu'il a changé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  useLayoutEffect(() => {
    if (!attente || prefersReducedMotion) return undefined;
    const eteint = { opacity: 0.2, filter: 'grayscale(1)' };
    const retenue = butDeLaPage(attente.rang).jeton?.animate?.([eteint, eteint], {
      duration: JETON_ETEINT_MAX_MS,
    });
    return () => retenue?.cancel?.();
  }, [attente, prefersReducedMotion]);

  const sonTour = useGlOverlay('gain', Boolean(attente) && !bloquee);

  // Son tour venu : la feuille part de la zone et vise le carnet (positions lues à l'instant).
  useLayoutEffect(() => {
    if (!sonTour || !attente) {
      setVol(null);
      return undefined;
    }
    const ancre = ancreRef.current;
    const depart = ancre?.getBoundingClientRect?.();
    const plateau = ancre?.parentElement?.getBoundingClientRect?.();
    const { but } = butDeLaPage(attente.rang);
    const cible = but?.getBoundingClientRect?.();
    const largeur = Math.max(24, (plateau?.width || 0) * PAGE_ARRACHEE_LARGEUR);
    const x0 = depart?.left || 0;
    const y0 = depart?.top || 0;
    const x1 = cible ? cible.left + cible.width / 2 : x0;
    const y1 = cible ? cible.top + cible.height / 2 : y0 - 2 * largeur;
    setVol({ cle: attente.zoneKey, x0, y0, dx: x1 - x0, dy: y1 - y0, largeur, cible: !!cible });
    const t = setTimeout(() => {
      setAttente(null);
      if (!prefersReducedMotion) faireBriller(but);
    }, PAGE_ARRACHEE_MS);
    return () => clearTimeout(t);
  }, [sonTour, attente, prefersReducedMotion]);

  const ancre = attente ? (
    <span
      ref={ancreRef}
      className="gl-page-arrachee__ancre"
      data-testid="gl-page-arrachee-ancre"
      aria-hidden="true"
      style={{ '--gl-page-x': `${attente.x}%`, '--gl-page-y': `${attente.y}%` }}
    />
  ) : null;
  if (!vol || typeof document === 'undefined') return ancre;
  // Hors de `.gl-table` (portail) : la couleur du parchemin et de l'encre suit la feuille.
  const masque = `gl-page-dechiree-${String(vol.cle).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const feuille = (
    <div
      key={vol.cle}
      className={`gl-page-arrachee${prefersReducedMotion ? ' gl-page-arrachee--reduite' : ''}`}
      data-testid="gl-page-arrachee"
      data-zone-key={vol.cle}
      data-cible={vol.cible ? 'carnet' : 'aucune'}
      aria-hidden="true"
      style={{
        '--gl-page-x0': `${vol.x0}px`,
        '--gl-page-y0': `${vol.y0}px`,
        '--gl-page-dx': `${vol.dx}px`,
        '--gl-page-dy': `${vol.dy}px`,
        '--gl-page-l': `${vol.largeur}px`,
        '--gl-page-papier': GL_TABLE_COULEURS.parchemin,
        '--gl-page-encre': GL_TABLE_COULEURS.encreDouce,
      }}
    >
      <svg viewBox="0 0 30 40" className="gl-page-arrachee__svg" focusable="false">
        <defs>
          <mask id={masque}>
            <path
              fill="white"
              d="M2 3 L 6 1.5 L 10 3 L 14 1 L 18 2.6 L 22 1.2 L 26 2.8 L 28.5 2 L 28 10 L 29 16 L 27.8 23 L 29 30 L 28 38 L 24 39 L 20 37.6 L 16 39.2 L 12 37.8 L 8 39 L 4 37.5 L 1.5 38 L 2 30 L 1 23 L 2.2 16 L 1 9 Z"
            />
          </mask>
        </defs>
        <g mask={`url(#${masque})`}>
          <rect className="gl-page-arrachee__papier" width="30" height="40" />
          <path
            className="gl-page-arrachee__lignes"
            d="M6 10 H 24 M 6 15 H 24 M 6 20 H 22 M 6 25 H 24 M 6 30 H 18"
          />
        </g>
      </svg>
    </div>
  );
  return (
    <>
      {ancre}
      {createPortal(feuille, document.body)}
    </>
  );
}
