import { useCallback, useRef } from 'react';
import { apiGL } from '../services/apiGL.js';
import { useAdminCrud } from '../../shared/hooks/useAdminCrud.js';

/**
 * Squelette CRUD des panneaux d'édition admin GL (espèces, sorts, glossaire).
 *
 * Adaptateur mince du hook partagé
 * [`useAdminCrud`](../../shared/hooks/useAdminCrud.js) : il ne fait que lier le
 * transport HTTP GL (`apiGL`). Toute la mécanique (liste, fiche, « next-code »,
 * autosave débouncé, états loading/error/info) vit dans le hook partagé, que
 * ForetMap peut désormais consommer avec son propre transport.
 *
 * Options et valeur de retour identiques à `useAdminCrud`, sans `request`, avec en plus
 * `onWritten` : appelé après chaque écriture réussie, y compris celle d'une fiche déjà quittée
 * (`onSaved` ne vaut que pour la fiche ouverte).
 */
export function useGlAdminCrud({ onWritten, ...options }) {
  const onWrittenRef = useRef(onWritten);
  onWrittenRef.current = onWritten;
  const request = useCallback((path, method, body) => {
    const reply = apiGL(path, method, body);
    if (method && method !== 'GET') {
      Promise.resolve(reply).then(
        () => onWrittenRef.current?.(),
        () => {},
      );
    }
    return reply;
  }, []);
  return useAdminCrud({ ...options, request });
}
