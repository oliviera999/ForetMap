import { useEffect, useState } from 'react';

import { AppLoader, FULL_PAGE_LOADER_STYLE } from '../components/app/AppLoader.jsx';
import { isGuestVisitOpen } from '../shared/appPublicSettings.js';
import { clearVisitLinkFromUrl } from '../utils/accessLinks.js';

/** À la place de l'écran de connexion, le temps de savoir si la Visite est ouverte. */
function OuvertureDeLaVisite() {
  return <AppLoader text="Ouverture de la visite…" style={FULL_PAGE_LOADER_STYLE} />;
}

/**
 * Entrée par `?visite=1` (QR code « Visite » d'un groupe) : même Visite que le bouton
 * « Découvrir le lieu » de l'écran de connexion, aux mêmes conditions. Visite fermée dans les
 * réglages : l'écran de connexion. Compte déjà connecté sur l'appareil : l'application, comme
 * d'habitude — personne n'est déconnecté.
 *
 * Même contrat que `useBorneVisite` : fourni à `App` par `components/app/AppVisite.jsx`, chargé
 * seulement quand l'adresse le demande.
 */
export function useVisitLinkEntry({ connecte, ouvrirVisite, publicSettings, publicSettingsReady }) {
  const [decide, setDecide] = useState(false);

  useEffect(() => {
    if (decide || !publicSettingsReady) return;
    clearVisitLinkFromUrl();
    if (!connecte && isGuestVisitOpen(publicSettings)) ouvrirVisite();
    setDecide(true);
  }, [decide, connecte, ouvrirVisite, publicSettings, publicSettingsReady]);

  return { active: !decide && !connecte, Attente: OuvertureDeLaVisite };
}
