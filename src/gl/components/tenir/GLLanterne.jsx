import { useEffect, useState } from 'react';

/** Durée du reflet doré qui traverse la peinture quand la fouille s'arme (lot ecrans-10). */
export const REFLET_MS = 800;

/**
 * Le reflet doré (table de jeu, lot ecrans-10, étape 1) : une fois par fouille ou sonde armée,
 * un reflet traverse la peinture en 0,8 s — la peinture est jouable. Il ne rejoue pas tant que
 * la fouille reste armée ; il rejoue à l'armement suivant. Mouvement réduit : rien. Purement
 * décoratif (`aria-hidden`), le calque ne prend aucun toucher.
 *
 * Monté par le plateau seulement table allumée, hors projection.
 */
export function GLRefletDore({ actif = false, prefersReducedMotion = false }) {
  const [passage, setPassage] = useState({ cle: 0, visible: false });

  useEffect(() => {
    if (!actif || prefersReducedMotion) {
      setPassage((p) => (p.visible ? { ...p, visible: false } : p));
      return undefined;
    }
    setPassage((p) => ({ cle: p.cle + 1, visible: true }));
    const t = setTimeout(() => setPassage((p) => ({ ...p, visible: false })), REFLET_MS);
    return () => clearTimeout(t);
  }, [actif, prefersReducedMotion]);

  if (!passage.visible) return null;
  return (
    <div
      key={passage.cle}
      className="gl-reflet-dore"
      data-testid="gl-reflet-dore"
      data-passage={passage.cle}
      aria-hidden="true"
    />
  );
}
