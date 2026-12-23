import { useId } from 'react';
import { withAppBase } from '../../shared/appBase.js';
import { resolveExternalImageUrl } from '../../shared/privacy/externalAssets.js';

/**
 * Barre haute flottante du plan (lot 4) : titre du lieu et **champ de recherche**, toujours
 * accessible au pouce en haut de l'écran. Pas de menu, pas de connexion : le plan n'a qu'une
 * seule chose à faire.
 *
 * @param {object} props
 * @param {string} props.title titre du plan (réglage `ui.plan.title`).
 * @param {string} [props.logoUrl] logo de l'établissement (réglage `ui.plan.brand`, lot 7).
 * @param {{ url: string, alt: string }|null} [props.labelLogo] logo d'un label porté par la
 *   variante (plan e-nov), posé après le titre.
 * @param {string} props.query saisie courante.
 * @param {(next: string) => void} props.onQueryChange
 * @param {() => void} [props.onFocusSearch] ouverture de la feuille de résultats.
 * @param {number} [props.resultCount] nombre de résultats (annonce vocale).
 * @param {import('react').ReactNode} [props.help] bouton d'aide (dock partagé), aligné
 *   sur le titre plutôt que posé par-dessus.
 * @param {import('react').ReactNode} [props.tools] commandes servies à côté de l'aide
 *   (aujourd'hui : l'ouverture des réglages du lecteur).
 */
export function PlanTopBar({
  title,
  query,
  onQueryChange,
  onFocusSearch,
  resultCount = null,
  logoUrl = '',
  labelLogo = null,
  help = null,
  tools = null,
}) {
  const inputId = useId();
  return (
    <header className="plan-topbar">
      <div className="plan-topbar__identity">
        {logoUrl ? (
          <img className="plan-topbar__logo" src={resolveExternalImageUrl(logoUrl)} alt="" />
        ) : null}
        <h1 className="plan-topbar__title">{title}</h1>
        {labelLogo?.url ? (
          <span className="plan-topbar__label">
            <img
              className="plan-topbar__label-logo"
              src={resolveExternalImageUrl(withAppBase(labelLogo.url))}
              alt={labelLogo.alt || ''}
              width={48}
              height={40}
              decoding="async"
              data-testid="plan-label-logo"
            />
          </span>
        ) : null}
      </div>
      <div className="plan-topbar__search">
        <label className="fm-visually-hidden" htmlFor={inputId}>
          Rechercher un lieu
        </label>
        <span className="plan-topbar__search-icon" aria-hidden>
          🔍
        </span>
        <input
          id={inputId}
          type="search"
          className="plan-topbar__input"
          placeholder="Rechercher un lieu…"
          value={query}
          autoComplete="off"
          onChange={(event) => onQueryChange(event.target.value)}
          onFocus={onFocusSearch}
        />
        {query ? (
          <button
            type="button"
            className="plan-topbar__clear"
            aria-label="Effacer la recherche"
            onClick={() => onQueryChange('')}
          >
            ✕
          </button>
        ) : null}
        <p className="fm-visually-hidden" role="status">
          {query && resultCount != null
            ? `${resultCount} lieu${resultCount > 1 ? 'x' : ''} trouvé${resultCount > 1 ? 's' : ''}`
            : ''}
        </p>
      </div>
      {/* L'aide et les réglages partagent la même case de la grille : deux cibles de 44 px
          côte à côte, plutôt qu'une seconde rangée volée à la carte. */}
      <div className="plan-topbar__tools">
        {tools}
        {help}
      </div>
    </header>
  );
}
