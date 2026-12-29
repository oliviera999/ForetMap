/**
 * Pré-saisie d'une fiche espèce depuis les sources externes, partie commune à ForetMap et G&L
 * (T23) : sources proposées et paramètres de la requête. Pur, sans transport.
 */

/** Sources externes pré-saisie (ids alignés sur le paramètre `sources` du serveur). */
export const SPECIES_PREFILL_SOURCE_CHECKBOXES = [
  { id: 'wikipedia', label: 'Wikipedia (FR)' },
  { id: 'wikidata', label: 'Wikidata' },
  { id: 'gbif', label: 'GBIF (taxonomie)' },
  { id: 'gbif_traits', label: 'GBIF — descriptions / traits' },
  { id: 'gbif_vernacular', label: 'GBIF — noms vernaculaires' },
  { id: 'gbif_media', label: 'GBIF — photos d’occurrences' },
  { id: 'inaturalist', label: 'iNaturalist' },
  { id: 'catalogue_of_life', label: 'Catalogue of Life' },
  { id: 'wikipedia_en', label: 'Wikipedia (EN, secours)' },
  { id: 'wikipedia_heuristic', label: 'Heuristiques (extrait FR)' },
  { id: 'trefle', label: 'Trefle' },
  { id: 'openai', label: 'OpenAI' },
];

/** État de départ du sélecteur : toutes les sources cochées. */
export function allPrefillSourcesChecked() {
  return Object.fromEntries(SPECIES_PREFILL_SOURCE_CHECKBOXES.map((o) => [o.id, true]));
}

/** Ids des sources cochées, dans l'ordre d'affichage. */
export function selectedPrefillSourceIds(sources) {
  return SPECIES_PREFILL_SOURCE_CHECKBOXES.filter((o) => sources?.[o.id]).map((o) => o.id);
}

/**
 * Paramètres de la requête de pré-saisie. `sources` n'est envoyé que si une source au moins est
 * décochée (absent = toutes).
 * @param {{ query: string, scientificName?: string, commonName?: string, sourceIds: string[] }} p
 * @returns {string}
 */
export function buildAutofillQueryString({ query, scientificName, commonName, sourceIds }) {
  const params = new URLSearchParams();
  params.set('q', query);
  const scientific = String(scientificName || '').trim();
  const common = String(commonName || '').trim();
  if (scientific) params.set('hint_scientific', scientific.slice(0, 120));
  if (common) params.set('hint_name', common.slice(0, 120));
  if (sourceIds.length < SPECIES_PREFILL_SOURCE_CHECKBOXES.length) {
    params.set('sources', sourceIds.join(','));
  }
  return params.toString();
}
