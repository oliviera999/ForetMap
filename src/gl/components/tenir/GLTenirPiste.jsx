import { useEffect, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GLSpeciesDetailModal } from '../GLSpeciesDetailModal.jsx';
import { GLGlossaryPopover } from '../GLGlossaryPopover.jsx';

/**
 * La piste d'un « pas encore », ouverte en **feuille** par-dessus la carte du moment (« Tenir à
 * deux », décision I2 du 24/11/2026) : la fiche de l'espèce ou le mot du glossaire où se lit la
 * réponse. Lecture seule — ni bouton d'accusé, ni import au journal, ni lien vers ailleurs — et
 * un seul bouton, « Revenir au jeu » : l'écran dessous n'a pas bougé (même carte, même
 * défilement), l'équipe peut réessayer.
 *
 * Aucune route nouvelle : la fiche vient de `GET /api/gl/species/:code`, le mot de
 * `GET /api/gl/glossary/:code`, que la session d'une tablette d'équipe et le prof lisent déjà.
 * Si la fiche ne se lit pas (réseau, droit), la feuille se referme et `onIllisible(piste)` le dit
 * à l'écran, qui montre alors où la trouver.
 *
 * @param {object} p
 * @param {{ type?: string, code?: string, nom?: string }|null} p.piste piste ouverte, ou `null`
 * @param {Function} p.onRevenir « Revenir au jeu »
 * @param {Function} [p.onIllisible] la fiche n'a pas pu se lire
 */
export function GLTenirPiste({ piste = null, onRevenir, onIllisible = null }) {
  const code = String(piste?.code || '').trim();
  const estFiche = piste?.type === 'fiche';
  const [fiche, setFiche] = useState(null);
  // Par référence : un rappel recréé à chaque rendu ne relance pas la lecture.
  const pisteRef = useRef(piste);
  pisteRef.current = piste;
  const onIllisibleRef = useRef(onIllisible);
  onIllisibleRef.current = onIllisible;

  useEffect(() => {
    setFiche(null);
    if (!estFiche || !code) return undefined;
    let annule = false;
    apiGL(`/api/gl/species/${encodeURIComponent(code)}`)
      .then((data) => {
        if (annule) return;
        if (data?.species) setFiche(data.species);
        else onIllisibleRef.current?.(pisteRef.current);
      })
      .catch(() => {
        if (!annule) onIllisibleRef.current?.(pisteRef.current);
      });
    return () => {
      annule = true;
    };
  }, [estFiche, code]);

  if (!piste || !code) return null;
  if (estFiche) {
    return fiche ? <GLSpeciesDetailModal species={fiche} lectureSeule onClose={onRevenir} /> : null;
  }
  return (
    <GLGlossaryPopover
      open
      glossaryCode={code}
      lectureSeule
      showFullGlossaryLink={false}
      onClose={onRevenir}
    />
  );
}
