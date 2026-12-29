import { useState } from 'react';

import { KioskAttractScreen } from '../../shared/kiosk/KioskAttractScreen.jsx';
import { readKioskModeFromSearch } from '../../shared/kiosk/kioskMode.js';
import { restaurerAccueilBorne, retirerClesLocales } from '../../shared/kiosk/kioskReset.js';
import { useKioskScreen } from '../../shared/kiosk/useKioskScreen.js';
import { LINK_CODE_PARAM } from '../utils/planAccessLink.js';
import { PLAN_VARIANT } from '../utils/planVariants.js';

/**
 * Mode borne du Plan et du plan e-nov (`?kiosque=1`) : écran d'attente, retour à l'accueil après
 * inactivité, choix du visiteur précédent effacés (filtres, plan choisi, parcours, réglages
 * d'affichage). Le laissez-passer d'un code d'accès reste : il appartient à la borne. Sans le
 * paramètre, rend ses enfants tels quels. Le plan des personnels, à compte, ne l'utilise pas.
 *
 * L'effacement a lieu au premier rendu, avant qu'`AppPlan` ne lise l'adresse et le stockage.
 */
export function PlanKiosk({ variant = PLAN_VARIANT, children }) {
  const [mode] = useState(() => {
    const lu = readKioskModeFromSearch(window.location.search);
    if (lu.kiosk) {
      restaurerAccueilBorne({ sansParametres: [LINK_CODE_PARAM] });
      retirerClesLocales([`${variant.storagePrefix}:`]);
    }
    return lu;
  });
  const [started, setStarted] = useState(false);
  useKioskScreen({ active: mode.kiosk, running: started, idleSeconds: mode.idleSeconds });

  if (!mode.kiosk || started) return children;
  return (
    <KioskAttractScreen
      title={variant.defaultTitle}
      cta="Touchez l’écran pour commencer"
      onStart={() => setStarted(true)}
    />
  );
}
