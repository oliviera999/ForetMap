import { CladeBreadcrumb } from '../../shared/biodiv/CladeBreadcrumb.jsx';
import { apiGL } from '../services/apiGL.js';

const loadPath = (code, reduit) =>
  apiGL(
    `/api/gl/species/${encodeURIComponent(code)}/clade-path${reduit ? '' : '?profile=complet'}`,
  );

/**
 * Les groupes emboîtés d'une espèce, sur sa fiche (T27) : l'arbre réduit du collège, un bouton par
 * groupe pour lire ce que ses membres ont en commun. Le staff peut déplier l'arbre complet. Une
 * espèce sans groupe n'affiche rien.
 *
 * @param {object} props
 * @param {Record<string, unknown>} props.species
 * @param {boolean} [props.staff]
 */
export function GLSpeciesClades({ species, staff = false }) {
  return (
    <CladeBreadcrumb
      cle={species?.clade_id ? String(species.species_code || '') : null}
      loadPath={loadPath}
      reduit
      depliable={staff}
      avecBoutons
      classe="gl-clade-fil"
      classeBouton="shared-btn shared-btn--ghost gl-btn gl-btn--ghost"
      label="Ses groupes parmi les êtres vivants"
      entete={
        <>
          <h3>Ses groupes parmi les êtres vivants</h3>
          <p className="gl-hint">Un bouton par groupe : il dit ce que ses membres ont en commun.</p>
        </>
      }
    />
  );
}
