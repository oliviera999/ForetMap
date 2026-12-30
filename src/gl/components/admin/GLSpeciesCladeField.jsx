import { useEffect, useMemo, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { glCladeOptions } from '../../utils/glCladeOptions.js';
import { GLField } from '../ui/GLField.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';

/**
 * Groupe de classification d'une espèce (`gl_species.clade_id`) : la fiche en tire « Ses groupes
 * parmi les êtres vivants ». Les groupes viennent de l'arbre commun, qui se gère côté ForetMap.
 * @param {{ value: string, onChange: (key: string, value: string) => void }} props
 */
export function GLSpeciesCladeField({ value, onChange }) {
  const [groupes, setGroupes] = useState([]);
  const [panne, setPanne] = useState(false);

  useEffect(() => {
    let annule = false;
    apiGL('/api/gl/admin/clades')
      .then((data) => {
        if (!annule) setGroupes(Array.isArray(data?.items) ? data.items : []);
      })
      .catch(() => {
        if (!annule) setPanne(true);
      });
    return () => {
      annule = true;
    };
  }, []);

  const options = useMemo(() => glCladeOptions(groupes, value), [groupes, value]);

  return (
    <>
      <GLField label="Groupe dans la classification">
        <GLSelect value={value} onChange={(e) => onChange('clade_id', e.target.value)}>
          <option value="">Aucun groupe</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </GLSelect>
      </GLField>
      <p className="gl-hint">
        {panne
          ? 'La liste des groupes n’a pas pu être lue. Rouvrez l’éditeur pour réessayer.'
          : 'Prenez le groupe le plus précis : la fiche montre aussi ceux qui le contiennent. Sans groupe, elle ne montre pas « Ses groupes parmi les êtres vivants ».'}
      </p>
    </>
  );
}
