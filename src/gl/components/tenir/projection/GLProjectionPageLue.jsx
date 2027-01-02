import { useRef } from 'react';
import { GLPageTexte } from '../../GLPageTexte.jsx';
import { GLSignatureDeSelene, classeDuTitreDeSelene } from '../../GLMainDeSelene.jsx';
import { useTexteQuiTient } from './useTexteQuiTient.js';
import '../../../styles/gl-projection-lecture.css';

/**
 * La page à tenir, entière, à gauche de sa question : titre, texte, signature. Elle ne se coupe
 * jamais ; un texte trop long pour l'écran rapetisse jusqu'au plancher, puis sa colonne défile.
 *
 * @param {{ feuillet: { titre?: string, texte: string, signature?: string } }} p
 */
export function GLProjectionPageLue({ feuillet }) {
  const ref = useRef(null);
  useTexteQuiTient(ref, `${feuillet.titre || ''}\n${feuillet.texte}`);
  return (
    <div ref={ref} className="gl-projection-commande__page" data-testid="gl-projection-page-lue">
      {feuillet.titre ? (
        <h3 className={classeDuTitreDeSelene(feuillet) || undefined}>{feuillet.titre}</h3>
      ) : null}
      <GLPageTexte texte={feuillet.texte} />
      <GLSignatureDeSelene page={feuillet} />
    </div>
  );
}
