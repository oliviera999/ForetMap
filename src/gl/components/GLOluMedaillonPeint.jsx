import { MascotSpeaker } from '../../shared/components/MascotSpeaker.jsx';
import { useGlNarrator } from '../hooks/useGlNarrator.js';
import { GL_OLU_PORTRAIT, useOluPeint } from '../hooks/useOluPeint.js';

export { GL_OLU_PORTRAIT };

/**
 * Le nom d'Olu devant une ligne dite **sans médaillon** (texte seul) : « Olu », jamais « OLU »
 * (lot coherence-1). Un nom tout en capitales passe en minuscules, sa première lettre gardée ;
 * vide reste vide (narrateur éteint).
 */
export function nomDOlu(speakerName) {
  const nom = String(speakerName || '').trim();
  if (!nom) return '';
  if (nom === nom.toUpperCase() && nom !== nom.toLowerCase()) {
    return nom.charAt(0) + nom.slice(1).toLowerCase();
  }
  return nom;
}

/**
 * Le médaillon peint d'Olu (`GL_olu_portrait`) pour l'aide et « Comprendre le jeu » (lot
 * coherence-1) : le même portrait que la table de jeu, au lieu de la petite tête. Décoratif
 * (`aria-hidden`). Le temps de lire la médiathèque : sa place, vide. Sans image dans la
 * médiathèque : la petite tête d'avant, en repli.
 */
export function GLOluMedaillonPeint({ className = '', expression = 'neutre' }) {
  const { url: portrait, attente, enPanne } = useOluPeint();
  const { narrator } = useGlNarrator();
  // L'interrupteur global du narrateur (partagé avec ForêtMap) éteint aussi le médaillon.
  if (narrator && narrator.enabled === false) return null;
  if (!portrait && !attente) {
    return narrator ? (
      <MascotSpeaker
        className={className}
        narrator={narrator}
        expression={expression}
        size="face"
      />
    ) : null;
  }
  return (
    <span
      className={`gl-olu-medaillon-peint${className ? ` ${className}` : ''}`}
      data-testid="gl-olu-medaillon-peint"
      data-attente={attente ? 'true' : undefined}
      aria-hidden="true"
    >
      {portrait ? (
        <img src={portrait} alt="" decoding="async" draggable={false} onError={enPanne} />
      ) : null}
    </span>
  );
}
