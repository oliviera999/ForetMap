import { useEffect, useRef, useState } from 'react';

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

/** Teintes de la lanterne (décision du lot) : l'ombre posée sur le paysage, le halo chaud. */
export const LANTERNE_OMBRE = 'rgba(10, 8, 5, 0.28)';
export const LANTERNE_HALO = 'rgba(255, 214, 140, 0.18)';
/** Rayon du halo, en part de la largeur du plateau. */
export const LANTERNE_RAYON = 0.09;
/** Après le toucher qui fouille, la lanterne reste posée là une seconde, puis s'éteint. */
export const LANTERNE_POSEE_MS = 1000;

/**
 * La lanterne (table de jeu, lot ecrans-10, étape 2) : quand l'équipe fouille ou sonde, le
 * paysage s'assombrit un peu, sauf un halo chaud qui suit le pointeur ou le doigt (au toucher,
 * il naît au contact). Le toucher qui fouille la pose une seconde là où il a touché.
 *
 * Le calque ne prend aucun toucher (`pointer-events: none`) : le clic passe au plateau comme
 * avant. Il écoute les mouvements du pointeur sur `cibleRef` (le cadre du plateau). Le plateau
 * ne le monte que table allumée et hors projection : le tableau ne voit jamais la visée.
 *
 * @param {object} props
 * @param {boolean} props.actif la fouille ou la sonde est armée
 * @param {{ x: number, y: number, cle: number }|null} [props.posee] dernier toucher qui fouille
 *   (x, y en % du plateau ; `cle` change à chaque toucher)
 * @param {{ current: Element|null }} [props.cibleRef] élément dont on suit le pointeur
 */
export function GLLanterne({ actif = false, posee = null, cibleRef = null }) {
  const calqueRef = useRef(null);
  const [halo, setHalo] = useState(null);
  const [poseeVisible, setPoseeVisible] = useState(null);

  // Le halo suit le pointeur tant que la fouille est armée.
  useEffect(() => {
    const cible = cibleRef?.current;
    if (!actif || !cible?.addEventListener) {
      setHalo(null);
      return undefined;
    }
    const suivre = (event) => {
      const rect = calqueRef.current?.getBoundingClientRect?.();
      if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
      setHalo({
        x: ((event.clientX - rect.left) / rect.width) * 100,
        y: ((event.clientY - rect.top) / rect.height) * 100,
        rayon: rect.width * LANTERNE_RAYON,
      });
    };
    const quitter = (event) => {
      // Un doigt qui se lève garde son halo ; une souris qui sort du plateau l'éteint.
      if (event.pointerType === 'mouse') setHalo(null);
    };
    cible.addEventListener('pointermove', suivre);
    cible.addEventListener('pointerdown', suivre);
    cible.addEventListener('pointerleave', quitter);
    return () => {
      cible.removeEventListener('pointermove', suivre);
      cible.removeEventListener('pointerdown', suivre);
      cible.removeEventListener('pointerleave', quitter);
    };
  }, [actif, cibleRef]);

  // Le toucher qui fouille : la lanterne reste posée une seconde, puis s'éteint.
  const clePosee = posee?.cle ?? null;
  useEffect(() => {
    if (clePosee == null || !posee) return undefined;
    const rect = calqueRef.current?.getBoundingClientRect?.();
    setPoseeVisible({
      x: Number(posee.x),
      y: Number(posee.y),
      rayon: rect && rect.width > 0 ? rect.width * LANTERNE_RAYON : null,
    });
    const t = setTimeout(() => setPoseeVisible(null), LANTERNE_POSEE_MS);
    return () => clearTimeout(t);
    // `posee` est relu à chaque nouvelle clé seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clePosee]);

  if (!actif && !poseeVisible) return null;
  const point = poseeVisible || halo;
  const style = {
    '--gl-lanterne-ombre': LANTERNE_OMBRE,
    '--gl-lanterne-halo': LANTERNE_HALO,
  };
  if (point) {
    style['--gl-lanterne-x'] = `${point.x}%`;
    style['--gl-lanterne-y'] = `${point.y}%`;
    if (point.rayon) style['--gl-lanterne-r'] = `${point.rayon}px`;
  }
  return (
    <div
      ref={calqueRef}
      className="gl-lanterne"
      data-testid="gl-lanterne"
      data-halo={point ? 'true' : 'false'}
      data-posee={poseeVisible ? 'true' : 'false'}
      aria-hidden="true"
      style={style}
    />
  );
}
