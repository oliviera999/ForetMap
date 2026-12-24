import { useId } from 'react';
import { GLField } from './ui/GLField.jsx';
import { GLInput } from './ui/GLInput.jsx';
import { GLSelect } from './ui/GLSelect.jsx';

/**
 * Range des mots par famille, dans l'ordre où les familles se présentent.
 * @param {Array<object>} items
 * @param {(item: object) => string} libelle
 * @returns {Array<{ label: string, items: Array<object> }>}
 */
export function grouperLesMots(items, libelle) {
  const groupes = new Map();
  for (const item of items) {
    const label = libelle(item) || 'Autres';
    if (!groupes.has(label)) groupes.set(label, []);
    groupes.get(label).push(item);
  }
  return [...groupes].map(([label, rows]) => ({ label, items: rows }));
}

/**
 * La liste de mots de « Le lexique du voyage » et des « Mots de la nature » (corrections
 * visuelles, étape 12) : une recherche et des filtres, puis les mots en vignettes rangées par
 * famille — le mot, sa définition courte sur deux lignes au plus. La fiche s'ouvre au toucher.
 */
export function GLListeDeMots({
  titre,
  intro,
  /** Ancre de la visite d'Olu, écrite en clair à l'appel (`data-gl-tour="…"`). */
  'data-gl-tour': ancre,
  recherche,
  onRecherche,
  filtres = [],
  groupes,
  codeDe,
  estLu = null,
  activeCode = null,
  onOuvrir,
  loading = false,
  error = '',
  className = '',
}) {
  const id = useId();
  return (
    <article className={`gl-panel gl-glossary fade-in${className ? ` ${className}` : ''}`}>
      <h2>{titre}</h2>
      <p className="gl-glossary__intro">{intro}</p>
      <div className="gl-glossary__filters" data-gl-tour={ancre}>
        <GLField label="Recherche" htmlFor={`${id}-recherche`}>
          <GLInput
            id={`${id}-recherche`}
            type="search"
            value={recherche}
            onChange={(event) => onRecherche(event.target.value)}
            placeholder="Un mot…"
          />
        </GLField>
        {filtres.map(({ label, value, onChange, options }) => (
          <GLField key={label} label={label} htmlFor={`${id}-${label}`}>
            <GLSelect
              id={`${id}-${label}`}
              value={value}
              onChange={(event) => onChange(event.target.value)}
            >
              {options.map((option) => (
                <option key={option.value || 'tout'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </GLSelect>
          </GLField>
        ))}
      </div>
      {loading ? <p className="gl-hint">Chargement…</p> : null}
      {error ? <p className="gl-error">{error}</p> : null}
      {groupes.map(({ label, items }) => (
        <section key={label} className="gl-glossary__group">
          <h3>{label}</h3>
          <ul className="gl-glossary__terms">
            {items.map((item) => {
              const code = codeDe(item);
              const lu = !!estLu?.(item);
              return (
                <li key={code}>
                  <button
                    type="button"
                    className={`gl-mot${activeCode === code ? ' is-active' : ''}${lu ? ' is-learned' : ''}`}
                    onClick={() => onOuvrir?.(code)}
                  >
                    <strong className="gl-mot__terme">{item.terme}</strong>
                    {item.definition_courte ? (
                      <span className="gl-mot__definition">{item.definition_courte}</span>
                    ) : null}
                    {lu ? <span className="gl-mot__lu">✓ Lu</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!loading && !error && groupes.length === 0 ? (
        <p className="gl-hint">Aucun mot pour cette recherche.</p>
      ) : null}
    </article>
  );
}
