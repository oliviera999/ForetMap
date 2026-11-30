import { useEffect, useId, useRef, useState } from 'react';

/**
 * Recherche de lieux de la Visite, **repliée** par défaut : une loupe de 44 px qui se déplie en
 * champ au clic. Elle partage ainsi sa ligne avec les puces de catégorie au lieu d'occuper une
 * ligne entière au-dessus d'elles (demande du 30/11/2026 : « tout sur une ligne »).
 *
 * - Dépliée tant qu'une saisie est en cours (une recherche active reste visible).
 * - Se replie quand le focus la quitte avec un champ vide, ou sur Échap (Échap efface d'abord
 *   une saisie, puis replie) ; le focus revient alors sur la loupe.
 *
 * @param {object} props
 * @param {string} props.query
 * @param {(next: string) => void} props.onQueryChange
 * @param {Array<{ place: object }>} [props.results]
 * @param {((place: object) => void)|null} [props.onSelectResult]
 */
export function VisitPlaceSearch({
  query = '',
  onQueryChange,
  results = [],
  onSelectResult = null,
}) {
  const inputId = useId();
  const resultsId = useId();
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const toggleRef = useRef(null);
  const wrapperRef = useRef(null);
  const focusInputRef = useRef(false);
  const focusToggleRef = useRef(false);
  const hasQuery = String(query || '').trim() !== '';
  const expanded = open || !!query;

  useEffect(() => {
    if (expanded && focusInputRef.current) {
      focusInputRef.current = false;
      inputRef.current?.focus();
    }
    if (!expanded && focusToggleRef.current) {
      focusToggleRef.current = false;
      toggleRef.current?.focus();
    }
  }, [expanded]);

  const showDropdown = typeof onSelectResult === 'function' && hasQuery && Array.isArray(results);

  if (!expanded) {
    return (
      <button
        ref={toggleRef}
        type="button"
        className="visit-search-toggle"
        aria-label="Rechercher un lieu"
        title="Rechercher un lieu"
        aria-expanded="false"
        data-testid="visit-place-search-toggle"
        onClick={() => {
          focusInputRef.current = true;
          setOpen(true);
        }}
      >
        <span aria-hidden>🔍</span>
      </button>
    );
  }

  const collapse = ({ restoreFocus = false } = {}) => {
    focusToggleRef.current = restoreFocus;
    setOpen(false);
  };
  /** Focus parti hors du composant (pas vers le bouton d'effacement) avec un champ vide : repli. */
  const onFieldBlur = (event) => {
    if (wrapperRef.current?.contains(event.relatedTarget)) return;
    if (!String(query || '')) collapse();
  };

  return (
    <div ref={wrapperRef} className="visit-search visit-search--expanded" role="search">
      <label className="fm-visually-hidden" htmlFor={inputId}>
        Rechercher un lieu
      </label>
      <span className="visit-search__icon" aria-hidden>
        🔍
      </span>
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        className="visit-search__input"
        placeholder="Rechercher un lieu…"
        value={query}
        autoComplete="off"
        aria-controls={showDropdown ? resultsId : undefined}
        data-testid="visit-place-search"
        onChange={(event) => onQueryChange(event.target.value)}
        onBlur={onFieldBlur}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          if (query) onQueryChange('');
          else collapse({ restoreFocus: true });
        }}
      />
      {query ? (
        <button
          type="button"
          className="visit-search__clear"
          aria-label="Effacer la recherche"
          onClick={() => {
            onQueryChange('');
            inputRef.current?.focus();
          }}
        >
          ✕
        </button>
      ) : null}
      {showDropdown ? (
        <ul id={resultsId} className="visit-search__results" aria-label="Résultats">
          {results.length === 0 ? (
            <li className="visit-search__empty">Aucun lieu trouvé</li>
          ) : (
            results.map(({ place }) => {
              const name = String(place?.name || place?.label || 'Lieu').trim();
              return (
                <li key={`${place.kind}:${place.id}`}>
                  <button
                    type="button"
                    className="visit-search__result"
                    onClick={() => {
                      onSelectResult(place);
                      // Lieu choisi : la loupe se replie (si la saisie est effacée par l'appelant).
                      collapse();
                    }}
                  >
                    {name}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
