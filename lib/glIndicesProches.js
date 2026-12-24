'use strict';

/**
 * « Trois indices près de votre pion » (`DEC-191`, complète `DEC-148`) : au tableau, pendant la
 * fouille ou la sonde, la projection ne montre que les indices des pages les plus proches du pion
 * de l'équipe active. On fouille toujours partout : rien ici ne ferme une zone.
 *
 * Le serveur choisit et ne rend que des `zoneKey` : ni coordonnée, ni distance.
 */

const { loadPages, loadZonesForGame } = require('./glChasse');
const { resolveSurface, resolveTenirSettings } = require('./glTenir');
const { rapportDuPlateau, RAPPORT_DEFAUT } = require('./glPlateauImage');

/** Au plus trois indices, une colonne chacun. */
const INDICES_MAX = 3;

/** Une page qui dort encore, ou qu'une piste a révélée : celles dont l'indice sert à chercher. */
const ETATS_A_CHERCHER = new Set(['endormie', 'revelee']);

/**
 * Les pages les plus proches du pion (pur). Distance mesurée sur l'image : `dx`, et `dy` ramené à
 * la largeur par le rapport hauteur / largeur de la peinture. Égalité : l'`ordre` de la zone.
 *
 * @param {object} p
 * @param {Array<{ id: number, zoneKey: string, ordre: number, indice: string,
 *   centre: { x: number, y: number }|null }>} p.zones
 * @param {Map<number, { etat: string }>} p.pages état par zone ; absente : elle dort
 * @param {{ x: number, y: number }|null} p.pion coordonnées normalisées (0-1)
 * @param {number} [p.rapport] hauteur / largeur de la peinture
 * @returns {string[]} au plus `INDICES_MAX` `zoneKey`, dans l'ordre du chapitre : jamais « la plus
 *   proche d'abord », qui dirait une distance
 */
function indicesProches({ zones = [], pages = new Map(), pion = null, rapport = RAPPORT_DEFAUT }) {
  if (!pion || !Number.isFinite(pion.x) || !Number.isFinite(pion.y)) return [];
  return zones
    .filter((z) => z.centre && String(z.indice || '').trim())
    .filter((z) => ETATS_A_CHERCHER.has(String(pages.get(z.id)?.etat || 'endormie')))
    .map((z) => ({
      z,
      d: Math.hypot(z.centre.x - pion.x, (z.centre.y - pion.y) * rapport),
    }))
    .sort((a, b) => a.d - b.d || a.z.ordre - b.z.ordre || a.z.id - b.z.id)
    .slice(0, INDICES_MAX)
    .sort((a, b) => a.z.ordre - b.z.ordre || a.z.id - b.z.id)
    .map(({ z }) => z.zoneKey);
}

/**
 * Ce que `GET /games/:id/chasse` sert : les `zoneKey` proches de l'équipe active, ou `null` quand
 * la surface n'est pas `tableau`, la phase n'est pas `jeu`, ou qu'aucune équipe n'a la main.
 *
 * @param {object} db
 * @param {{ game: object, settings: object, round: object|null }} p `round` : `loadRoundView`
 * @returns {Promise<string[]|null>}
 */
async function loadIndicesProches(db, { game, settings, round }) {
  if (!round || round.phase !== 'jeu' || round.equipeActiveId == null) return null;
  if (resolveSurface(game, settings) !== 'tableau') return null;
  const pion = await db.queryOne(
    `SELECT COALESCE(t.position_x_pct, m.x_pct) AS x, COALESCE(t.position_y_pct, m.y_pct) AS y,
            ch.map_image_url, ch.plateau_number
       FROM gl_teams t
       INNER JOIN gl_games g ON g.id = t.game_id
       LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
       LEFT JOIN gl_chapter_markers m ON m.id = t.position_marker_id
      WHERE t.id = ? AND t.game_id = ? LIMIT 1`,
    [round.equipeActiveId, game.id],
  );
  if (!pion || pion.x == null || pion.y == null) return [];
  const zones = await loadZonesForGame(db, game, resolveTenirSettings(settings, game));
  const pages = await loadPages(db, Number(game.id));
  const rapport = await rapportDuPlateau({
    mapImageUrl: pion.map_image_url,
    plateau: pion.plateau_number,
  });
  return indicesProches({
    zones,
    pages,
    pion: { x: Number(pion.x) / 100, y: Number(pion.y) / 100 },
    rapport,
  });
}

module.exports = { INDICES_MAX, indicesProches, loadIndicesProches };
