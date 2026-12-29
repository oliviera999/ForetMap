import { INTERACTION_TYPES_CORE } from '../../shared/foodWebTypes.js';
import { filterItemsForProfile } from '../../shared/food-web/foodWebProfileModel.js';
import { foodWebTypesForPedagoLevel } from '../../shared/food-web/foodWebTypesForLevel.js';

/**
 * Réseau trophique de G&L : ce qu'un joueur voit, et l'habillage du choix d'espèces commun avec
 * ForetMap (`src/shared/food-web/FoodWebSelectionPicker.jsx`).
 */

/**
 * Les joueurs sont en 6e et G&L n'enregistre pas de niveau de classe : tous suivent la règle du
 * cycle 3 (`src/shared/pedagoVisibilityCore.js`), sans symbiose, compétition ni cycle de l'azote.
 */
const NIVEAU_JOUEUR = Object.freeze({ etape: 'college', niveau: 'cycle3' });
const TYPES_JOUEUR = Object.freeze(
  foodWebTypesForPedagoLevel(NIVEAU_JOUEUR, INTERACTION_TYPES_CORE),
);

/** Relations montrées : toutes au prof, celles de la 6e à un joueur. */
export function relationsVisibles(rows, { voitTout = false } = {}) {
  return filterItemsForProfile(rows, { allowedTypes: voitTout ? null : TYPES_JOUEUR });
}

/** Clés de mémoire de session, une par biome. */
export const CLE_SELECTION = 'gl.foodweb.selection';

export const CLASSES_SELECTION = Object.freeze({
  picker: 'gl-food-web-choix__corps',
  title: 'gl-food-web-choix__titre',
  subtitle: 'gl-food-web-choix__titre',
  hint: 'gl-hint',
  list: 'gl-food-web-choix__liste',
  chip: 'gl-food-web-choix__puce',
  chipFeatured: '',
  chipOutside: 'est-ailleurs',
  chipNote: 'gl-food-web-choix__note',
  active: 'est-choisie',
  search: 'gl-field gl-food-web-choix__recherche',
  input: 'gl-input',
  bar: 'gl-food-web-choix gl-food-web-choix__corps',
  barRow: 'gl-food-web-choix__rang',
  barLabel: 'gl-food-web-choix__titre',
  selected: 'gl-food-web-choix__espece',
  remove: 'gl-food-web-choix__retirer',
  button: 'gl-btn gl-btn--secondary',
  notice: 'gl-hint',
});

const rienIci = (noms) => `${noms} : aucune relation à montrer ici.`;

export const TEXTES_SELECTION = Object.freeze({
  title: 'Quelles espèces veux-tu suivre ?',
  intro:
    'Touche une ou plusieurs espèces : le réseau montre ce qu’elles mangent et qui les mange. Touche-la de nouveau pour la retirer.',
  empty: 'Aucune espèce n’a encore de relation à montrer ici.',
  featured: '',
  outside: 'vit dans un autre biome',
  noRelation: 'aucune relation à montrer',
  // Une seule phrase pour les trois cas : un joueur n'apprend pas qu'un lien lui est caché.
  absentAlone: (nom) => rienIci(nom ? `« ${nom} »` : 'Cette espèce'),
  absent: rienIci,
  hidden: rienIci,
});
