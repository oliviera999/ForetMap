/**
 * Barre du fil du carnet : recherche plein texte, filtre par type, filtre par lieu (dès que les
 * articles en portent deux : zones ForêtMap, mondes G&L), ordre chronologique.
 * Même balisage et mêmes libellés d'accessibilité pour ForetMap et G&L ; le produit ne
 * fournit que son habillage (classes, libellé de recherche).
 *
 * @param {object} props
 * @param {ReturnType<import('./useJournalFeed.js').useJournalFeed>} props.feed
 * @param {object} props.ui
 * @param {string} props.ui.classPrefix
 * @param {string} [props.ui.hintClassName]
 * @param {string} [props.ui.inputClassName]
 * @param {string} [props.ui.toolbarClassName]
 * @param {{ search: string, place: string, placeFilter: string, allPlaces: string }} props.ui.words
 *   mots du produit
 */
export function JournalFeedToolbar({ feed, ui }) {
  const p = ui.classPrefix;
  const searchLabel = ui.words.search;
  return (
    <div className={`${p}__toolbar ${ui.toolbarClassName || ''}`.trim()}>
      <input
        type="search"
        className={`${ui.inputClassName || ''} ${p}__search`.trim()}
        placeholder={`${searchLabel}…`}
        value={feed.search}
        onChange={(e) => feed.setSearch(e.target.value)}
        aria-label={searchLabel}
      />
      <label className={ui.hintClassName || ''}>
        Afficher :{' '}
        <select
          value={feed.kindFilter}
          onChange={(e) => feed.setKindFilter(e.target.value)}
          aria-label="Filtrer par type d’entrée"
        >
          <option value="all">Tout</option>
          <option value="article">Articles</option>
          <option value="import">Éléments ajoutés</option>
        </select>
      </label>
      {feed.places.length > 1 ? (
        <label className={ui.hintClassName || ''}>
          {ui.words.place} :{' '}
          <select
            className={`${p}__place-filter`}
            value={feed.placeFilter}
            onChange={(e) => feed.setPlaceFilter(e.target.value)}
            aria-label={ui.words.placeFilter}
          >
            <option value="all">{ui.words.allPlaces}</option>
            {feed.places.map((place) => (
              <option key={place.key} value={place.key}>
                {place.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className={ui.hintClassName || ''}>
        Trier :{' '}
        <select
          value={feed.sortOrder}
          onChange={(e) => feed.setSortOrder(e.target.value)}
          aria-label="Trier le fil"
        >
          <option value="recent">Plus récent d’abord</option>
          <option value="oldest">Plus ancien d’abord</option>
        </select>
      </label>
    </div>
  );
}
