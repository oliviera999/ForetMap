import { useCallback, useEffect, useRef, useState } from 'react';

import { api, getStoredSession } from '../services/api';
import { KioskAttractScreen } from '../shared/kiosk/KioskAttractScreen.jsx';
import { readKioskModeFromSearch } from '../shared/kiosk/kioskMode.js';
import { restaurerAccueilBorne } from '../shared/kiosk/kioskReset.js';
import { useKioskScreen } from '../shared/kiosk/useKioskScreen.js';
import { effacerTracesVisite } from '../utils/borneVisite.js';

/** Au-delà, la visite s'ouvre sans attendre la réponse (réseau lent ou coupé). */
const NOUVEAU_VISITEUR_DELAI_MS = 3000;

const personneNEstConnecte = () => !getStoredSession();

/**
 * Mode borne de la Visite sans compte (`?kiosque=1`) : écran d'attente à la place de l'écran de
 * connexion, retour à l'accueil après inactivité, visite vierge pour le suivant. Inactif dès
 * qu'une session existe sur l'appareil : l'adresse ne déconnecte personne et n'efface rien.
 *
 * Chargé seulement quand l'adresse demande la borne (`components/app/AppBorne.jsx`).
 * À appeler avant `useShellMapData`, qui lit la dernière carte vue dans le stockage local.
 *
 * @param {object} params
 * @param {boolean} params.connecte session établie dans cette fenêtre
 * @param {boolean} params.showPublicVisit
 * @param {() => void} params.ouvrirVisite
 * @param {object|null} params.publicSettings
 * @param {boolean} params.publicSettingsReady
 * @returns {{ active: boolean, fermee: boolean, depart: boolean, demarrer: () => void,
 *   Attente: import('react').ComponentType<any> }} `Attente` : écran d'attente, rendu par le shell
 */
export function useBorneVisite({
  connecte,
  showPublicVisit,
  ouvrirVisite,
  publicSettings,
  publicSettingsReady,
}) {
  // Décidé une fois, au chargement, avec l'effacement : avant toute lecture par la Visite.
  const [mode] = useState(() => {
    const lu = readKioskModeFromSearch(window.location.search);
    if (!lu.kiosk || !personneNEstConnecte()) return { ...lu, kiosk: false };
    restaurerAccueilBorne();
    effacerTracesVisite();
    return lu;
  });
  const active = mode.kiosk && !connecte;
  const fermee =
    active &&
    publicSettingsReady &&
    (publicSettings?.auth?.allow_guest_visit === false ||
      publicSettings?.modules?.visit_enabled === false);
  const [depart, setDepart] = useState(false);

  const revenirALAccueil = useKioskScreen({
    active,
    // Visite fermée : on recharge aussi, pour la rouvrir seule quand le réglage change.
    running: showPublicVisit || fermee,
    idleSeconds: mode.idleSeconds,
    canReset: personneNEstConnecte,
  });

  const demarrer = useCallback(async () => {
    setDepart(true);
    // Cookie de progression (`HttpOnly`) : seul le serveur peut l'oublier.
    await Promise.race([
      api('/api/visit/progress/new-visitor', 'POST').catch(() => null),
      new Promise((resolve) => setTimeout(resolve, NOUVEAU_VISITEUR_DELAI_MS)),
    ]);
    ouvrirVisite();
    setDepart(false);
  }, [ouvrirVisite]);

  // « Quitter la visite » ou retour du navigateur : même remise à zéro que l'inactivité.
  const ouverteRef = useRef(false);
  useEffect(() => {
    if (showPublicVisit) ouverteRef.current = true;
    else if (active && ouverteRef.current) revenirALAccueil();
  }, [active, showPublicVisit, revenirALAccueil]);

  return { active, fermee, depart, demarrer, Attente: KioskAttractScreen };
}
