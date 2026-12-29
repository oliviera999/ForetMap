import { useCallback, useEffect } from 'react';

import { retenirLienDeSortie } from './kioskLinks.js';
import { reloadKiosk } from './reloadKiosk.js';
import { useKioskIdleReset } from './useKioskIdleReset.js';

function retenir(event) {
  retenirLienDeSortie(event, { memeRecherche: true });
}

/**
 * Écran de borne (Visite sans compte, Plan) : retient les liens de sortie tant que la borne est
 * active, et revient à l'accueil après inactivité quand une visite est en cours.
 *
 * @param {object} options
 * @param {boolean} options.active borne demandée et permise
 * @param {boolean} options.running visite en cours (l'écran d'attente n'a rien à effacer)
 * @param {number} options.idleSeconds
 * @param {() => boolean} [options.canReset] dernier contrôle avant de recharger
 * @returns {() => void} retour immédiat à l'accueil
 */
export function useKioskScreen({ active, running, idleSeconds, canReset = null }) {
  const revenirALAccueil = useCallback(() => {
    if (canReset && !canReset()) return;
    reloadKiosk();
  }, [canReset]);

  useKioskIdleReset({
    enabled: active && running,
    idleMs: idleSeconds * 1000,
    onIdle: revenirALAccueil,
  });

  useEffect(() => {
    if (!active) return undefined;
    // Sur le document, en capture : les fenêtres rendues par un portail y passent aussi.
    document.addEventListener('click', retenir, true);
    document.addEventListener('auxclick', retenir, true);
    return () => {
      document.removeEventListener('click', retenir, true);
      document.removeEventListener('auxclick', retenir, true);
    };
  }, [active]);

  return revenirALAccueil;
}
