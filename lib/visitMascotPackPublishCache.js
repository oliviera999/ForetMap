'use strict';

/**
 * Statut « publié » des packs de mascottes, gardé en mémoire pour la route des images
 * (`GET /api/visit/mascot-packs/:packId/assets/:filename`).
 *
 * Chantier G&L « recette », lot reseau-1 (DEC-128) : chaque image d'un état animé (pions et
 * oiseau de Gnomes & Licornes, guide de la Visite) lisait la ligne du pack en base — une
 * requête SQL par image, et une séance en sert des centaines. Le statut se lit désormais une
 * fois et se garde ici :
 * - invalidé à la publication, au retrait, à la suppression ou à l'import d'un pack
 *   (`invalidateVisitMascotPackPublishState`, appelé par les routes du studio) ;
 * - sinon relu au bout de cinq minutes (`PUBLISH_STATE_TTL_MS`) : une écriture qui ne passe
 *   pas par ces routes (semis des mascottes livrées, traduction d'un ancien réglage de
 *   visibilité, autre processus du serveur) est prise en compte au plus tard à ce terme.
 *
 * Un pack absent n'est pas gardé : il est relu à chaque fois (rare, et un pack créé juste après
 * doit être servi aussitôt).
 */

const PUBLISH_STATE_TTL_MS = 5 * 60 * 1000;
/** Borne de la table : au-delà, l'entrée la plus ancienne sort (un pack par entrée, ~100 octets). */
const MAX_ENTRIES = 2000;

/** @type {Map<string, { published: boolean, at: number }>} */
const states = new Map();

/**
 * Statut d'un pack : `{ published }`, ou `null` si le pack n'existe pas.
 * @param {string} packId
 * @param {(packId: string) => Promise<{ is_published?: unknown } | null | undefined>} loadRow
 *   lecture de la ligne (`SELECT id, is_published …`)
 * @param {{ now?: number }} [options]
 * @returns {Promise<{ published: boolean } | null>}
 */
async function readVisitMascotPackPublishState(packId, loadRow, { now = Date.now() } = {}) {
  const key = String(packId || '').trim();
  if (!key) return null;
  const cached = states.get(key);
  if (cached && now - cached.at < PUBLISH_STATE_TTL_MS) return { published: cached.published };
  const row = await loadRow(key);
  if (!row) {
    states.delete(key);
    return null;
  }
  const published = !!Number(row.is_published);
  states.delete(key);
  states.set(key, { published, at: now });
  if (states.size > MAX_ENTRIES) states.delete(states.keys().next().value);
  return { published };
}

/**
 * Oublie le statut d'un pack (publication, retrait, suppression, import) ; sans argument, de
 * tous les packs.
 * @param {string} [packId]
 */
function invalidateVisitMascotPackPublishState(packId) {
  if (packId === undefined || packId === null || packId === '') {
    states.clear();
    return;
  }
  states.delete(String(packId).trim());
}

/** Nombre d'entrées gardées (tests). */
function visitMascotPackPublishStateSize() {
  return states.size;
}

module.exports = {
  PUBLISH_STATE_TTL_MS,
  readVisitMascotPackPublishState,
  invalidateVisitMascotPackPublishState,
  visitMascotPackPublishStateSize,
};
