import { useEffect, useRef } from 'react';
import { neTouchePasLaSuite } from '../utils/glToucherQuiPasse.js';

/**
 * Pendant une scène (`actif`), un toucher n'importe où, Entrée, Espace ou Échap passe à la suite.
 * Les premiers `sansToucherMs` ne comptent pas : un double appui ne coupe pas ce qu'il a lancé.
 */
export function useToucherPourPasser(actif, passer, { sansToucherMs = 0 } = {}) {
  const passerRef = useRef(passer);
  passerRef.current = passer;
  useEffect(() => {
    if (!actif) return undefined;
    const debut = Date.now();
    const surGeste = (e) => {
      if (Date.now() - debut < sansToucherMs) return;
      if (e.type === 'keydown' && !['Enter', ' ', 'Escape'].includes(e.key)) return;
      neTouchePasLaSuite(e);
      passerRef.current?.();
    };
    window.addEventListener('pointerdown', surGeste, true);
    window.addEventListener('keydown', surGeste, true);
    return () => {
      window.removeEventListener('pointerdown', surGeste, true);
      window.removeEventListener('keydown', surGeste, true);
    };
  }, [actif, sansToucherMs]);
}
