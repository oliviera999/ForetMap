import { Suspense } from 'react';
import { GLPageTexteADemande as GLPageTexteMorceau } from './glMorceauxADemande.js';

/** Les marques d'emphase Markdown, retirées du texte montré en attendant le rendu. */
const EMPHASE_MD = /[*_]{1,3}/g;

/**
 * `GLPageTexte` chargé à la demande (lot allege-2, `DEC-155`) : le rendu Markdown n'est pas
 * dans ce que la tablette charge avant le plateau. Tant que le morceau n'est pas là (il se
 * précharge au repos, `MORCEAUX_DE_LA_TABLETTE`), le texte se lit déjà, sans mise en forme,
 * dans le même conteneur : rien ne se décale quand la mise en forme arrive.
 * @param {{ texte?: string|null, className?: string, tag?: string }} props
 */
export function GLPageTexteADemande({ texte, className = '', tag: Tag = 'div' }) {
  const brut = String(texte ?? '').replace(EMPHASE_MD, '');
  if (!brut.trim()) return null;
  return (
    <Suspense
      fallback={<Tag className={`gl-page-texte${className ? ` ${className}` : ''}`}>{brut}</Tag>}
    >
      <GLPageTexteMorceau texte={texte} className={className} tag={Tag} />
    </Suspense>
  );
}
