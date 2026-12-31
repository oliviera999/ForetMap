import { useMemo, useState } from 'react';
import { useGlAssetsReady } from '../components/GLFeuilletIllustration.jsx';
import { imageDeLaTable } from '../utils/glTableDeJeu.js';

/** Clé de médiathèque du médaillon peint d'Olu (lot ecrans-11) ; sans elle, le portrait actuel. */
export const GL_OLU_PORTRAIT = 'GL_olu_portrait';

/**
 * Le portrait peint d'Olu, le même sur tous les écrans (DEC-196).
 *
 * Trois états, pour ne jamais montrer un autre dessin avant le bon :
 * - `attente` : la médiathèque n'est pas encore lue, le médaillon garde sa place, vide ;
 * - `url` : le portrait peint ;
 * - ni l'un ni l'autre : la médiathèque est lue et n'a pas l'image, ou l'image ne s'ouvre pas ;
 *   l'appelant montre son repli.
 *
 * @returns {{ url: string|null, attente: boolean, enPanne: () => void }}
 */
export function useOluPeint() {
  const pret = useGlAssetsReady();
  const [panne, setPanne] = useState(null);
  return useMemo(() => {
    const trouvee = imageDeLaTable(GL_OLU_PORTRAIT);
    return {
      url: trouvee && trouvee !== panne ? trouvee : null,
      attente: !trouvee && !pret,
      enPanne: () => setPanne(trouvee),
    };
  }, [pret, panne]);
}
