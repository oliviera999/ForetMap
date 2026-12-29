import { SPECIES_PREFILL_SOURCE_CHECKBOXES } from './speciesPrefill.js';

/**
 * Sélecteur (présentation) des sources externes interrogées par la pré-saisie — commun à
 * ForetMap et G&L (T23). Affiche un `<details>` repliable listant chaque source avec une
 * case à cocher ; l’état coché et la bascule restent gérés par le parent.
 *
 * @param {object} props
 * @param {Record<string, boolean>} props.sources état coché par id de source
 * @param {(id: string) => void} props.onToggle bascule la source d’id donné
 */
export function PrefillSourcesSelector({ sources, onToggle }) {
  return (
    <details className="plant-more species-prefill__sources">
      <summary>Sources à interroger</summary>
      <div className="species-prefill__sources-grid">
        {SPECIES_PREFILL_SOURCE_CHECKBOXES.map((row) => (
          <label key={row.id} className="species-prefill__source">
            <input type="checkbox" checked={!!sources[row.id]} onChange={() => onToggle(row.id)} />
            <span>{row.label}</span>
            <small>({row.id})</small>
          </label>
        ))}
      </div>
    </details>
  );
}
