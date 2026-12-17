import { MascotSpeaker } from '../../shared/components/MascotSpeaker.jsx';
import { useGlNarrator } from '../hooks/useGlNarrator.js';
import { useIconePeinte } from './GLIconePeinte.jsx';

/** Clé de médiathèque du médaillon peint d'Olu (lot ecrans-11) ; sans elle, le portrait actuel. */
export const GL_OLU_PORTRAIT = 'GL_olu_portrait';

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
 * (`aria-hidden`). Sans image dans la médiathèque : la petite tête d'avant, en repli.
 */
export function GLOluMedaillonPeint({ className = '', expression = 'neutre' }) {
  const portrait = useIconePeinte(GL_OLU_PORTRAIT);
  const { narrator } = useGlNarrator();
  // L'interrupteur global du narrateur (partagé avec ForêtMap) éteint aussi le médaillon.
  if (narrator && narrator.enabled === false) return null;
  if (!portrait) {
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
      aria-hidden="true"
    >
      <img src={portrait} alt="" decoding="async" draggable={false} />
    </span>
  );
}
