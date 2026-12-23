import { useEffect, useMemo, useState } from 'react';
import { importerAvecReprise } from '../../shared/importerAvecReprise.js';

/**
 * Zones « feuillet » du plateau d'un chapitre (`data/zones_feuillets.json`, validé par Zod),
 * chargées à la demande (chantier G&L « projection », lot allege-2, `DEC-155`) : le fichier et
 * son validateur (Zod, près de 85 Ko) quittent ce que la tablette d'équipe charge avant
 * d'afficher le plateau. Le module ne part que lorsqu'un plateau est connu ; d'ici là, aucune
 * zone (comme avant tant que la partie n'était pas lue).
 * @param {number|null|undefined} plateauNumber
 * @returns {object[]}
 */
export function useGlFeuilletZones(plateauNumber) {
  const [bundle, setBundle] = useState(null);
  const connu = plateauNumber != null;
  useEffect(() => {
    if (!connu || bundle) return undefined;
    let annule = false;
    importerAvecReprise(() => import('../data/glFeuilletZonesBundle.js'))
      .then((module) => {
        if (!annule) setBundle(module);
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [connu, bundle]);
  return useMemo(() => {
    if (!connu || !bundle) return [];
    return bundle.getRuntimeFeuilletZonesForPlateau(plateauNumber);
  }, [connu, bundle, plateauNumber]);
}
