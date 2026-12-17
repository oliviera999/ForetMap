import { useEffect, useState } from 'react';
import { GLButton } from '../ui/GLButton.jsx';
import { GLPageTexteADemande as GLPageTexte } from '../GLPageTexteADemande.jsx';
import { useGlOverlay } from '../../utils/glOverlayQueue.js';
import { useSceneDuMonde } from '../../utils/glMondeDeLaTable.js';

const DUREE_S = 30;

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
 */
export function GLPeripetieOverlay({
  peripetie,
  teamName = '',
  onPasser,
  busy = false,
  table = false,
  monde = null,
  passable = true,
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
  const scene = useSceneDuMonde(monde, table && montree);
  if (!montree) return null;
  const contenu = (
    <>
      <h2 id="gl-peripetie-titre">Péripétie{teamName ? ` · ${teamName}` : ''}</h2>
      <GLPageTexte texte={peripetie.texte} className="gl-peripetie-overlay__texte" />
      <p className="gl-hint" aria-live="polite">
        {reste} s
      </p>
      {passable ? (
        <GLButton type="button" disabled={busy} onClick={() => onPasser?.(peripetie)}>
          On passe
        </GLButton>
      ) : null}
    </>
  );
  return (
    <div
      className={`gl-peripetie-overlay${table ? ' gl-peripetie-overlay--table' : ''}`}
      role="dialog"
      aria-modal="true"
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
          <div className="gl-peripetie-overlay__carte" data-testid="gl-peripetie-carte">
            {contenu}
          </div>
        </div>
      ) : (
        <div className="gl-peripetie-overlay__panel">{contenu}</div>
      )}
    </div>
  );
}
