'use strict';

const { withTransaction } = require('../database');
const { lockGlTeamRow } = require('./glVitality');
const { getGameplaySettings } = require('./glSettings');
const { FEUILLET_SELECT, formatFeuilletRow, upsertFeuilletState } = require('./glLoreFeuillets');
const { applyFeuilletVitalityEffects, computeEffacementPct } = require('./glLoreFeuilletEffects');
const {
  resolveLoreFeuilletRetrigger,
  resolveLoreBoolSetting,
} = require('./glLoreFeuilletRetrigger');
const { recordFeuilletEvent } = require('./glLoreFeuilletEvents');
const { BIOME_TO_PAYS, biomeToPays } = require('./glBiomePays');
const { resolveChapterFeuilletPool } = require('./glFeuilletChapterPool');

function resolveLoreSettings(gameRow, gameplaySettings) {
  return {
    retrigger: resolveLoreFeuilletRetrigger(gameRow, gameplaySettings),
    effacementEnabled: resolveLoreBoolSetting(
      gameRow,
      'lore_effacement_enabled',
      gameplaySettings,
      'loreEffacementEnabled',
      true,
    ),
    gemmeCostsEnabled: resolveLoreBoolSetting(
      gameRow,
      'lore_gemme_costs_enabled',
      gameplaySettings,
      'loreGemmeCostsEnabled',
      false,
    ),
    heartRewardsEnabled: resolveLoreBoolSetting(
      gameRow,
      'lore_heart_rewards_enabled',
      gameplaySettings,
      'loreHeartRewardsEnabled',
      true,
    ),
  };
}

async function isFeuilletRevealedForTeam(deps, gameId, teamId, feuilletCode) {
  const row = await deps.queryOne(
    `SELECT status, discovered_at
       FROM gl_game_feuillet_states
      WHERE game_id = ? AND team_id = ? AND feuillet_code = ?
      LIMIT 1`,
    [gameId, teamId, feuilletCode],
  );
  if (!row) return false;
  if (row.discovered_at) return true;
  return String(row.status || '') !== 'locked';
}

async function findSpeciesLinkedFeuillet(deps, gameId, teamId, speciesCode, exclure = []) {
  const row = await deps.queryOne(
    `SELECT ${FEUILLET_SELECT}
       FROM gl_lore_feuillets f
      WHERE f.statut = 'actif'
        AND f.lien_canal = 'espece'
        AND f.lien_ref = ?
      LIMIT 1`,
    [speciesCode],
  );
  if (!row || exclure.includes(String(row.feuillet_code))) return null;
  const revealed = await isFeuilletRevealedForTeam(deps, gameId, teamId, row.feuillet_code);
  return revealed ? null : row;
}

async function findNextPaysFeuillet(deps, gameId, teamId, pays, exclure = []) {
  const sansPasseur = exclure.length
    ? `AND f.feuillet_code NOT IN (${exclure.map(() => '?').join(', ')})`
    : '';
  const rows = await deps.queryAll(
    `SELECT ${FEUILLET_SELECT}
       FROM gl_lore_feuillets f
      WHERE f.statut = 'actif'
        AND f.lien_canal = 'espece_pays'
        AND f.lien_pays = ?
        ${sansPasseur}
        AND NOT EXISTS (
          SELECT 1 FROM gl_game_feuillet_states s
           WHERE s.game_id = ? AND s.team_id = ? AND s.feuillet_code = f.feuillet_code
             AND (s.discovered_at IS NOT NULL OR s.status <> 'locked')
        )
      ORDER BY f.lien_ordre_recit ASC, f.feuillet_code ASC
      LIMIT 1`,
    [pays, ...exclure, gameId, teamId],
  );
  return rows[0] || null;
}

/** Premier feuillet du pool du chapitre que l'équipe n'a pas encore trouvé. */
async function findNextChapterPoolFeuillet(deps, gameId, teamId, chapterId, exclure = []) {
  if (!chapterId) return null;
  const pool = await resolveChapterFeuilletPool(deps, { chapterId });
  for (const row of pool) {
    if (exclure.includes(String(row.feuillet_code))) continue;
    if (!(await isFeuilletRevealedForTeam(deps, gameId, teamId, row.feuillet_code))) return row;
  }
  return null;
}

/**
 * Feuillet à révéler pour l'étude d'une espèce, du plus spécifique au plus large :
 *   1. le feuillet dédié à cette espèce (`lien_canal = 'espece'`) ;
 *   2. le prochain feuillet du pays de l'espèce (`lien_canal = 'espece_pays'`) ;
 *   3. **repli** : le premier feuillet non trouvé du pool du chapitre.
 *
 * Sans (3), l'étude d'espèce plafonnait au nombre de feuillets `espece_pays` du pays —
 * 3 pour le pays 1 contre 15 pour le pays 4, alors que chaque chapitre propose une
 * cinquantaine d'espèces — et ne rapportait **rien** pour les biomes hors voyage
 * (mangrove, prairie/steppe), qui n'ont pas de pays.
 *
 * `exclure` : codes de feuillet qu'aucune des trois voies ne rend. En partie « Tenir », ce sont
 * les pages du Passeur du plateau (lot contenu-2, 23/11/2026) : la page de route se lit à toute
 * la caravane au souffle, elle ne se gagne pas aussi par une fiche d'espèce.
 */
async function pickFeuilletForSpeciesStudy(
  deps,
  { gameId, teamId, chapterId = null, speciesCode, biomeSlug, exclure = [] },
) {
  const exclus = (Array.isArray(exclure) ? exclure : []).map(String);
  const direct = await findSpeciesLinkedFeuillet(deps, gameId, teamId, speciesCode, exclus);
  if (direct) return direct;
  const pays = biomeToPays(biomeSlug);
  if (pays != null) {
    const next = await findNextPaysFeuillet(deps, gameId, teamId, pays, exclus);
    if (next) return next;
  }
  return findNextChapterPoolFeuillet(deps, gameId, teamId, chapterId, exclus);
}

/** Pages actives du Passeur d'un plateau (`gl_tenir_passeur_pages`) ; `[]` sans plateau ni table. */
async function pagesDuPasseur(deps, plateau) {
  const n = Number(plateau);
  if (!Number.isInteger(n) || n < 1) return [];
  try {
    const rows = await deps.queryAll(
      'SELECT feuillet_code FROM gl_tenir_passeur_pages WHERE plateau = ? AND actif = 1',
      [n],
    );
    return rows.map((r) => String(r.feuillet_code));
  } catch (err) {
    if (err?.errno === 1146) return [];
    throw err;
  }
}

async function revealFeuilletForSpeciesStudy(
  deps,
  { gameId, teamId, speciesCode, biomeSlug, actorType, actorId, actorName = null, isMj = false },
) {
  // La partie est chargée d'abord : le repli du picking a besoin du chapitre.
  const game = await deps.queryOne(
    `SELECT g.id, g.chapter_id, g.status, g.tenir_profil, g.lore_feuillet_retrigger,
            g.lore_effacement_enabled, g.lore_gemme_costs_enabled, g.lore_heart_rewards_enabled,
            ch.plateau_number
       FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
      WHERE g.id = ? LIMIT 1`,
    [gameId],
  );
  if (!game) return null;
  // Même borne que `awardFeuilletFromConsultation` : hors d'une partie en cours ou en pause,
  // étudier une espèce reste acquis au joueur mais ne fait apparaître aucune page.
  if (!['live', 'paused'].includes(String(game.status || '').toLowerCase())) return null;

  const gameplaySettings = await getGameplaySettings();
  const loreSettings = resolveLoreSettings(game, gameplaySettings);
  // Partie « Tenir » : les pages du Passeur du plateau ne se gagnent pas par une fiche d'espèce.
  const tenir = require('./glTenir').isTenirGame(gameplaySettings, game);
  const exclure = tenir ? await pagesDuPasseur(deps, game.plateau_number) : [];

  let feuillet = null;
  let effacementPct = 0;
  let vitalityPayload = null;
  await withTransaction(async (tx) => {
    feuillet = null;
    effacementPct = 0;
    vitalityPayload = null;
    // Verrou d'équipe puis choix de la page SOUS la transaction (comme
    // `commitFeuilletDiscovery`) : sans lui, deux études lancées au même instant — deux
    // onglets, deux membres de l'équipe — choisissaient la même page et en appliquaient
    // chacune les effets. La seconde attend, relit, et prend la page suivante.
    await lockGlTeamRow(tx, teamId);
    feuillet = await pickFeuilletForSpeciesStudy(tx, {
      gameId,
      teamId,
      chapterId: game.chapter_id,
      speciesCode,
      biomeSlug,
      exclure,
    });
    if (!feuillet) return;

    if (loreSettings.effacementEnabled) {
      const existing = await tx.queryOne(
        `SELECT effacement_pct FROM gl_game_feuillet_states
          WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
        [gameId, teamId, feuillet.feuillet_code],
      );
      effacementPct = computeEffacementPct(feuillet, existing?.effacement_pct || 0);
    }

    vitalityPayload = await applyFeuilletVitalityEffects(tx, {
      gameId,
      teamId,
      feuillet,
      settings: gameplaySettings,
      loreSettings,
      actorId: String(actorId),
      reason: feuillet.titre || feuillet.feuillet_code,
    });
    await upsertFeuilletState(tx, {
      gameId,
      teamId,
      feuilletCode: feuillet.feuillet_code,
      status: effacementPct >= 100 ? 'effaced' : 'discovered',
      effacementPct,
      unlockedVia: 'espece',
      kingdomZoneId: null,
      discoveredByPlayerId: actorId != null ? String(actorId) : null,
      discoveredByName: actorName || null,
      discoveredSource: 'espece',
    });
  });
  if (!feuillet) return null;

  await recordFeuilletEvent(
    gameId,
    teamId,
    actorType,
    String(actorId),
    'feuillet_discovered',
    {
      feuilletCode: feuillet.feuillet_code,
      titre: feuillet.titre,
      effacementPct,
      source: 'espece',
      speciesCode,
      vitality: vitalityPayload,
    },
    { tenir },
  );

  return formatFeuilletRow(feuillet, {
    isMj,
    progressStatus: effacementPct >= 100 ? 'effaced' : 'discovered',
    effacementPct,
    discoveredBy: actorName || null,
    discoveredByPlayerId: actorId != null ? String(actorId) : null,
    discoveredSource: 'espece',
  });
}

module.exports = {
  BIOME_TO_PAYS,
  biomeToPays,
  pickFeuilletForSpeciesStudy,
  pagesDuPasseur,
  revealFeuilletForSpeciesStudy,
};
