import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';

/**
 * « Garde une phrase » (`DEC-168`) côté écran : envoie la phrase touchée, la retient, dit l'échec
 * et permet de réessayer. La phrase touchée se voit tout de suite ; tant que le serveur ne l'a pas
 * prise, l'écran ne dit pas qu'elle est gardée.
 *
 * Deux touchers rapprochés ne se croisent pas : un seul envoi à la fois, et le dernier choix part
 * ensuite.
 *
 * @param {{ code: string|null, gameId?: number|null, initiale?: object|null,
 *   onGardee?: (reponse: object) => void }} params `initiale` : `maPhrase` servie avec la page
 */
export function useGlPhraseGardee({ code, gameId = null, initiale = null, onGardee = null }) {
  const [gardee, setGardee] = useState(null);
  const [touchee, setTouchee] = useState(null);
  const [etat, setEtat] = useState('repos');
  const [message, setMessage] = useState('');
  const enCours = useRef(false);
  const suivante = useRef(null);
  const monte = useRef(true);
  const onGardeeRef = useRef(onGardee);
  onGardeeRef.current = onGardee;
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  const envoyer = useCallback(
    async (choix) => {
      if (!code || !choix) return;
      setTouchee(choix);
      suivante.current = choix;
      if (enCours.current) return;
      enCours.current = true;
      setEtat('envoi');
      setMessage('');
      try {
        while (suivante.current) {
          const { index, variante } = suivante.current;
          suivante.current = null;
          const reponse = await apiGL(
            `/api/gl/lore/feuillets/${encodeURIComponent(code)}/phrase`,
            'PUT',
            { variante, index, ...(gameId ? { gameId: Number(gameId) } : {}) },
          );
          if (!monte.current) return;
          setGardee(reponse?.maPhrase || { index, variante });
          onGardeeRef.current?.(reponse || {});
        }
        setEtat('gardee');
      } catch (err) {
        suivante.current = null;
        if (!monte.current) return;
        setEtat('echec');
        setMessage(err?.message || 'Action impossible');
      } finally {
        enCours.current = false;
      }
    },
    [code, gameId],
  );

  const choisie = touchee || gardee || initiale;
  return {
    /** La phrase à montrer (`{ index, variante, texte? }`), ou `null`. */
    choisie,
    /** Le serveur l'a prise. */
    estGardee: !!choisie && etat !== 'envoi' && etat !== 'echec',
    aUnePhrase: !!(gardee || initiale),
    etat,
    message,
    choisir: envoyer,
    reessayer: () => envoyer(touchee),
  };
}
