import { GLMonteQuandOuvert } from '../utils/lazyAvecReprise.jsx';
import { GLPageFeuilleADemande } from './glMorceauxADemande.js';

/**
 * Une page de Sélène arrive (zone, fiche d'espèce, vitrine) : elle s'ouvre dans la feuille de
 * lecture commune (`GLPageFeuille`), chargée à la demande. Mêmes contrats de fermeture qu'avant :
 * `onClose` à la sortie, `onMarkRead` quand la page est lue ; « J'ai lu » se propose si
 * `showMarkRead` et que l'écran ne sait pas garder une phrase.
 * @param {Parameters<typeof import('./GLPageFeuille.jsx').GLPageFeuille>[0]} props
 */
export function GLFeuilletDiscoveryPopover({ open = false, ...props }) {
  return (
    <GLMonteQuandOuvert ouvert={open}>
      <GLPageFeuilleADemande open={open} {...props} />
    </GLMonteQuandOuvert>
  );
}
