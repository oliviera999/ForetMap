import { useEffect, useRef, useState } from 'react';
import { GLButton } from '../ui/GLButton.jsx';
import { GLPageTexteADemande as GLPageTexte } from '../GLPageTexteADemande.jsx';
import { useGlOverlay } from '../../utils/glOverlayQueue.js';
import { PARCHEMIN_FERME_MS, useGlParchemin, useMiseEnScene } from '../../hooks/useGlParchemin.js';
import { useSortieDouce, useVientDArriver } from '../../hooks/useGlTransitions.js';
import { useToucherPourPasser } from '../../hooks/useToucherPourPasser.js';
import { useSceneDuMonde } from '../../utils/glMondeDeLaTable.js';

const DUREE_S = 30;
/** Le décor se voit seul avant que le texte se déroule (ms). */
export const PERIPETIE_DECOR_MS = 700;
/** Sans décor peint, le texte n'attend que le fondu (ms). */
export const PERIPETIE_SANS_DECOR_MS = 300;

/**
 * Péripétie (« Tenir à deux », spec § 13) : affichage plein écran 30 s du texte tiré sur une
 * case événement, bouton « On passe ». Le texte vient du catalogue (`peripeties.json`) : il
 * n'est jamais réécrit ici.
 *
 * Table de jeu (lot ecrans-11, étape 4) : le panneau prend en fond la scène du monde en cours
 * (`monde`, table des scènes de `glMondeDeLaTable.js`), assombrie à 35 % ; le texte, le compte à
 * rebours et « On passe » sont posés sur une carte de parchemin. Clé absente ou biome hors
 * table : fond de parchemin. Sans `table` : l'affichage d'avant.
 *
 * `passable` (lot L4a, défaut vrai) : faux, l'écran ne fait que montrer la péripétie — la
 * projection en lecture seule. Ni bouton « On passe », ni appel à `onPasser` : à 0 s, la
 * surcouche se ferme d'elle-même, chez elle seulement (le poste du prof ou la tablette de
 * l'équipe la passent pour tous).
 *
 * Mise en scène : le décor paraît, puis la carte se déroule sur le texte ; elle se renroule en
 * partant. Un toucher montre tout de suite le texte ; une péripétie déjà là à la première lecture
 * (`pret`) s'affiche sans rien rejouer. Le compte à rebours ne l'attend pas.
 */
export function GLPeripetieOverlay({
  peripetie,
  teamName = '',
  onPasser,
  busy = false,
  table = false,
  monde = null,
  passable = true,
  pret = true,
}) {
  // Le compte à rebours appartient à une péripétie (son identifiant) : une nouvelle repart de
  // 30 s dès son premier rendu, jamais du 0 laissé par la précédente.
  const pid = peripetie ? (peripetie.id ?? '') : null;
  const [compte, setCompte] = useState({ id: pid, reste: DUREE_S });
  const reste = compte.id === pid ? compte.reste : DUREE_S;
  // Non passable : la péripétie fermée à 0 s sur cet écran (son identifiant).
  const [fermee, setFermee] = useState(null);
  useEffect(() => {
    setCompte({ id: pid, reste: DUREE_S });
    if (pid == null) return undefined;
    const t = setInterval(
      () =>
        setCompte((c) => (c.id === pid ? { id: pid, reste: c.reste > 0 ? c.reste - 1 : 0 } : c)),
      1000,
    );
    return () => clearInterval(t);
  }, [pid]);
  useEffect(() => {
    if (!peripetie || reste !== 0) return;
    if (passable) onPasser?.(peripetie);
    else setFermee(pid);
  }, [reste, peripetie, pid, onPasser, passable]);
  const montree = pid != null && fermee !== pid;
  // File des surcouches (lot ecrans-8) : la péripétie est un état de la carte du moment — elle
  // tient la place sans attendre, et ferme d'office une aide ou une annonce restée ouverte.
  useGlOverlay('peripetie', montree);
  const { contenu: vue, sort } = useSortieDouce(montree ? { peripetie, teamName, reste } : null, {
    kind: 'peripetie',
    ms: PARCHEMIN_FERME_MS,
  });
  const scene = useSceneDuMonde(monde, table && !!vue);

  const arrive = useVientDArriver(pid, pret);
  const enScene = useMiseEnScene(arrive && montree);
  // La péripétie dont le texte peut paraître : en se déroulant, ou d'un coup après un toucher.
  const [texte, setTexte] = useState({ pid: null, deroule: false });
  const attente = scene ? PERIPETIE_DECOR_MS : PERIPETIE_SANS_DECOR_MS;
  const decorSeul = enScene && texte.pid !== pid;
  useEffect(() => {
    if (!decorSeul) return undefined;
    const t = setTimeout(() => setTexte({ pid, deroule: true }), attente);
    return () => clearTimeout(t);
  }, [decorSeul, pid, attente]);
  useToucherPourPasser(decorSeul, () => setTexte({ pid, deroule: false }));
  const carteRef = useRef(null);
  useGlParchemin(carteRef, {
    cle: montree && !decorSeul ? `peripetie:${pid}` : '',
    ouvre: enScene && texte.deroule,
    ferme: sort,
  });

  if (!vue) return null;
  const contenu = (
    <>
      <h2 id="gl-peripetie-titre">Péripétie{vue.teamName ? ` · ${vue.teamName}` : ''}</h2>
      <GLPageTexte texte={vue.peripetie.texte} className="gl-peripetie-overlay__texte" />
      <p className="gl-hint" aria-live="polite">
        {vue.reste} s
      </p>
      {passable ? (
        <GLButton type="button" disabled={busy || sort} onClick={() => onPasser?.(vue.peripetie)}>
          On passe
        </GLButton>
      ) : null}
    </>
  );
  return (
    <div
      className={`gl-peripetie-overlay${table ? ' gl-peripetie-overlay--table' : ''}${
        enScene ? ' is-en-scene' : ''
      }${decorSeul ? ' is-decor' : ''}${sort ? ' is-sortie' : ''}`}
      role="dialog"
      aria-modal={sort ? undefined : 'true'}
      aria-hidden={sort ? 'true' : undefined}
      aria-labelledby="gl-peripetie-titre"
      data-testid="gl-peripetie-overlay"
    >
      {table ? (
        <div
          className={`gl-peripetie-overlay__panel gl-peripetie-overlay__scene${
            scene ? ' has-scene' : ''
          }`}
          style={scene ? { '--gl-peripetie-scene': `url(${JSON.stringify(scene)})` } : undefined}
          data-testid="gl-peripetie-scene"
          data-scene={scene ? 'image' : 'parchemin'}
        >
          <div
            ref={carteRef}
            className="gl-peripetie-overlay__carte"
            data-parchemin="page"
            data-testid="gl-peripetie-carte"
          >
            {contenu}
          </div>
        </div>
      ) : (
        <div ref={carteRef} className="gl-peripetie-overlay__panel" data-parchemin="page">
          {contenu}
        </div>
      )}
    </div>
  );
}
