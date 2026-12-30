/**
 * Arbre des groupes emboîtés → choix d'une liste déroulante : chaque groupe sous celui qui le
 * contient, dans l'ordre reçu, décalé selon sa profondeur. Fonction pure.
 *
 * Un groupe dont le parent manque passe à la racine ; `courant`, absent de l'arbre (liste pas encore
 * lue), reste proposé tel quel : la fiche ne perd jamais son groupe en silence.
 *
 * @param {Array<{ id: string, parent_id?: string|null, name?: string, label_simple?: string|null }>} items
 * @param {string} [courant] groupe actuel de la fiche
 * @returns {Array<{ id: string, label: string }>}
 */
export function glCladeOptions(items, courant = '') {
  const groupes = Array.isArray(items) ? items : [];
  const connus = new Set(groupes.map((g) => g.id));
  const enfants = new Map();
  for (const groupe of groupes) {
    const parent = connus.has(groupe.parent_id) ? groupe.parent_id : null;
    enfants.set(parent, [...(enfants.get(parent) || []), groupe]);
  }
  const options = [];
  const ajouter = (parent, profondeur) => {
    for (const { id, name, label_simple: simple } of enfants.get(parent) || []) {
      const nom = name || id;
      const label = simple && simple !== nom ? `${nom} — ${simple}` : nom;
      options.push({ id, label: `${'\u00a0\u00a0\u00a0'.repeat(profondeur)}${label}` });
      ajouter(id, profondeur + 1);
    }
  };
  ajouter(null, 0);
  if (courant && !options.some((o) => o.id === courant)) {
    options.unshift({ id: courant, label: courant });
  }
  return options;
}
