import { DepartEnDouceur } from '../../shared/components/DepartEnDouceur.jsx';
import { glOverlayQueue } from '../utils/glOverlayQueue.js';
import { jouerLeParchemin } from '../hooks/useGlParchemin.js';
import '../styles/gl-depart.css';

/** Une fenêtre du jeu s'efface (ms). */
export const DEPART_GL_MS = 220;
/** Une page de Sélène se renroule, puis son voile s'efface (ms). */
export const DEPART_PAGE_MS = 380;
/** Hauteur de la baguette (px) : miroir de `gl-parchemin.css`. */
const BAGUETTE = 16;

/** Le jeu passe : rien ne reste, même en train de s'effacer, au-dessus de ces surcouches. */
const DU_JEU = new Set(['question', 'peripetie', 'retour']);

/** La page se renroule de ce qu'on en voit jusqu'au haut de l'écran. */
function renrouler(papier) {
  const { top } = papier.getBoundingClientRect();
  const hauteur = papier.offsetHeight;
  const haut = Math.max(0, Math.min(hauteur, -top));
  const bas = Math.max(haut, Math.min(hauteur, window.innerHeight - top));
  jouerLeParchemin(
    papier,
    () => [
      { t: 0, y: bas },
      { t: DEPART_PAGE_MS * 0.65, y: Math.min(bas, haut + BAGUETTE) },
      { t: DEPART_PAGE_MS * 0.8, y: haut },
    ],
    { fill: 'forwards' },
  );
}

/**
 * Le départ en douceur (`DepartEnDouceur`), avec la règle du jeu : une question, une péripétie ou un
 * retour qui arrive ne laisse rien au-dessus d'eux. `papier` : une page de Sélène se renroule.
 *
 * @param {object} p
 * @param {string} p.racine sélecteur de ce qui s'efface, ancêtre de ce repère
 * @param {number} [p.ms]
 * @param {string} [p.papier] sélecteur, dans la racine, d'une page qui se renroule
 * @param {string} [p.sans] sélecteur de ce que la copie ne reprend pas
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLDepart({ racine, ms, papier = '', sans = '', queue = glOverlayQueue }) {
  const habiller = (copie) => {
    const page = copie.querySelector(papier);
    if (page) renrouler(page);
    return !!page;
  };
  return (
    <DepartEnDouceur
      racine={racine}
      ms={ms ?? (papier ? DEPART_PAGE_MS : DEPART_GL_MS)}
      sans={sans}
      permis={() => !DU_JEU.has(queue.activeKind())}
      abonner={queue.subscribe}
      habiller={papier ? habiller : null}
    />
  );
}
