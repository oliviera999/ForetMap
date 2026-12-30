import { useEffect, useMemo, useState } from 'react';

/** Une image qui échoue est redemandée deux fois : une coupure ne ramène pas la silhouette. */
const ESSAIS = 3;
const DELAI_MS = 2000;

/**
 * Charge une image, avec reprises. Rend le nombre de reprises, ou `null` si elle ne vient pas.
 * `vivant` coupe les reprises quand l'écran est parti.
 */
function chargerImage(src, vivant, reprises = 0) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(reprises);
    image.onerror = () => {
      if (reprises + 1 >= ESSAIS) {
        resolve(null);
        return;
      }
      setTimeout(() => {
        if (vivant()) resolve(chargerImage(src, vivant, reprises + 1));
      }, DELAI_MS);
    };
    image.src = src;
  });
}

/**
 * Les images de l'oiseau (repos et vol) sont-elles prêtes ? `attente` : pas encore, on ne montre
 * rien plutôt qu'un dessin de repli qui clignote ; `pret` ; `echec` : l'image de repos ne vient
 * pas, la silhouette prend la place. `reprise` : une image est venue à la deuxième demande.
 * @param {object|null} entree entrée de rendu (`entreeDuTemoin`)
 */
export function useImagesDeLOiseau(entree) {
  const frames = entree?.spriteCut?.stateFrames;
  const repos = frames?.idle?.srcs?.[0] || '';
  const cle = useMemo(() => [repos, ...(frames?.vol?.srcs || [])].join('\n'), [repos, frames]);
  const [etat, setEtat] = useState({ cle: '', statut: 'attente', reprise: false });

  useEffect(() => {
    if (!repos) return undefined;
    let monte = true;
    const vivant = () => monte;
    Promise.all(cle.split('\n').map((src) => chargerImage(src, vivant))).then((resultats) => {
      if (!monte) return;
      setEtat({
        cle,
        statut: resultats[0] === null ? 'echec' : 'pret',
        reprise: resultats.some((n) => n !== 0),
      });
    });
    return () => {
      monte = false;
    };
  }, [cle, repos]);

  return etat.cle === cle ? etat : { cle, statut: 'attente', reprise: false };
}
