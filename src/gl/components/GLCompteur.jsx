import { useRef } from 'react';
import { useMiseEnScene } from '../hooks/useGlParchemin.js';
import { useCompteur } from '../hooks/useGlTransitions.js';

/** Chaque gemme gagnée ou dépensée se voit passer ; un grand écart ne traîne pas (ms). */
const dureeSelonLEcart = (ecart) => Math.min(1000, 260 * ecart);

/**
 * Un petit nombre qui défile jusqu'à sa nouvelle valeur (les gemmes d'une bourse) : il monte quand
 * on gagne, il descend quand on dépense. La première valeur lue ne bouge pas ; sans mise en scène
 * ou si ce n'est pas un nombre, la valeur seule. Ne décide pas qui voit une bourse : l'écran qui
 * l'emploie garde ses règles.
 */
export function GLCompteur({ valeur }) {
  const enScene = useMiseEnScene();
  const nombre = Number(valeur);
  const vu = Math.round(useCompteur(nombre, { ms: dureeSelonLEcart }));
  const avant = useRef({ vu, sens: '', quitte: null });
  if (avant.current.vu !== vu) {
    const quitte = avant.current.vu;
    avant.current = { vu, sens: vu > quitte ? ' is-monte' : ' is-descend', quitte };
  }
  if (!enScene || !Number.isFinite(nombre)) return valeur;
  return (
    <span className="gl-compteur">
      {/* Une région annoncée (`GLVitalityBadge`) ne lit que le bon nombre : ceux qui défilent sont
          écrits par la feuille de style. */}
      <span className="fm-visually-hidden">{valeur}</span>
      <span
        key={vu}
        className={`gl-compteur__nombre${avant.current.sens}`}
        data-vu={vu}
        data-quitte={avant.current.quitte ?? undefined}
        aria-hidden="true"
      />
    </span>
  );
}
