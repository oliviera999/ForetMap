/**
 * Les catégories du lexique du voyage, dites à un élève (corrections visuelles, étape 12) : à
 * l'affichage seulement, la base garde ses clés et l'administration ses libellés. L'ordre est
 * celui de la liste et du filtre.
 */
export const LEXIQUE_CATEGORIES = [
  { value: 'cosmologie', label: 'Le monde' },
  { value: 'menace', label: 'Ce qui s’efface' },
  { value: 'peuple', label: 'Les peuples' },
  { value: 'personnage', label: 'Les personnages' },
  { value: 'creature', label: 'Les créatures' },
  { value: 'objet', label: 'Les objets' },
  { value: 'lieu', label: 'Les lieux' },
  { value: 'rituel', label: 'Les gestes' },
  { value: 'concept', label: 'Les idées' },
  { value: 'epoque', label: 'Les époques' },
];

/** Libellé d'un terme servi par l'API (`categorie`, à défaut son `categorie_label`). */
export function libelleCategorieLexique(terme) {
  const cle = String(terme?.categorie || '').toLowerCase();
  return (
    LEXIQUE_CATEGORIES.find((c) => c.value === cle)?.label ||
    terme?.categorie_label ||
    terme?.categorie ||
    ''
  );
}
