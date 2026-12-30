import { useCallback, useEffect, useRef, useState } from 'react';

/** Quatre coins : vers l'extérieur (agrandir) ou vers l'intérieur (réduire). */
const COINS_AGRANDIR = 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5';
const COINS_REDUIRE = 'M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5';
const ECRAN = 'M3 5h18v11H3z M9 20h6 M12 16v4';

function Trait({ d }) {
  return (
    <svg className="gl-projection-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

/**
 * Agrandir ou réduire le plateau de la projection : le petit bouton du bandeau, jamais dans le
 * plateau. Le clic du plateau fait la même chose ; ce bouton le dit, et se prend au clavier.
 */
export function GLProjectionAgrandir({ grand = false, onBasculer }) {
  const libelle = grand ? 'Réduire le plateau' : 'Agrandir le plateau';
  return (
    <button
      type="button"
      className="gl-projection-icone-bouton"
      aria-label={libelle}
      title={libelle}
      data-testid="gl-projection-agrandir"
      onClick={onBasculer}
    >
      <Trait d={grand ? COINS_REDUIRE : COINS_AGRANDIR} />
    </button>
  );
}

const elementEnPleinEcran = () =>
  document.fullscreenElement || document.webkitFullscreenElement || null;
const pleinEcranPossible = () =>
  Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);

/**
 * Le plein écran du navigateur, pour la projection : ni barre d'adresse, ni onglets. Le navigateur
 * n'y passe que sur un geste ; un refus ne dit rien et ne change rien. Absent là où le navigateur
 * ne le permet pas (iPhone, page dans un cadre). `onSortie` : la touche Échap sort du plein écran
 * sans passer par la page.
 */
export function GLProjectionPleinEcran({ onSortie = null }) {
  const [possible] = useState(pleinEcranPossible);
  const [actif, setActif] = useState(() => !!elementEnPleinEcran());
  const sortieRef = useRef(onSortie);
  sortieRef.current = onSortie;
  useEffect(() => {
    const lire = () => {
      const plein = !!elementEnPleinEcran();
      setActif(plein);
      if (!plein) sortieRef.current?.();
    };
    document.addEventListener('fullscreenchange', lire);
    document.addEventListener('webkitfullscreenchange', lire);
    return () => {
      document.removeEventListener('fullscreenchange', lire);
      document.removeEventListener('webkitfullscreenchange', lire);
    };
  }, []);
  const basculer = useCallback(async () => {
    const page = document.documentElement;
    try {
      if (elementEnPleinEcran()) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        await (page.requestFullscreen || page.webkitRequestFullscreen).call(page);
      }
    } catch (_) {
      /* refusé par le navigateur : la projection reste dans sa fenêtre */
    }
  }, []);
  if (!possible) return null;
  const libelle = actif ? 'Quitter le plein écran' : 'Plein écran';
  return (
    <button
      type="button"
      className="gl-projection-icone-bouton"
      aria-label={libelle}
      title={libelle}
      data-testid="gl-projection-plein-ecran"
      data-actif={actif ? 'oui' : undefined}
      onClick={basculer}
    >
      <Trait d={actif ? COINS_REDUIRE : ECRAN} />
    </button>
  );
}
