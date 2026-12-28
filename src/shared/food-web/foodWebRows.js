/**
 * Lignes d'un réseau trophique prêtes à lire (liste, détail d'un lien), communes à ForetMap et à
 * G&L : le sens affiché est toujours celui de la flèche du graphe.
 */

import { orientInteraction } from '../foodWebTypes.js';
import { readElsewhere, readInScope } from './foodWebGraphModel.js';

/**
 * Extrémités orientées d'une interaction, prêtes à l'affichage. Chaque extrémité porte
 * `outOfScope` (hors de la carte ou de la zone) et `elsewhere` (cartes où elle vit, `null`
 * sans information) pour la mention « vit ailleurs : … » de la liste.
 */
export function describeRow(row) {
  if (!row) return null;
  const oriented = orientInteraction(row.from_id, row.to_id, row.interaction_type);
  const endpoint = (id) => {
    if (id == null) return { id: null, name: 'Environnement', emoji: '🌍', outOfScope: false };
    const isFrom = Number(id) === Number(row.from_id);
    const outOfScope = !readInScope(isFrom ? row.from_in_scope : row.to_in_scope);
    return {
      id: isFrom ? row.from_id : row.to_id,
      name: isFrom ? row.from_name : row.to_name,
      emoji: isFrom ? row.from_emoji : row.to_emoji,
      outOfScope,
      elsewhere: outOfScope ? readElsewhere(isFrom ? row.from_elsewhere : row.to_elsewhere) : null,
    };
  };
  return {
    tail: endpoint(oriented.tailId),
    head: endpoint(oriented.headId),
    relation: oriented.relation,
    symmetric: oriented.symmetric,
  };
}

/** Lignes regroupées par type d'interaction, types triés (liste). */
export function groupRowsByType(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const key = row.interaction_type || 'autre';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr'));
}
