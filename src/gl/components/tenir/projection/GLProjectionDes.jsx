import { useEffect, useRef, useState } from 'react';
import { GLDiceCube } from '../../GLDiceCube.jsx';
import { useGlSonDesDes } from '../../../hooks/useGlTourSons.js';
import { useSortieDouce } from '../../../hooks/useGlTransitions.js';
import { useGlOverlay, glOverlayQueue } from '../../../utils/glOverlayQueue.js';
import {
  additionDuJet,
  nombreSousLesDes,
  texteDuDeGris,
} from '../../../utils/glProjectionMoments.js';

/** Roulement des dés tirés par l'application (ms). */
export const DES_ROULEMENT_MS = 1200;
/** Les faces posées restent à l'écran (ms). */
export const DES_RESULTAT_MS = 2000;
/** Des dés qui n'ont pas trouvé leur place (question, péripétie) sont oubliés (ms). */
export const DES_ATTENTE_MAX_MS = 10000;

/**
 * Les dés du tour, en grand sur le plateau de la projection (lot L4a ; audit du 14/12/2026, T6 et
 * § 5.3) : la classe voit le tirage.
 *
 * - `jet` (`dernierJet`) : mode `serveur`, les cubes roulent `DES_ROULEMENT_MS` puis retombent
 *   sur les faces tirées ; mode `physique`, les faces sont posées tout de suite (le prof a saisi
 *   le jet des vrais dés). Elles restent `DES_RESULTAT_MS`. Le tirage est déjà fait par le
 *   serveur : l'animation ne décide rien.
 * - `deGris` (`dernierDeGris`) : un cube gris qui montre la face tirée (jamais le total, bonus du
 *   plateau compris).
 * - Aucun texte (30/12/2026) : les faces suffisent. Un nombre seul (`nombreSousLesDes`) quand
 *   l'avance réelle ne s'y lit pas ; l'addition et la phrase du voile restent dites à un lecteur
 *   d'écran.
 * - `reducedMotion` : aucun roulement, l'état final tout de suite.
 *
 * Une surcouche de la file (`des`) : elle attend sa place, une question ou une péripétie la ferme
 * d'office, et des dés qui attendent plus de `DES_ATTENTE_MAX_MS` sont oubliés (aucune attente
 * sans sortie). `onFini` est appelé une fois par jet : montré, fermé d'office ou oublié.
 *
 * Les dés entrent et sortent en fondu ; la sortie se joue après `onFini`, qu'elle ne retarde pas, et
 * se coupe dès qu'une autre surcouche se montre (`useSortieDouce`).
 *
 * Ne choisit pas quoi montrer : le parent ne passe qu'un jet jamais vu (première lecture de la
 * projection comprise, cf. `GLProjectionMoments`).
 *
 * @param {object} p
 * @param {null|{ id: number, faces: number[], total: number, mode: string, unDe: boolean }} p.jet
 * @param {null|{ id: number, face: number|null, avance: number }} [p.deGris] montré quand il
 *   n'y a pas de jet
 * @param {boolean} [p.reducedMotion]
 * @param {string|null} [p.people] peuple de l'équipe qui lance : le bois ou le verre des dés
 * @param {Function} [p.onFini]
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionDes({
  jet = null,
  deGris = null,
  reducedMotion = false,
  people = null,
  onFini = null,
  queue = glOverlayQueue,
}) {
  const courant = jet ? { type: 'jet', ...jet } : deGris ? { type: 'gris', ...deGris } : null;
  const cle = courant ? `${courant.type}:${courant.id}` : '';
  const onFiniRef = useRef(onFini);
  onFiniRef.current = onFini;
  // `onFini` une seule fois par jet, quelle que soit la sortie.
  const finiRef = useRef('');
  const finir = useRef(() => {});
  finir.current = () => {
    if (!cle || finiRef.current === cle) return;
    finiRef.current = cle;
    onFiniRef.current?.(courant);
  };
  const visible = useGlOverlay('des', !!courant, {
    onEvict: () => finir.current(),
    queue,
  });
  // Le dé gris roule s'il a une face à montrer ; sans face, le nombre seul, tout de suite.
  const roule =
    !!courant &&
    !reducedMotion &&
    (courant.type === 'gris' ? courant.face != null : jet?.mode === 'serveur');
  // `roule` puis `pose` ; `null` tant que les dés ne sont pas montrés.
  // L'étape porte la clé de ses dés : celle d'un jet fini ne vaut pas pour le suivant.
  const [etat, setEtat] = useState(null);
  const etape = etat?.cle === cle ? etat.nom : null;

  useEffect(() => {
    if (!cle) return undefined;
    if (!visible) {
      setEtat(null);
      const oubli = setTimeout(() => finir.current(), DES_ATTENTE_MAX_MS);
      return () => clearTimeout(oubli);
    }
    setEtat({ cle, nom: roule ? 'roule' : 'pose' });
    const timers = [];
    const pose = roule ? DES_ROULEMENT_MS : 0;
    if (roule) timers.push(setTimeout(() => setEtat({ cle, nom: 'pose' }), pose));
    timers.push(setTimeout(() => finir.current(), pose + DES_RESULTAT_MS));
    return () => timers.forEach(clearTimeout);
  }, [cle, visible, roule]);

  // Les dés sonnent en se posant ; le dé gris du voile se tait.
  useGlSonDesDes({
    surface: 'projection',
    pose: jet && visible && etape === 'pose' ? jet.id : null,
    people,
  });

  const { contenu, sort } = useSortieDouce(
    courant && visible && etape ? { ...courant, etape } : null,
    {
      kind: 'des',
      queue,
    },
  );

  if (!contenu) return null;
  return (
    <DesPoses
      des={contenu}
      sort={sort}
      reducedMotion={reducedMotion}
      key={`${contenu.type}:${contenu.id}`}
    />
  );
}

/** Les cubes et leur nombre, à l'étape donnée ; `sort` : ils s'en vont. */
function DesPoses({ des: courant, sort, reducedMotion }) {
  const enRoulement = courant.etape === 'roule';
  // Sans face lisible (jet ancien), aucun cube : le total seul (dé gris : l'avance seule).
  const faces =
    courant.type === 'gris' ? (courant.face != null ? [courant.face] : []) : courant.faces || [];
  const nombre = nombreSousLesDes(courant);
  const texte = courant.type === 'gris' ? texteDuDeGris(courant.avance) : additionDuJet(courant);
  return (
    <section
      className={`gl-projection-des${courant.type === 'gris' ? ' gl-projection-des--gris' : ''}${
        reducedMotion ? ' is-reduit' : ''
      }${sort ? ' is-sortie' : ''}`}
      data-testid="gl-projection-des"
      data-type={courant.type}
      data-mode={courant.type === 'jet' ? courant.mode : undefined}
      data-etape={courant.etape}
      aria-live="polite"
      aria-hidden={sort ? 'true' : undefined}
    >
      <div className="gl-projection-des__cubes">
        {faces.map((f, i) => (
          <GLDiceCube
            key={`${courant.id}-${i}`}
            value={enRoulement ? null : f}
            rolling={enRoulement}
            staggerIndex={i}
          />
        ))}
      </div>
      {/* Rien ne se dit avant la fin du roulement. */}
      {enRoulement ? null : (
        <>
          <p className="gl-visually-hidden" data-testid="gl-projection-des-texte">
            {texte}
          </p>
          {nombre ? (
            <p
              className="gl-projection-des__nombre"
              aria-hidden="true"
              data-testid="gl-projection-des-nombre"
            >
              {nombre}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
