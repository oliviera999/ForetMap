'use strict';

/**
 * Mondes visités par un élève : les chapitres de ses parties (`gl_team_members`), hors brouillon,
 * avec leurs biomes. Source unique des totaux de ses progrès (`lib/glPlayerStats.js`) et du
 * catalogue des espèces (`GET /api/gl/biomes/visited`).
 *
 * Même règle que `loadPlayerMaxPlateau` pour ce qui compte comme joué, mais sans combler : un
 * élève arrivé au plateau 2 n'a pas visité le plateau 1.
 */

const { loadBiomesForChapterIds } = require('./glChapterBiomes');

const inList = (values) => values.map(() => '?').join(',');

/** @returns {Promise<Map<string, { chapterIds: Set<number>, biomeSlugs: Set<string> }>>} */
async function loadVisitedWorlds(queryAll, playerIds) {
  const visited = new Map();
  if (!playerIds.length) return visited;
  const rows = await queryAll(
    `SELECT DISTINCT m.player_id, g.chapter_id, cb.biome_slug
       FROM gl_team_members m
       JOIN gl_games g ON g.id = m.game_id
  LEFT JOIN gl_chapter_biomes cb ON cb.chapter_id = g.chapter_id
      WHERE m.player_id IN (${inList(playerIds)})
        AND g.status <> 'draft'
        AND g.chapter_id IS NOT NULL`,
    playerIds,
  );
  for (const row of rows) {
    const id = String(row.player_id);
    if (!visited.has(id)) visited.set(id, { chapterIds: new Set(), biomeSlugs: new Set() });
    const worlds = visited.get(id);
    worlds.chapterIds.add(Number(row.chapter_id));
    if (row.biome_slug) worlds.biomeSlugs.add(String(row.biome_slug));
  }
  return visited;
}

/**
 * Mondes visités d'un élève, dans l'ordre du voyage, sans ceux qui n'ont aucun biome.
 * @returns {Promise<Array<{ chapterId: number, title: string, plateauNumber: number|null,
 *   biomes: Array<{ slug: string, nom: string }> }>>}
 */
async function listVisitedWorlds(db, playerId) {
  const id = String(playerId);
  const chapterIds = [...((await loadVisitedWorlds(db.queryAll, [id])).get(id)?.chapterIds || [])];
  if (!chapterIds.length) return [];
  const [chapters, biomes] = await Promise.all([
    db.queryAll(
      `SELECT id, title, plateau_number FROM gl_chapters
        WHERE id IN (${inList(chapterIds)}) ORDER BY order_index ASC, id ASC`,
      chapterIds,
    ),
    loadBiomesForChapterIds(db, chapterIds),
  ]);
  return chapters
    .map((c) => ({
      chapterId: Number(c.id),
      title: String(c.title || ''),
      plateauNumber: c.plateau_number == null ? null : Number(c.plateau_number),
      biomes: (biomes.get(Number(c.id)) || []).map(({ slug, nom }) => ({ slug, nom })),
    }))
    .filter((world) => world.biomes.length > 0);
}

module.exports = { loadVisitedWorlds, listVisitedWorlds };
