import { NO_RELATION_TEXT } from './foodWebSelectionModel.js';

/**
 * Habillage du choix d'espèces (`FoodWebSelectionPicker.jsx`) : classes et phrases de ForetMap,
 * par défaut. G&L passe les siennes (`src/gl/utils/glFoodWebSelection.js`).
 */

export const SELECTION_CLASSES = Object.freeze({
  picker: 'card pedago-foodweb__start',
  title: 'pedago-foodweb__start-title',
  subtitle: 'pedago-foodweb__start-subtitle',
  hint: 'section-sub',
  list: 'pedago-foodweb__start-list',
  chip: 'pedago-chip-btn',
  chipFeatured: 'pedago-foodweb__start-chip--featured',
  chipOutside: 'pedago-foodweb__start-chip--outside',
  chipNote: 'pedago-foodweb__chip-note',
  active: 'active',
  search: 'pedago-foodweb__start-search',
  input: 'form-input',
  bar: 'card pedago-foodweb__startbar pedago-foodweb__selbar',
  barRow: 'pedago-foodweb__selbar-row',
  barLabel: 'pedago-foodweb__startbar-label',
  selected: 'pedago-foodweb__selchip',
  remove: 'pedago-foodweb__selchip-remove',
  button: 'btn btn-secondary btn-sm',
  notice: 'pedago-foodweb__highlight-notice',
});

export const SELECTION_TEXTS = Object.freeze({
  title: 'Choisis les espèces à observer',
  intro:
    "Touche une ou plusieurs espèces : le réseau montre ce qu'elles mangent, qui les mange et qui les aide. Touche-la de nouveau pour la retirer.",
  empty: "Aucune espèce n'a encore de relation sur cette carte.",
  featured: 'Espèces phares de la carte',
  outside: 'vit sur une autre carte',
  noRelation: NO_RELATION_TEXT,
  /** Une seule espèce, sans aucune relation ici (`name` vide : espèce inconnue). */
  absentAlone: (name) =>
    `${name ? `« ${name} » n’a` : 'L’espèce d’où tu viens n’a'} encore aucune interaction enregistrée dans cette sélection — élargis la carte ou la zone, ou demande à un professeur d’ajouter ses relations.`,
  absent: (names) => `${names} : ${NO_RELATION_TEXT} dans cette sélection.`,
  /** Des relations existent, hors du cadrage ou réservées au cycle 4. */
  hidden: (names) => `${names} : ses relations ne sont pas dans ce cadrage ou à ton niveau.`,
});
