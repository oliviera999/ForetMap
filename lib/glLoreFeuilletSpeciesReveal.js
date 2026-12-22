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
 * `exclure` : codes de feuillet qu'aucune des trois voies ne rend. `repliChapitre: false` ferme
 * la voie (3). En partie « Tenir » (chantier « pages », DEC-165 et DEC-175), une page n'a qu'une
 * voie : la fiche ne donne que la série de son pays, jamais une page de zone, du Passeur, du
 * prologue ni de la boîte (`pagesHorsFiche`), et une série épuisée ne donne plus de page.
 */
async function pickFeuilletForSpeciesStudy(
  deps,
  { gameId, teamId, chapterId = null, speciesCode, biomeSlug, exclure = [], repliChapitre = true },
) {
  const exclus = (Array.isArray(exclure) ? exclure : []).map(String);
  const direct = await findSpeciesLinkedFeuillet(deps, gameId, teamId, speciesCode, exclus);
  if (direct) return direct;
  const pays = biomeToPays(biomeSlug);
  if (pays != null) {
    const next = await findNextPaysFeuillet(deps, gameId, teamId, pays, exclus);
    if (next) return next;
  }
  if (!repliChapitre) return null;
  return findNextChapterPoolFeuillet(deps, gameId, teamId, chapterId, exclus);
}

/**
 * Pages qu'une fiche d'espèce ne donne jamais en partie « Tenir » : elles ont une autre voie.
 * Tous mondes confondus — une fiche étudiée au monde 2 ne donne pas une page du Passeur du
 * monde 4 : les pages du Passeur, celles des zones du plateau, le prologue (liasse IV) et la
 * boîte (offertes à l'ouverture et à la clôture).
 */
async function pagesHorsFiche(deps) {
  const lire = async (sql) => {
    try {
      return await deps.queryAll(sql);
    } catch (err) {
      if (err?.errno === 1146) return []; // base sans la table (migration en retard)
      throw err;
    }
  };
  const rows = [
    ...(await lire('SELECT feuillet_code FROM gl_tenir_passeur_pages WHERE actif = 1')),
    ...(await lire('SELECT feuillet_code FROM gl_chasse_zones WHERE feuillet_code IS NOT NULL')),
    ...(await lire(
      `SELECT feuillet_code FROM gl_lore_feuillets
        WHERE liasse = 'IV' OR offert_ouverture = 1 OR offert_cloture = 1`,
    )),
  ];
  return [...new Set(rows.map((r) => String(r.feuillet_code)))];
}

async function revealFeuilletForSpeciesStudy(
  deps,
  { gameId, teamId, speciesCode, biomeSlug, actorType, actorId, actorName = null, isMj = false },
) {
  // La partie est chargée d'abord : le repli du picking a besoin du chapitre.
  const game = await deps.queryOne(
    `SELECT g.id, g.chapter_id, g.status, g.tenir_profil, g.tenir_overrides_json,
            g.lore_feuillet_retrigger,
            g.lore_effacement_enabled, g.lore_gemme_costs_enabled, g.lore_heart_rewards_enabled
       FROM gl_games g
      WHERE g.id = ? LIMIT 1`,
    [gameId],
  );
  if (!game) return null;
  // Même borne que `awardFeuilletFromConsultation` : hors d'une partie en cours ou en pause,
  // étudier une espèce reste acquis au joueur mais ne fait apparaître aucune page.
  if (!['live', 'paused'].includes(String(game.status || '').toLowerCase())) return null;

  const gameplaySettings = await getGameplaySettings();
  const loreSettings = resolveLoreSettings(game, gameplaySettings);
  // Partie « Tenir » : une page, une voie ; et la page d'une fiche entre dans la limite de la
  // semaine (`tenir_pages_par_semaine`). Au-delà, la fiche compte, sans page.
  const { isTenirGame, resolveTenirSettings, resolvePagesParSemaine } = require('./glTenir');
  const tenir = isTenirGame(gameplaySettings, game);
  const exclure = tenir ? await pagesHorsFiche(deps) : [];
  const plafond =
    tenir && !isMj && actorId != null
      ? resolvePagesParSemaine(resolveTenirSettings(gameplaySettings, game))
      : null;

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
    if (plafond != null) {
      // L'élève est verrouillé avant de compter : deux fiches lues au même instant ne passent
      // pas ensemble la dernière place de la semaine.
      await tx.queryOne('SELECT id FROM gl_players WHERE id = ? FOR UPDATE', [actorId]);
      const { countPagesSemaine } = require('./glChasse');
      const { isoWeekOf } = require('./glTenir');
      if ((await countPagesSemaine(tx, actorId, isoWeekOf())) >= plafond) return;
    }
    feuillet = await pickFeuilletForSpeciesStudy(tx, {
      gameId,
      teamId,
      chapterId: game.chapter_id,
      speciesCode,
      biomeSlug,
      exclure,
      repliChapitre: !tenir,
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
  pagesHorsFiche,
  revealFeuilletForSpeciesStudy,
};
