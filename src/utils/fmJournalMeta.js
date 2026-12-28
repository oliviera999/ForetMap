/** Métadonnées des imports catalogue et des encarts du carnet ForetMap. */

export const IMPORT_TYPE_META = {
  plant: { label: 'Espèce', tab: 'plants', icon: '🌿' },
  glossary: { label: 'Glossaire', tab: 'glossary', icon: '📖' },
  tutorial: { label: 'Tutoriel', tab: 'tuto', icon: '📘' },
  zone: { label: 'Zone', tab: 'map', icon: '🗺️' },
  // Pas d'onglet : la fiche s'ouvre dans le carnet (`UserJournalImportCard`).
  species_observation: { label: 'Observation', tab: null, icon: '🔎' },
  id_key: { label: 'Clé d’identification', tab: 'id-keys', icon: '🗝️' },
};

export function importTypeMeta(resourceType) {
  return (
    IMPORT_TYPE_META[String(resourceType || '').toLowerCase()] || {
      label: 'Ressource',
      tab: null,
      icon: '📌',
    }
  );
}

/**
 * Cible de « Voir ». `null` : type inconnu, ou élément que le serveur dit inaccessible.
 * @param {string} resourceType
 * @param {string} resourceRef
 * @param {{ available?: boolean, mapId?: string|null }} [item] élément du fil
 */
export function importTargetNav(resourceType, resourceRef, item = null) {
  const type = String(resourceType || '').toLowerCase();
  if (!IMPORT_TYPE_META[type] || item?.available === false) return null;
  const nav = {
    tab: IMPORT_TYPE_META[type].tab,
    focusType: type,
    focusRef: String(resourceRef || ''),
  };
  return type === 'zone' ? { ...nav, mapId: item?.mapId ?? null } : nav;
}

export const MODULE_STUB_OPTIONS = [
  { value: 'plants', label: 'Biodiversité' },
  { value: 'glossary', label: 'Glossaire' },
  { value: 'tutorials', label: 'Tutoriels' },
  { value: 'foodweb', label: 'Réseau trophique' },
  { value: 'visit', label: 'Visite' },
  { value: 'quiz', label: 'Quiz' },
];

/**
 * @type {import('../shared/journal/JournalEmbedPicker.jsx').JournalEmbedType[]}
 */
export const JOURNAL_EMBED_TYPES = [
  {
    value: 'plant',
    label: 'Espèce',
    input: 'search',
    fieldLabel: 'Rechercher une espèce',
    placeholder: 'ex. Noisetier',
  },
  {
    value: 'glossary',
    label: 'Terme de glossaire',
    input: 'search',
    fieldLabel: 'Rechercher un terme',
    placeholder: 'ex. Compost',
  },
  {
    value: 'tutorial',
    label: 'Tutoriel',
    input: 'search',
    fieldLabel: 'Rechercher un tutoriel',
    placeholder: 'ex. Arrosage',
  },
  {
    value: 'zone',
    label: 'Zone de la carte',
    input: 'search',
    fieldLabel: 'Rechercher une zone',
    placeholder: 'ex. Mare',
  },
  {
    value: 'species_observation',
    label: 'Une de mes observations',
    input: 'search',
    fieldLabel: 'Rechercher dans mes observations',
    placeholder: 'ex. Mésange, ou une date',
  },
  {
    value: 'id_key',
    label: 'Clé d’identification',
    input: 'search',
    fieldLabel: 'Rechercher une clé',
    placeholder: 'ex. Arbres',
  },
  {
    value: 'module_stub',
    label: 'Rappel de module',
    input: 'select',
    fieldLabel: 'Module',
    options: MODULE_STUB_OPTIONS,
    defaultRef: 'plants',
  },
];

export const JOURNAL_EMBED_TYPE_LABELS = Object.fromEntries(
  JOURNAL_EMBED_TYPES.map((t) => [t.value, t.label]),
);
