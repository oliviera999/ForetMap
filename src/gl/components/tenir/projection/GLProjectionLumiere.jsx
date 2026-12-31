import '../../../styles/gl-projection-moments.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCompteur } from '../../../hooks/useGlTransitions.js';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion.js';
import { glOverlayQueue, useGlOverlay } from '../../../utils/glOverlayQueue.js';
import { imageDeLaTable } from '../../../utils/glTableDeJeu.js';
import {
  LUMIERE_MOMENT_MS,
  bilanLumiereAJouer,
  texteDuBilanLumiere,
  vignettesDuBilan,
} from '../../../utils/glCartesEnPapier.js';
import { plusGrandId } from '../../../utils/glProjectionMoments.js';
import { useGlAssetsReady } from '../../GLFeuilletIllustration.jsx';

/** La jauge du moment se remplit quand les premières cartes l'atteignent (ms). */
const JAUGE_DELAI_MS = 1600;
const JAUGE_MS = 1800;

/** Ce qui est réuni, borné à ce qu'il faut pour le palier. */
function etatDeLaJauge(lumiere) {
  const palier = Math.max(1, Number(lumiere?.palier) || 1);
  return { palier, total: Math.max(0, Math.min(palier, Number(lumiere?.total) || 0)) };
}

/** Un moment Lumière qui n'a pas pu se montrer en dix secondes est oublié (ms). */
export const LUMIERE_ATTENTE_MAX_MS = 10000;

/**
 * Le moment Lumière, à la projection (chantier G&L « projection », lot `cartes-1`, `DEC-158`) :
 * quand le prof enregistre le bilan Team Spirit de la séance (évènement public `lumiere_bilan`,
 * le total de la classe, sans détail par équipe), un moment fort de 6 s — les vignettes des
 * cartes gardées (au plus 12, mélangées, des deux peuples) montent vers la jauge, puis « La
 * caravane garde {n} cartes : la Lumière grandit. ». Tant que la jauge est cachée (séances 1 à 3
 * de l'escalier), sans jauge : « La caravane garde {n} cartes. ».
 *
 * **Jamais** le nombre d'une équipe, jamais une carte retirée, jamais d'ordre entre équipes : les
 * vignettes disent « des cartes gardées », pas lesquelles ni par qui.
 *
 * Mêmes règles que les autres moments de la projection : la première lecture ne montre rien (ce
 * qui était là à l'ouverture est vu) ; une séance n'a son moment qu'une fois (un second
 * enregistrement du bilan ne le rejoue pas : le serveur ne le réémet pas, et la projection garde
 * les séances jouées) ; un seul à la fois, par la file des surcouches (`moment`) — une question
 * qui s'ouvre le ferme ; il passe par-dessus la carte « À la prochaine séance », qui reste dessous
 * et se lit ensuite. Mouvement réduit : les cartes apparaissent sans voler. Sans images, le texte
 * seul. La jauge part de ce qu'elle montrait avant ce bilan et se remplit pendant que les cartes
 * arrivent.
 *
 * @param {object} p
 * @param {boolean} [p.pret] la projection a lu la partie et le tour
 * @param {Array<object>} [p.events] évènements servis à la projection
 * @param {{ active?: boolean, total?: number, palier?: number }|null} [p.lumiere] `tour.lumiere`
 * @param {boolean} [p.suspendu] le récit se joue (lot recit-1) : le moment attend sans être oublié
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionLumiere({
  pret = false,
  events = [],
  lumiere = null,
  suspendu = false,
  queue = glOverlayQueue,
}) {
  const reduit = usePrefersReducedMotion();
  const assets = useGlAssetsReady();
  const luRef = useRef(null);
  const jouees = useRef(new Set());
  const [courant, setCourant] = useState(null);
  const { palier, total } = etatDeLaJauge(lumiere);
  const totalAvant = useRef(total);

  useEffect(() => {
    if (!pret) return;
    const liste = Array.isArray(events) ? events : [];
    const lu = luRef.current;
    luRef.current = Math.max(lu ?? 0, plusGrandId(liste));
    if (lu == null) return;
    const bilan = bilanLumiereAJouer(liste, { depuisId: lu, dejaJoues: jouees.current });
    if (!bilan) return;
    if (bilan.seance != null) jouees.current.add(bilan.seance);
    setCourant({ ...bilan, depart: totalAvant.current, ne: Date.now() });
  }, [pret, events]);
  // Après la lecture du bilan : `totalAvant` lui a donné ce que la jauge montrait jusque-là.
  useEffect(() => {
    totalAvant.current = total;
  }, [total]);

  const visible = useGlOverlay('moment', !!courant, {
    onEvict: () => setCourant(null),
    queue,
  });
  const idCourant = courant?.id ?? null;
  // Montré : il se ferme seul au bout de 6 s. En attente de sa place : oublié passé dix secondes.
  useEffect(() => {
    if (idCourant == null || (suspendu && !visible)) return undefined;
    const delai = visible ? LUMIERE_MOMENT_MS : LUMIERE_ATTENTE_MAX_MS;
    const timer = setTimeout(() => setCourant((c) => (c?.id === idCourant ? null : c)), delai);
    return () => clearTimeout(timer);
  }, [idCourant, visible, suspendu]);

  const vignettes = useMemo(() => {
    if (!courant) return [];
    return vignettesDuBilan(courant.cartesGardees, courant.id)
      .map((cle) => imageDeLaTable(cle))
      .filter(Boolean);
    // `assets` relit la médiathèque une fois l'index chargé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courant, assets]);

  if (!courant || !visible) return null;
  const jauge = lumiere?.active === true;
  return (
    <div
      className={`gl-projection-lumiere${reduit ? ' is-reduit' : ''}${jauge ? ' has-jauge' : ''}`}
      style={{ '--gl-lumiere-duree': `${LUMIERE_MOMENT_MS}ms` }}
      data-testid="gl-projection-lumiere-moment"
      data-cartes={courant.cartesGardees}
      data-reduit={reduit ? 'true' : undefined}
    >
      <div className="gl-projection-lumiere__scene">
        {jauge ? (
          <div className="gl-projection-lumiere__jauge" data-testid="gl-projection-lumiere-jauge">
            <span className="gl-projection-lumiere__jauge-titre">Lumière de la caravane</span>
            {/* Le palier franchi, la jauge repart de son début : elle ne redescend pas. */}
            <JaugeDuMoment max={palier} depart={Math.min(courant.depart, total)} total={total} />
          </div>
        ) : null}
        {vignettes.length ? (
          <ul className="gl-projection-lumiere__cartes" aria-hidden="true">
            {vignettes.map((url, i) => (
              <li
                // Les vignettes d'un même bilan ne changent pas d'ordre : l'indice suffit.
                key={`${i}:${url}`}
                className="gl-projection-lumiere__carte"
                style={{ '--i': i }}
              >
                <img
                  src={url}
                  alt=""
                  className="gl-carte-papier"
                  decoding="async"
                  draggable={false}
                  data-testid="gl-projection-lumiere-vignette"
                />
              </li>
            ))}
          </ul>
        ) : null}
        <p
          className="gl-projection-lumiere__texte"
          role="status"
          data-testid="gl-projection-lumiere-texte"
        >
          {texteDuBilanLumiere(courant.cartesGardees, jauge)}
        </p>
      </div>
    </div>
  );
}

function JaugeDuMoment({ max, depart, total }) {
  const valeur = useCompteur(total, { depart, delai: JAUGE_DELAI_MS, ms: JAUGE_MS });
  return <progress max={max} value={valeur} aria-hidden="true" />;
}
