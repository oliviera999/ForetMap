'use strict';

const { clampVitality } = require('./glVitality');

function emptyVitalityFlows() {
  return {
    heartsGained: 0,
    heartsLost: 0,
    gemsGained: 0,
    gemsLost: 0,
  };
}

function ensurePlayerFlows(map, playerId) {
  const id = Number(playerId);
  if (!Number.isFinite(id) || id <= 0) return null;
  if (!map[id]) map[id] = emptyVitalityFlows();
  return map[id];
}

function applyDelta(flows, heartsDelta, gemsDelta) {
  if (heartsDelta > 0) flows.heartsGained += heartsDelta;
  else if (heartsDelta < 0) flows.heartsLost += Math.abs(heartsDelta);
  if (gemsDelta > 0) flows.gemsGained += gemsDelta;
  else if (gemsDelta < 0) flows.gemsLost += Math.abs(gemsDelta);
}

function parsePayloadJson(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
}

function applyVitalityChangeEvent(flowsByPlayer, payload) {
  if (!payload) return;
  const healthDelta = Number(payload.healthDelta) || 0;
  const powerDelta = Number(payload.powerDelta) || 0;
  const results = Array.isArray(payload.results) ? payload.results : [];
  for (const r of results) {
    const flows = ensurePlayerFlows(flowsByPlayer, r.playerId);
    if (!flows) continue;
    applyDelta(flows, healthDelta, powerDelta);
  }
}

function applySpellCastEvent(flowsByPlayer, payload) {
  if (!payload) return;
  const contributions = Array.isArray(payload.contributions) ? payload.contributions : [];
  for (const c of contributions) {
    const flows = ensurePlayerFlows(flowsByPlayer, c.playerId);
    if (!flows) continue;
    const hearts = Number(c.hearts) || 0;
    const gems = Number(c.gems) || 0;
    if (hearts > 0) flows.heartsLost += hearts;
    if (gems > 0) flows.gemsLost += gems;
  }
}

function applyMarketTrade(flowsByPlayer, trade, sides) {
  const lowId = Number(trade.player_low_id);
  const highId = Number(trade.player_high_id);
  const lowSide = sides.find((s) => Number(s.player_id) === lowId);
  const highSide = sides.find((s) => Number(s.player_id) === highId);
  if (!lowSide || !highSide) return;

  const lowHealth = Number(lowSide.offer_health) || 0;
  const lowPower = Number(lowSide.offer_power) || 0;
  const highHealth = Number(highSide.offer_health) || 0;
  const highPower = Number(highSide.offer_power) || 0;

  const lowFlows = ensurePlayerFlows(flowsByPlayer, lowId);
  const highFlows = ensurePlayerFlows(flowsByPlayer, highId);
  if (!lowFlows || !highFlows) return;

  applyDelta(lowFlows, -lowHealth + highHealth, -lowPower + highPower);
  applyDelta(highFlows, -highHealth + lowHealth, -highPower + lowPower);
}

/**
 * M22 (audit du 1er décembre 2026) — causes du grand livre (`gl_resource_ledger`, migration 334)
 * qui ne sont ni un gain ni une dépense : la bourse de départ, les mouvements de réserve de la
 * caravane (une ligne `kind = 'reserve'` n'est jamais lue, ces causes sont exclues par sûreté),
 * le remboursement d'un sort (déduit des dépenses) et l'échange du Marché (compté depuis
 * `gl_market_trades`, comme avant, pour ne pas le compter deux fois), et la conversion cœurs →
 * gemmes de la migration 373 (M24).
 */
const LEDGER_CAUSES_HORS_FLUX = Object.freeze([
  'depart',
  'reserve_entree',
  'reserve_sortie',
  'reserve_seuil',
  'sort_rembourse',
  'echange',
  // Conversion de la migration 373 : ni gain ni dépense (audit du 02/12, M24 ; les cœurs
  // convertis sont déjà comptés en « cœurs gagnés » par leurs lignes d'origine).
  'migration',
]);

function isMissingLedger(err) {
  return err?.errno === 1146 || err?.code === 'ER_NO_SUCH_TABLE';
}

function isUnknownColumn(err) {
  return err?.errno === 1054 || err?.code === 'ER_BAD_FIELD_ERROR';
}

/**
 * Lignes du grand livre des parties données, agrégées par partie, joueur et cause (deltas
 * effectifs : un gain rogné par le plafond y est déjà à sa valeur appliquée). Base sans livre
 * (table 334 absente) : aucune ligne, toutes les parties retombent sur l'ancien calcul.
 */
async function loadLedgerFlowRows(queryAll, gameIds) {
  if (!gameIds.length) return [];
  const placeholders = gameIds.map(() => '?').join(',');
  const select = (kindFilter) => `
    SELECT game_id, player_id, cause,
           SUM(CASE WHEN delta_health > 0 THEN delta_health ELSE 0 END) AS gain_h,
           SUM(CASE WHEN delta_health < 0 THEN -delta_health ELSE 0 END) AS perte_h,
           SUM(CASE WHEN delta_power > 0 THEN delta_power ELSE 0 END) AS gain_g,
           SUM(CASE WHEN delta_power < 0 THEN -delta_power ELSE 0 END) AS perte_g
      FROM gl_resource_ledger
     WHERE game_id IN (${placeholders}) ${kindFilter}
     GROUP BY game_id, player_id, cause`;
  try {
    return await queryAll(select("AND kind = 'bourse'"), gameIds);
  } catch (err) {
    if (isMissingLedger(err)) return [];
    // Colonne `kind` absente (base d'avant la migration 338) : toutes les lignes sont des bourses.
    if (isUnknownColumn(err)) return queryAll(select(''), gameIds);
    throw err;
  }
}

/**
 * Flux d'un joueur depuis le grand livre. « Gagnées » : mouvements positifs hors départ,
 * réserve et remboursement ; « dépensées » : mouvements négatifs hors réserve, nets des
 * remboursements (jamais sous 0).
 */
function applyLedgerRows(flowsByPlayer, rows) {
  const rembourse = {};
  for (const row of rows) {
    const flows = ensurePlayerFlows(flowsByPlayer, row.player_id);
    if (!flows) continue;
    const cause = String(row.cause || '');
    const id = Number(row.player_id);
    if (cause === 'sort_rembourse') {
      if (!rembourse[id]) rembourse[id] = { h: 0, g: 0 };
      rembourse[id].h += Number(row.gain_h) || 0;
      rembourse[id].g += Number(row.gain_g) || 0;
      continue;
    }
    if (LEDGER_CAUSES_HORS_FLUX.includes(cause)) continue;
    flows.heartsGained += Number(row.gain_h) || 0;
    flows.heartsLost += Number(row.perte_h) || 0;
    flows.gemsGained += Number(row.gain_g) || 0;
    flows.gemsLost += Number(row.perte_g) || 0;
  }
  for (const [id, r] of Object.entries(rembourse)) {
    const flows = flowsByPlayer[id];
    if (!flows) continue;
    flows.heartsLost = Math.max(0, flows.heartsLost - r.h);
    flows.gemsLost = Math.max(0, flows.gemsLost - r.g);
  }
}

async function aggregateVitalityFlowsForClass(queryAll, classId) {
  const flowsByPlayer = {};
  const cid = Number(classId);
  if (!Number.isFinite(cid) || cid <= 0) return flowsByPlayer;

  const games = await queryAll('SELECT id FROM gl_games WHERE class_id = ?', [cid]);
  const gameIds = games.map((g) => Number(g.id)).filter(Boolean);

  // M22 : une partie qui a un grand livre est comptée depuis lui (toutes les sources de
  // « Tenir » : pages tenues, Trame, carnet complet, dons, parures, chapardeur…) ; une partie
  // sans livre (avant la migration 334) garde l'ancien calcul sur ses évènements.
  const ledgerRows = await loadLedgerFlowRows(queryAll, gameIds);
  const ledgerGameIds = new Set(ledgerRows.map((r) => Number(r.game_id)));
  applyLedgerRows(flowsByPlayer, ledgerRows);
  const fallbackGameIds = gameIds.filter((id) => !ledgerGameIds.has(id));

  if (fallbackGameIds.length > 0) {
    const placeholders = fallbackGameIds.map(() => '?').join(',');
    const events = await queryAll(
      `SELECT event_type, payload_json
         FROM gl_game_events
        WHERE game_id IN (${placeholders})
          AND event_type IN ('vitality_change', 'spell_cast')`,
      fallbackGameIds,
    );
    for (const ev of events) {
      const payload = parsePayloadJson(ev.payload_json);
      if (ev.event_type === 'vitality_change') {
        applyVitalityChangeEvent(flowsByPlayer, payload);
      } else if (ev.event_type === 'spell_cast') {
        applySpellCastEvent(flowsByPlayer, payload);
      }
    }
  }

  const tradeRows = await queryAll(
    `SELECT t.id, t.player_low_id, t.player_high_id,
            s.player_id, s.offer_health, s.offer_power
       FROM gl_market_trades t
       JOIN gl_market_trade_sides s ON s.trade_id = t.id
      WHERE t.class_id = ? AND t.status = 'completed'
      ORDER BY t.id ASC, s.player_id ASC`,
    [cid],
  );
  const tradesById = new Map();
  for (const row of tradeRows) {
    const tradeId = Number(row.id);
    if (!tradesById.has(tradeId)) {
      tradesById.set(tradeId, {
        trade: {
          id: tradeId,
          player_low_id: row.player_low_id,
          player_high_id: row.player_high_id,
        },
        sides: [],
      });
    }
    tradesById.get(tradeId).sides.push({
      player_id: row.player_id,
      offer_health: row.offer_health,
      offer_power: row.offer_power,
    });
  }
  for (const { trade, sides } of tradesById.values()) {
    applyMarketTrade(flowsByPlayer, trade, sides);
  }

  return flowsByPlayer;
}

/** Types d'accusés comptés dans « mes progrès » → clé du compteur et clé du total. */
const LEARNING_TYPES = Object.freeze({
  species: { learned: 'species_learned', total: 'species_total' },
  glossary: { learned: 'glossary_learned', total: 'glossary_total' },
  tutorial: { learned: 'tutorials_read', total: 'tutorials_total' },
});

const inList = (values) => values.map(() => '?').join(',');

/**
 * Mondes visités par chaque élève : les chapitres de ses parties (`gl_team_members`), hors
 * brouillon, avec leurs biomes. Même règle que `loadPlayerMaxPlateau` pour ce qui compte comme
 * joué, mais sans combler : un élève arrivé au plateau 2 n'a pas visité le plateau 1.
 * @returns {Promise<Map<string, { chapterIds: Set<number>, biomeSlugs: Set<string> }>>}
 */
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

/** Catalogue étudiable : espèces et mots actifs avec leurs biomes, tutoriels publiés. */
async function loadLearnableCatalog(queryAll) {
  const [species, glossary, glossaryBiomes, tutorials] = await Promise.all([
    queryAll("SELECT species_code, biome_slug FROM gl_species WHERE statut = 'actif'"),
    queryAll("SELECT glossary_code, all_biomes FROM gl_glossary_terms WHERE statut = 'actif'"),
    queryAll('SELECT glossary_code, biome_slug FROM gl_glossary_term_biomes'),
    queryAll('SELECT id, chapter_id FROM gl_tutorials WHERE is_published = 1'),
  ]);
  const biomesByTerm = new Map();
  for (const row of glossaryBiomes) {
    const code = String(row.glossary_code);
    if (!biomesByTerm.has(code)) biomesByTerm.set(code, []);
    biomesByTerm.get(code).push(String(row.biome_slug));
  }
  return {
    species: species.map((r) => ({
      code: String(r.species_code),
      biomes: r.biome_slug ? [String(r.biome_slug)] : [],
    })),
    glossary: glossary.map((r) => ({
      code: String(r.glossary_code),
      partout: Number(r.all_biomes) === 1,
      biomes: biomesByTerm.get(String(r.glossary_code)) || [],
    })),
    tutorials: tutorials.map((r) => ({
      code: String(r.id),
      chapterId: r.chapter_id == null ? null : Number(r.chapter_id),
    })),
  };
}

/**
 * Totaux d'un élève : le contenu des mondes qu'il a visités, plus ce qu'il a déjà
 * étudié ailleurs (monde d'une autre partie, fiche archivée depuis) — le total n'est donc jamais
 * sous le nombre étudié. Sans monde visité, espèces et mots n'ont pas de total (`null`). Un
 * tutoriel sans chapitre est général : il compte pour tous.
 *
 * @param {{ species: Array<object>, glossary: Array<object>, tutorials: Array<object> }} catalog
 * @param {{ chapterIds: Set<number>, biomeSlugs: Set<string> }|undefined} worlds
 * @param {Record<string, Set<string>>|undefined} learned codes étudiés, par type d'accusé
 */
function computePlayerCatalogTotals(catalog, worlds, learned) {
  const biomes = worlds?.biomeSlugs || new Set();
  const chapters = worlds?.chapterIds || new Set();
  const size = (items, isVisible, type) => {
    const codes = new Set(learned?.[type] || []);
    for (const item of items) if (isVisible(item)) codes.add(item.code);
    return codes.size;
  };
  const inVisitedBiome = (item) => item.partout || item.biomes.some((slug) => biomes.has(slug));
  return {
    species_total: biomes.size ? size(catalog.species, inVisitedBiome, 'species') : null,
    glossary_total: biomes.size ? size(catalog.glossary, inVisitedBiome, 'glossary') : null,
    tutorials_total: size(
      catalog.tutorials,
      (t) => t.chapterId == null || chapters.has(t.chapterId),
      'tutorial',
    ),
  };
}

/**
 * Apprentissages de plusieurs élèves : compteurs et totaux propres à chacun.
 * @returns {Promise<Record<number, { species_learned: number, glossary_learned: number,
 *   tutorials_read: number, catalogTotals: object }>>}
 */
async function aggregateLearningForPlayers(queryAll, playerIds) {
  const ids = playerIds.map((id) => String(id));
  if (ids.length === 0) return {};

  const types = Object.keys(LEARNING_TYPES);
  const [catalog, visited, acks] = await Promise.all([
    loadLearnableCatalog(queryAll),
    loadVisitedWorlds(queryAll, ids),
    queryAll(
      `SELECT reader_user_id, target_type, target_code
         FROM gl_learning_acknowledgements
        WHERE reader_user_type = 'gl_player'
          AND reader_user_id IN (${inList(ids)})
          AND target_type IN (${inList(types)})`,
      [...ids, ...types],
    ),
  ]);

  const learnedById = new Map(
    ids.map((id) => [id, Object.fromEntries(types.map((type) => [type, new Set()]))]),
  );
  for (const row of acks) {
    const type = String(row.target_type || '').toLowerCase();
    learnedById.get(String(row.reader_user_id))?.[type]?.add(String(row.target_code));
  }

  const byPlayerId = {};
  for (const id of ids) {
    const learned = learnedById.get(id);
    const row = { catalogTotals: computePlayerCatalogTotals(catalog, visited.get(id), learned) };
    for (const type of types) row[LEARNING_TYPES[type].learned] = learned[type].size;
    byPlayerId[Number(id)] = row;
  }
  return byPlayerId;
}

function buildPlayerStatsRow(player, vitalityFlows, learning, vitalityEnabled) {
  const learningStats = {
    species_learned: learning?.species_learned ?? 0,
    glossary_learned: learning?.glossary_learned ?? 0,
    tutorials_read: learning?.tutorials_read ?? 0,
  };
  const vitalityStats = vitalityEnabled
    ? {
        hearts: clampVitality(player.health_points),
        gems: clampVitality(player.power_points),
        hearts_gained: vitalityFlows?.heartsGained ?? 0,
        hearts_lost: vitalityFlows?.heartsLost ?? 0,
        gems_gained: vitalityFlows?.gemsGained ?? 0,
        gems_lost: vitalityFlows?.gemsLost ?? 0,
      }
    : {};

  return {
    id: Number(player.id),
    pseudo: player.pseudo,
    first_name: player.first_name,
    last_name: player.last_name,
    last_seen: player.last_seen || null,
    stats: {
      ...vitalityStats,
      ...learningStats,
    },
    catalogTotals: learning?.catalogTotals || null,
  };
}

/**
 * Totaux de la classe : la somme des totaux de chaque élève, puisque les compteurs de la classe
 * additionnent ceux des élèves. Un élève sans total compte pour ce qu'il a étudié ; si personne
 * n'a de total, la classe n'en a pas non plus (`null`).
 */
function sumCatalogTotals(playerRows) {
  const out = {};
  for (const { learned, total } of Object.values(LEARNING_TYPES)) {
    const known = playerRows.some((row) => row.catalogTotals?.[total] != null);
    out[total] = known
      ? playerRows.reduce(
          (sum, row) => sum + Number(row.catalogTotals?.[total] ?? row.stats?.[learned] ?? 0),
          0,
        )
      : null;
  }
  return out;
}

function computeClassTotals(playerRows, vitalityEnabled) {
  const totals = {
    species_learned: 0,
    glossary_learned: 0,
    tutorials_read: 0,
    active_players: playerRows.length,
  };
  if (vitalityEnabled) {
    totals.hearts = 0;
    totals.gems = 0;
    totals.hearts_gained = 0;
    totals.hearts_lost = 0;
    totals.gems_gained = 0;
    totals.gems_lost = 0;
  }
  for (const row of playerRows) {
    const s = row.stats || {};
    totals.species_learned += Number(s.species_learned) || 0;
    totals.glossary_learned += Number(s.glossary_learned) || 0;
    totals.tutorials_read += Number(s.tutorials_read) || 0;
    if (vitalityEnabled) {
      totals.hearts += Number(s.hearts) || 0;
      totals.gems += Number(s.gems) || 0;
      totals.hearts_gained += Number(s.hearts_gained) || 0;
      totals.hearts_lost += Number(s.hearts_lost) || 0;
      totals.gems_gained += Number(s.gems_gained) || 0;
      totals.gems_lost += Number(s.gems_lost) || 0;
    }
  }
  return { ...totals, catalog: sumCatalogTotals(playerRows) };
}

async function buildClassStats(db, classId, { vitalityEnabled = false } = {}) {
  const cid = Number(classId);
  const players = await db.queryAll(
    `SELECT id, pseudo, first_name, last_name, health_points, power_points, last_seen
       FROM gl_players
      WHERE class_id = ? AND is_active = 1
      ORDER BY pseudo ASC`,
    [cid],
  );

  const [vitalityFlows, learningById] = await Promise.all([
    vitalityEnabled ? aggregateVitalityFlowsForClass(db.queryAll, cid) : Promise.resolve({}),
    aggregateLearningForPlayers(
      db.queryAll,
      players.map((p) => p.id),
    ),
  ]);

  const playerRows = players.map((p) => {
    const id = Number(p.id);
    return buildPlayerStatsRow(
      p,
      vitalityFlows[id] || emptyVitalityFlows(),
      learningById[id],
      vitalityEnabled,
    );
  });

  const classTotals = computeClassTotals(playerRows, vitalityEnabled);
  return {
    classId: cid,
    players: playerRows,
    classTotals,
    catalogTotals: classTotals.catalog,
    vitalityEnabled: !!vitalityEnabled,
  };
}

async function buildPlayerStats(db, playerId, { vitalityEnabled = false } = {}) {
  const pid = Number(playerId);
  const player = await db.queryOne(
    `SELECT id, class_id, pseudo, first_name, last_name, health_points, power_points, last_seen
       FROM gl_players
      WHERE id = ? AND is_active = 1
      LIMIT 1`,
    [pid],
  );
  if (!player) return null;

  const classId = Number(player.class_id);
  const [vitalityFlows, learningById] = await Promise.all([
    vitalityEnabled ? aggregateVitalityFlowsForClass(db.queryAll, classId) : Promise.resolve({}),
    aggregateLearningForPlayers(db.queryAll, [pid]),
  ]);

  const row = buildPlayerStatsRow(
    player,
    vitalityFlows[pid] || emptyVitalityFlows(),
    learningById[pid],
    vitalityEnabled,
  );

  return {
    ...row,
    classId,
    vitalityEnabled: !!vitalityEnabled,
  };
}

module.exports = {
  emptyVitalityFlows,
  applyDelta,
  applyVitalityChangeEvent,
  applySpellCastEvent,
  applyMarketTrade,
  applyLedgerRows,
  LEDGER_CAUSES_HORS_FLUX,
  aggregateVitalityFlowsForClass,
  aggregateLearningForPlayers,
  computePlayerCatalogTotals,
  sumCatalogTotals,
  buildClassStats,
  buildPlayerStats,
};
