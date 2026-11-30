import { useMemo } from 'react';
import { imageDeLaTable } from '../utils/glTableDeJeu.js';
import { useGlAssetsReady } from './GLFeuilletIllustration.jsx';

/**
 * Adresse d'une icône peinte de la médiathèque (`GL_icone_voile`…), ou `null` tant qu'elle n'y
 * est pas. Relue quand l'index de la médiathèque a fini de charger.
 */
export function useIconePeinte(cle) {
  const pret = useGlAssetsReady();
  // `pret` relit la médiathèque une fois l'index chargé.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (cle ? imageDeLaTable(cle) : null), [cle, pret]);
}

/**
 * Une icône peinte de la médiathèque, **ou rien** (décision 38 : le code ne dépend d'aucune
 * image). Toujours décorative (`alt=""`, `aria-hidden`) : elle accompagne un texte, elle ne le
 * remplace jamais. Sert aux lots ecrans-7 (pictogramme du voile), ecrans-8 et ecrans-9.
 */
export function GLIconePeinte({ cle, className = '', testId = undefined }) {
  const url = useIconePeinte(cle);
  if (!url) return null;
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className={`gl-icone-peinte${className ? ` ${className}` : ''}`}
      data-testid={testId}
    />
  );
}
