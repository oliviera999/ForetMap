'use strict';

/**
 * « Tenir à deux » v2 — la chasse (spec § 5 et § 6) : zones cachées d'un plateau, fouilles au
 * clic, questions de chasse (fixe puis thème de secours), pages trouvées / réparées / tenues,
 * pistes de veillée, carnet de la classe, oiseau témoin (position seulement), carnet complet.
 *
 * Invariants (§ 2) : une mauvaise réponse ne retire rien et ne dit jamais « faux » ; aucune
 * ressource pour une bonne réponse de chasse, réparation comprise ; une seule monnaie, les
 * gemmes (ensemble unifié, M1) : + 1 aux lecteurs présents d'une page tenue, + 1 à tous au
 * carnet complet ; les polygones ne sortent jamais vers un élève ; l'oiseau est muet et sans
 * nom (identifiant `kraa` toléré dans le code).
 *
 * La sonde (décision 37, 24/11/2026) : une bonne réponse à une question de case donne le droit
 * de toucher un dessin du plateau pour lire « chaud », « tiède » ou « froid ». Ni question, ni
 * page, ni fouille consommée ; son empreinte se range avec celles des fouilles, marquée `sonde`.
 */

const glRandom = require('./glRandom');
const glClock = require('./glClock');
const { NIVEAUX_ADMIS_SQL } = require('./glNiveauxAdmis');
const { insertGameEvent } = require('./glGameEvents');
const { isPointInPolygon } = require('./shared/glPointInPolygon');
const { presentQuestion, verifyPresentationAnswer } = require('./qcmChoices');
const { pasEncore, resoudreRetour } = require('./glRetourQcm');
const { consumePresentationJti } = require('./qcmPresentationUse');
const {
  recevoirPage,
  snapshotTeamFeuilletPossession,
  upsertFeuilletState,
} = require('./glLoreFeuillets');
const { applyPlayerVitalityDelta, resolveVitalityCaps } = require('./glVitality');
const { moduleOuvert } = require('./shared/glTenirEscalierCore');
const {
  resolveTenirSettings,
  resolveZonesParPlateau,
  resolveFouillesParTour,
  resourceOfPeople,
  isoWeekOf,
  bornesSemaineIso,
  listPresentMembers,
  parseJsonColumn,
  resolveFouillesSousVoile,
  resolvePagesParSemaine,
  surplusReserveActif,
} = require('./glTenir');

const ETATS_FOUILLABLES = new Set(['endormie', 'revelee', 'palie']);
/** Refus d'une fouille licorne sur une zone pâlie (M2) : aucune fouille consommée. */
const MESSAGE_ZONE_PALIE = 'Cette zone a pâli : les Gnomes savent la réparer.';
const ETATS_TROUVEES = new Set(['trouvee', 'reparee', 'tenue']);
/** Effet du tour (`gl_game_tenir_effets.kind`) : le droit de sonder, un par bonne réponse de case. */
const KIND_SONDE = 'sonde';
const LECTURE_PREFIX = 'LECT-';
const KRAA_ETATS = new Set([
  'froid',
  'tiede',
  'chaud',
  'zone',
  'page_trouvee',
  'page_tenue',
  'deja_trouvee',
]);

function fail(code, status = 400, extra = {}) {
  const err = new Error(code);
  err.status = status;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

/**
 * Une présentation ne s'essaie qu'une fois. Le jeton porte l'empreinte de la bonne réponse :
 * sans ce refus, les quatre `choiceId` du même jeton suffisent à la trouver
 * (`lib/qcmPresentationUse.js`, même garde que `routes/gl/games/qcm.js`).
 */
async function consumeOnce(tx, { jti, gameId, teamId, questionCode }) {
  const consumed = await consumePresentationJti(tx, { jti, gameId, teamId, questionCode });
  if (consumed === 'already_used') throw fail('JETON_DEJA_UTILISE', 409);
}

function normalizePoint(x, y) {
  const px = Number(x);
  const py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  if (px < 0 || px > 1 || py < 0 || py > 1) return null;
  return { x: px, y: py };
}

function polygonPoints(raw) {
  const poly = parseJsonColumn(raw, null);
  if (!Array.isArray(poly)) return [];
  return poly
    .map((p) => (Array.isArray(p) ? { x: Number(p[0]), y: Number(p[1]) } : null))
    .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
}

function formatZone(row) {
  return {
    id: Number(row.id),
    zoneKey: String(row.zone_key),
    plateau: Number(row.plateau),
    feuilletCode: String(row.feuillet_code),
    indice: String(row.indice || ''),
    points: polygonPoints(row.polygone_json),
    centre:
      row.centre_x != null && row.centre_y != null
        ? { x: Number(row.centre_x), y: Number(row.centre_y) }
        : null,
    rangCase: row.rang_case != null ? Number(row.rang_case) : null,
    questionCode: row.question_code ? String(row.question_code) : null,
    themeSecours: row.theme_secours ? String(row.theme_secours) : null,
    especes: parseJsonColumn(row.especes_json, []) || [],
    // M22 : termes de glossaire qui donnent la réponse de la question de zone.
    glossaire: parseJsonColumn(row.glossaire_json, []) || [],
    ordre: Number(row.ordre) || 0,
  };
}

/** Les N premières zones actives et prêtes du plateau de la partie (N = `zones_par_plateau`). */
async function loadZonesForGame(db, game, resolved) {
  const plateau = Number(game?.plateau_number) || 1;
  const n = resolveZonesParPlateau(resolved, plateau);
  if (!n) return [];
  // Les zones du chapitre de la partie d'abord ; à défaut, celles du plateau sans chapitre.
  const chapterId = Number(game?.chapter_id) || 0;
  const rows = await db.queryAll(
    `SELECT id, zone_key, plateau, feuillet_code, indice, polygone_json, centre_x, centre_y,
            rang_case, question_code, theme_secours, especes_json, glossaire_json, ordre
       FROM gl_chasse_zones
      WHERE plateau = ? AND actif = 1 AND geometrie_prete = 1
        AND (chapter_id = ? OR chapter_id IS NULL)
      ORDER BY (chapter_id = ?) DESC, ordre ASC, id ASC
      LIMIT ${Math.max(0, Math.min(50, n))}`,
    [plateau, chapterId, chapterId],
  );
  return rows.map(formatZone);
}

async function loadGameForChasse(db, gameId) {
  return db.queryOne(
    `SELECT g.id, g.chapter_id, g.status, g.current_round_number, g.tenir_profil,
            g.tenir_overrides_json, g.tenir_surface, ch.plateau_number
       FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
      WHERE g.id = ? LIMIT 1`,
    [gameId],
  );
}

/**
 * Pages de la partie (`gl_game_chasse_pages`) indexées par `zone_id`. `lock` : lecture
 * verrouillante (`FOR UPDATE`), dans une transaction — elle lit le dernier état validé, pas
 * l'instantané REPEATABLE READ pris à la première lecture de la transaction (M7, audit du
 * 30 novembre 2026).
 */
async function loadPages(db, gameId, { lock = false } = {}) {
  const rows = await db.queryAll(
    `SELECT zone_id, etat, trouvee_par_team_id, trouvee_at, tenue_par_team_id, tenue_at,
            reparee_at, palissement_json, revelee_par_team_id
       FROM gl_game_chasse_pages WHERE game_id = ?${lock ? ' FOR UPDATE' : ''}`,
    [gameId],
  );
  const map = new Map();
  for (const r of rows) {
    map.set(Number(r.zone_id), {
      zoneId: Number(r.zone_id),
      etat: String(r.etat),
      trouveeParTeamId: r.trouvee_par_team_id != null ? Number(r.trouvee_par_team_id) : null,
      trouveeAt: r.trouvee_at,
      tenueParTeamId: r.tenue_par_team_id != null ? Number(r.tenue_par_team_id) : null,
      tenueAt: r.tenue_at,
      repareeAt: r.reparee_at,
      reveleeParTeamId: r.revelee_par_team_id != null ? Number(r.revelee_par_team_id) : null,
      palissement: parseJsonColumn(r.palissement_json, {}) || {},
    });
  }
  return map;
}

/** Au passage en `live` : une ligne `endormie` par zone active (idempotent). */
async function initChassePagesForGame(db, gameId, { settings = null } = {}) {
  const game = await loadGameForChasse(db, gameId);
  if (!game) return 0;
  const gameplay = settings || (await require('./glSettings').getGameplaySettings());
  const resolved = resolveTenirSettings(gameplay, game);
  const zones = await loadZonesForGame(db, game, resolved);
  let created = 0;
  for (const z of zones) {
    const r = await db.execute(
      `INSERT IGNORE INTO gl_game_chasse_pages (game_id, zone_id, etat, updated_at) VALUES (?, ?, 'endormie', NOW())`,
      [gameId, z.id],
    );
    created += Number(r?.affectedRows) || 0;
  }
  return created;
}

// ---------------------------------------------------------------------
// Géométrie (pur)
// ---------------------------------------------------------------------

function findZoneAtPoint(zones, point) {
  if (!point) return null;
  for (const z of zones) {
    if (z.points.length >= 3 && isPointInPolygon(point.x, point.y, z.points)) return z;
  }
  return null;
}

function distance(a, b) {
  const dx = Number(a.x) - Number(b.x);
  const dy = Number(a.y) - Number(b.y);
  return Math.sqrt(dx * dx + dy * dy);
}

/** Zone `endormie` ou `palie` la plus proche du point (centroïde), ou `null`. */
function nearestSleepingZone(zones, pages, point) {
  let best = null;
  let bestD = Infinity;
  for (const z of zones) {
    const page = pages.get(z.id);
    const etat = page?.etat || 'endormie';
    if (etat !== 'endormie' && etat !== 'palie') continue;
    if (!z.centre) continue;
    const d = distance(point, z.centre);
    if (d < bestD) {
      bestD = d;
      best = z;
    }
  }
  return best ? { zone: best, distance: bestD } : null;
}

function verdictForDistance(d, seuils) {
  const chaud = Number(seuils?.chaud);
  const tiede = Number(seuils?.tiede);
  const c = Number.isFinite(chaud) ? chaud : 0.06;
  const t = Number.isFinite(tiede) ? tiede : 0.15;
  if (d <= c) return 'chaud';
  if (d <= t) return 'tiede';
  return 'froid';
}

// ---------------------------------------------------------------------
// Quota de fouilles
// ---------------------------------------------------------------------

async function countEffet(db, gameId, roundNumber, kind, teamId) {
  const rows = await db.queryAll(
    `SELECT team_id, payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = ? AND kind = ? AND (team_id IS NULL OR team_id = ?)`,
    [gameId, roundNumber, kind, teamId],
  );
  let n = 0;
  for (const r of rows) {
    const p = parseJsonColumn(r.payload_json, {}) || {};
    n += Number.isInteger(Number(p.n)) ? Number(p.n) : 1;
  }
  return n;
}

/**
 * Fouilles du tour déjà faites par l'équipe (toutes, réparations comprises). Une sonde n'est
 * pas une fouille : son empreinte (`sonde = 1`) ne compte pas. `lock` : lecture verrouillante,
 * pour le contrôle du quota dans la transaction d'une fouille (M7, audit du 30 novembre 2026) —
 * le verrou de l'équipe sérialise deux fouilles, mais une lecture simple relirait l'instantané
 * pris avant ce verrou (dans `gesteDEquipeTx`) et laisserait passer une fouille de trop.
 */
async function countFouillesUtilisees(db, gameId, teamId, round, { lock = false } = {}) {
  const row = await db.queryOne(
    `SELECT COUNT(*) AS c FROM gl_game_chasse_empreintes WHERE game_id = ? AND team_id = ? AND round_number = ? AND sonde = 0${lock ? ' FOR UPDATE' : ''}`,
    [gameId, teamId, round],
  );
  return Number(row?.c) || 0;
}

/**
 * Sondes de l'équipe pour le tour : `droits` (effets `sonde` du tour, un par bonne réponse à une
 * question de case), `utilisees` (empreintes de sonde du tour), `restantes`. Aucun stock : hors
 * tour ou tour clos, il n'en reste aucune — une sonde non jouée ne passe pas au tour suivant.
 * @returns {Promise<{ droits: number, utilisees: number, restantes: number }>}
 */
async function sondesRestantes(db, { gameId, roundNumber, teamId }) {
  const rien = { droits: 0, utilisees: 0, restantes: 0 };
  const round = Number(roundNumber) || 0;
  if (!round) return rien;
  const tour = await db.queryOne(
    'SELECT phase FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1',
    [gameId, round],
  );
  if (!tour || String(tour.phase || '') === 'clos') return rien;
  const droits =
    Number(
      (
        await db.queryOne(
          'SELECT COUNT(*) AS c FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?',
          [gameId, round, KIND_SONDE, teamId],
        )
      )?.c,
    ) || 0;
  if (!droits) return rien;
  const utilisees =
    Number(
      (
        await db.queryOne(
          'SELECT COUNT(*) AS c FROM gl_game_chasse_empreintes WHERE game_id = ? AND team_id = ? AND round_number = ? AND sonde = 1',
          [gameId, teamId, round],
        )
      )?.c,
    ) || 0;
  return { droits, utilisees, restantes: Math.max(0, droits - utilisees) };
}

/**
 * Verdict d'une sonde au point `point` (pur) : le calcul d'une fouille tombée à côté — distance
 * au centre de la zone endormie ou pâlie la plus proche, seuils `fouille_seuils`. À l'intérieur
 * d'une zone pas encore trouvée (endormie, révélée ou pâlie), au moins « chaud » : jamais
 * « tiède » ni « froid », même au bord d'une grande zone, et jamais le verdict `zone`. Dans une
 * zone déjà trouvée, le calcul ordinaire, sans dire qu'elle est trouvée.
 * @returns {'chaud'|'tiede'|'froid'}
 */
function verdictDeSonde(zones, pages, point, seuils) {
  const zone = findZoneAtPoint(zones, point);
  if (zone && !ETATS_TROUVEES.has(pages.get(zone.id)?.etat || 'endormie')) return 'chaud';
  const near = nearestSleepingZone(zones, pages, point);
  return near ? verdictForDistance(near.distance, seuils) : 'froid';
}

/**
 * Fouilles restantes de l'équipe pour le tour (M2 de l'ensemble unifié, 17 novembre 2026) :
 * `fouilles_par_tour` (2) pour les deux peuples, `fouilles_sous_voile` (1) sous le voile sauf
 * Abri / Cordée, + Grand Regard, moins les fouilles déjà faites ce tour. Une équipe gnome répare
 * une zone pâlie avec une fouille ordinaire : la fouille de réparation en plus a disparu.
 */
async function fouillesRestantes(
  db,
  { gameId, roundNumber, team, resolved, sousVoile = false, lock = false },
) {
  const round = Number(roundNumber) || 0;
  let base = resolveFouillesParTour(resolved);
  if (sousVoile) {
    const abri = round ? await countEffet(db, gameId, round, 'abri', team.id) : 0;
    const cordee = round
      ? await db.queryOne(
          `SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND round_number = ? AND kind = 'cordee'
              AND (team_id = ? OR source_team_id = ?) LIMIT 1`,
          [gameId, round, team.id, team.id],
        )
      : null;
    if (!abri && !cordee) base = Math.min(base, resolveFouillesSousVoile(resolved));
  }
  const bonus = round ? await countEffet(db, gameId, round, 'fouilles_bonus', team.id) : 0;
  const quota = base + bonus;
  const utilisees = await countFouillesUtilisees(db, gameId, team.id, round, { lock });
  return { quota, utilisees, restantes: Math.max(0, quota - utilisees) };
}

async function isSousVoile(db, gameId, team) {
  const state = await db.queryOne(
    'SELECT voile_position FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1',
    [gameId],
  );
  const position = Number(state?.voile_position ?? -1);
  if (position < 0) return false;
  const game = await db.queryOne('SELECT chapter_id FROM gl_games WHERE id = ? LIMIT 1', [gameId]);
  const markers = await db.queryAll(
    'SELECT id, order_index FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC',
    [game?.chapter_id],
  );
  const { teamPathIndex } = require('./shared/glBoardPathCore');
  const idx = teamPathIndex(team, markers);
  return idx != null && idx <= position;
}

// ---------------------------------------------------------------------
// Questions de chasse (fixe, puis thème de secours)
// ---------------------------------------------------------------------

async function loadQuestionRow(db, code) {
  return db.queryOne(
    `SELECT * FROM gl_qcm_questions WHERE question_code = ? AND statut = 'actif' LIMIT 1`,
    [code],
  );
}

async function pickChasseQuestion(db, { gameId, zone, chapterId }) {
  const vues = await db.queryAll(
    'SELECT question_code FROM gl_game_chasse_questions_vues WHERE game_id = ? AND zone_id = ?',
    [gameId, zone.id],
  );
  const dejaVues = new Set(vues.map((v) => String(v.question_code)));
  if (zone.questionCode && !dejaVues.has(zone.questionCode)) {
    const fixed = await loadQuestionRow(db, zone.questionCode);
    if (fixed) return fixed;
  }
  const biomes = await db.queryAll(
    'SELECT biome_slug FROM gl_chapter_biomes WHERE chapter_id = ? ORDER BY order_index ASC',
    [chapterId],
  );
  const slugs = biomes.map((b) => String(b.biome_slug));
  // Question de secours : niveaux admis seulement (6ᵉ / cycle 3, `lib/glNiveauxAdmis.js`) —
  // une fouille est toujours en mode « tenir », une question de lycée n'y sort jamais.
  const niveauxSql = `niveau IN (${NIVEAUX_ADMIS_SQL.map(() => '?').join(', ')})`;
  const params = [zone.themeSecours, ...NIVEAUX_ADMIS_SQL];
  // … et « posée en partie » (`usage_tenir`, migration 345) : pas de taxonomie générée.
  let where = `statut = 'actif' AND usage_tenir = 1 AND categorie_slug = ? AND ${niveauxSql}`;
  if (slugs.length) {
    where += ` AND biome_slug IN (${slugs.map(() => '?').join(', ')})`;
    params.push(...slugs);
  }
  if (dejaVues.size) {
    where += ` AND question_code NOT IN (${[...dejaVues].map(() => '?').join(', ')})`;
    params.push(...dejaVues);
  }
  let rows = await db.queryAll(`SELECT * FROM gl_qcm_questions WHERE ${where}`, params);
  if (!rows.length) {
    // Thème épuisé : on repart du début (jamais bloquant), toujours aux niveaux admis.
    rows = await db.queryAll(
      `SELECT * FROM gl_qcm_questions
        WHERE statut = 'actif' AND usage_tenir = 1 AND categorie_slug = ? AND ${niveauxSql}`,
      [zone.themeSecours, ...NIVEAUX_ADMIS_SQL],
    );
  }
  if (!rows.length && zone.questionCode) return loadQuestionRow(db, zone.questionCode);
  if (!rows.length) return null;
  return glRandom.pick(rows, { gameId });
}

/** Tire la question d'une zone (fixe, puis thème de secours) et la marque vue. */
async function tirerQuestionDeZone(db, { gameId, zone, chapterId }) {
  const row = await pickChasseQuestion(db, { gameId, zone, chapterId });
  if (!row) throw fail('CHASSE_SANS_QUESTION', 409);
  await db.execute(
    'INSERT IGNORE INTO gl_game_chasse_questions_vues (game_id, zone_id, question_code, created_at) VALUES (?, ?, ?, NOW())',
    [gameId, zone.id, row.question_code],
  );
  return row;
}

/**
 * Identifiant de présentation de la question d'une fouille (DEC-128) : la question servie par la
 * fouille et sa reprise (`questionOuverte`) le partagent — une seule réponse vaut pour une
 * fouille (`consumeOnce`), même si la question a été servie deux fois.
 */
function jtiDeLaFouille(eventId) {
  return `chasse-fouille-${Number(eventId)}`;
}

function presenterQuestionDeZone(row, { gameId, teamId, zoneKey, jti = null }) {
  return presentQuestion(row, [], { game: { gameId, teamId, zoneKey }, ...(jti ? { jti } : {}) });
}

async function presentChasseQuestion(db, { gameId, teamId, zone, chapterId }) {
  const row = await tirerQuestionDeZone(db, { gameId, zone, chapterId });
  return presenterQuestionDeZone(row, { gameId, teamId, zoneKey: zone.zoneKey });
}

// ---------------------------------------------------------------------
// Oiseau témoin : position et état, jamais de texte
// ---------------------------------------------------------------------

async function setKraaTx(tx, gameId, { x, y, etat }) {
  const state = KRAA_ETATS.has(etat) ? etat : 'zone';
  const kraa = { x, y, etat: state, at: new Date().toISOString() };
  await tx.execute(
    'UPDATE gl_game_tenir_state SET kraa_json = ?, updated_at = NOW() WHERE game_id = ?',
    [JSON.stringify(kraa), gameId],
  );
  return kraa;
}

// ---------------------------------------------------------------------
// Fouiller
// ---------------------------------------------------------------------

async function loadTeam(db, gameId, teamId, { lock = false } = {}) {
  const team = await db.queryOne(
    `SELECT id, game_id, type, name, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [teamId, gameId],
  );
  if (!team) throw fail('TEAM_NOT_FOUND', 404);
  return team;
}

/**
 * Une fouille au point (x, y) normalisé. Résultat : `{ verdict, zoneKey?, question?, kraa, fouilles }`.
 * @throws 409 `FOUILLES_EPUISEES`
 */
async function fouillerTx(
  tx,
  { gameId, teamId, playerId = null, x, y, roundNumber, settings, actorType, actorId },
) {
  const point = normalizePoint(x, y);
  if (!point) throw fail('POINT_INVALIDE', 400);
  const game = await loadGameForChasse(tx, gameId);
  if (!game) throw fail('GAME_NOT_FOUND', 404);
  const resolved = resolveTenirSettings(settings, game);
  const team = await loadTeam(tx, gameId, teamId, { lock: true });
  const zones = await loadZonesForGame(tx, game, resolved);
  const pages = await loadPages(tx, gameId);
  const zone = findZoneAtPoint(zones, point);
  const page = zone ? pages.get(zone.id) || { etat: 'endormie' } : null;
  const events = [];

  // Zone déjà trouvée / tenue : rien, aucune fouille consommée.
  if (zone && ETATS_TROUVEES.has(page.etat)) {
    const kraa = await setKraaTx(tx, gameId, { ...point, etat: 'deja_trouvee' });
    return { verdict: 'deja_trouvee', zoneKey: zone.zoneKey, question: null, kraa, events };
  }
  // Zone pâlie : réservée aux Gnomes, c'est la réparation (aucune fouille consommée pour une
  // équipe licorne).
  if (zone && page.etat === 'palie' && resourceOfPeople(team.type) !== 'health') {
    const kraa = await setKraaTx(tx, gameId, { ...point, etat: 'zone' });
    return {
      verdict: 'palie',
      zoneKey: zone.zoneKey,
      reservee: 'gnome',
      message: MESSAGE_ZONE_PALIE,
      question: null,
      kraa,
      events,
    };
  }

  const sousVoile = await isSousVoile(tx, gameId, team);
  const fouilles = await fouillesRestantes(tx, {
    gameId,
    roundNumber,
    team,
    resolved,
    sousVoile,
    // M7 : le compte qui décide de la fouille lit le dernier état validé.
    lock: true,
  });
  if (fouilles.restantes <= 0) throw fail('FOUILLES_EPUISEES', 409, { fouilles, sousVoile });
  // Trace de diagnostic : une fouille gnome sur une zone pâlie (colonne `reparation`, 338).
  const reparation = !!zone && String(page.etat) === 'palie';

  let verdict;
  let question = null;
  let questionRow = null;
  let zoneKey = null;
  if (zone) {
    verdict = 'zone';
    zoneKey = zone.zoneKey;
    questionRow = await tirerQuestionDeZone(tx, {
      gameId,
      zone,
      chapterId: game.chapter_id,
    });
  } else {
    const near = nearestSleepingZone(zones, pages, point);
    verdict = near ? verdictForDistance(near.distance, resolved.fouille_seuils) : 'froid';
  }
  await insertEmpreinte(tx, {
    gameId,
    teamId,
    playerId,
    roundNumber: Number(roundNumber) || 0,
    point,
    verdict,
    reparation,
  });
  const kraa = await setKraaTx(tx, gameId, { ...point, etat: verdict });
  const evtFouille = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType,
    actorId,
    eventType: 'fouille',
    payload: {
      roundNumber: Number(roundNumber) || 0,
      x: point.x,
      y: point.y,
      verdict,
      ...(zoneKey ? { zoneKey } : {}),
      // DEC-128 : la question posée, pour la reprendre si la réponse de la fouille se perd
      // (`questionOuverte`). Un code, jamais la réponse (comme `pas_encore`).
      ...(questionRow ? { questionCode: String(questionRow.question_code) } : {}),
    },
  });
  events.push(evtFouille);
  if (questionRow) {
    question = presenterQuestionDeZone(questionRow, {
      gameId,
      teamId,
      zoneKey,
      jti: evtFouille?.id != null ? jtiDeLaFouille(evtFouille.id) : null,
    });
  }
  const apres = {
    ...fouilles,
    utilisees: fouilles.utilisees + 1,
    restantes: fouilles.restantes - 1,
  };
  return { verdict, zoneKey, question, kraa, fouilles: apres, reparation, events };
}

/**
 * Marque jouée une sonde de l'équipe pour le tour (`payload.jouee`). Garde atomique, comme
 * `consumeRelanceTx` : l'UPDATE lit la version courante, pas l'instantané de la transaction.
 * @returns {Promise<boolean>} faux si aucune sonde n'attendait
 */
async function prendreSondeTx(tx, { gameId, round, teamId }) {
  const res = await tx.execute(
    `UPDATE gl_game_tenir_effets
        SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.jouee', 1)
      WHERE game_id = ? AND round_number = ? AND kind = ? AND team_id = ?
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.jouee') IS NULL
      ORDER BY id ASC LIMIT 1`,
    [gameId, round, KIND_SONDE, teamId],
  );
  return Number(res?.affectedRows) > 0;
}

/**
 * Une sonde au point (x, y) normalisé : « chaud », « tiède » ou « froid », et rien d'autre.
 * Jamais de question, jamais de changement d'état d'une zone, jamais de révélation ; aucune
 * fouille consommée ni ajoutée. Même règle pour les deux peuples (une zone pâlie se sonde comme
 * une autre). L'empreinte est visible de toute la classe ; l'oiseau témoin vole vers le point.
 * Résultat : `{ sonde: true, verdict, zoneKey: null, question: null, kraa, sondesRestantes }`.
 * @throws 409 `PAS_DE_SONDE` (aucune sonde à jouer ce tour), 400 `POINT_INVALIDE`
 */
async function sonderTx(
  tx,
  { gameId, teamId, playerId = null, x, y, roundNumber, settings, actorType, actorId },
) {
  const point = normalizePoint(x, y);
  if (!point) throw fail('POINT_INVALIDE', 400);
  const game = await loadGameForChasse(tx, gameId);
  if (!game) throw fail('GAME_NOT_FOUND', 404);
  const resolved = resolveTenirSettings(settings, game);
  const team = await loadTeam(tx, gameId, teamId, { lock: true });
  const round = Number(roundNumber) || 0;
  const sondes = await sondesRestantes(tx, { gameId, roundNumber: round, teamId: team.id });
  // Le compte ci-dessus est un instantané ; la prise, elle, est atomique : un droit ne se joue
  // qu'une fois, même si deux gestes arrivent ensemble (deux appareils, le prof et l'équipe).
  if (sondes.restantes <= 0 || !(await prendreSondeTx(tx, { gameId, round, teamId: team.id }))) {
    throw fail('PAS_DE_SONDE', 409);
  }
  const zones = await loadZonesForGame(tx, game, resolved);
  const pages = await loadPages(tx, gameId);
  const verdict = verdictDeSonde(zones, pages, point, resolved.fouille_seuils);
  await insertEmpreinte(tx, {
    gameId,
    teamId,
    playerId,
    roundNumber: round,
    point,
    verdict,
    reparation: false,
    sonde: true,
  });
  const kraa = await setKraaTx(tx, gameId, { ...point, etat: verdict });
  const event = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType,
    actorId,
    eventType: 'chasse_sonde',
    payload: { roundNumber: round, teamId: Number(teamId), x: point.x, y: point.y, verdict },
  });
  return {
    sonde: true,
    verdict,
    zoneKey: null,
    question: null,
    kraa,
    sondesRestantes: sondes.restantes - 1,
    events: [event],
  };
}

/**
 * Empreinte d'une fouille ou d'une sonde (colonne `sonde`, migration 397). Colonnes `reparation`
 * et `sonde` tolérées absentes pour une fouille (base en retard) ; une sonde, elle, ne s'écrit
 * pas sans sa colonne : elle compterait comme une fouille.
 */
async function insertEmpreinte(
  tx,
  { gameId, teamId, playerId, roundNumber, point, verdict, reparation, sonde = false },
) {
  try {
    await tx.execute(
      `INSERT INTO gl_game_chasse_empreintes (game_id, team_id, player_id, round_number, x, y, verdict, reparation, sonde, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        gameId,
        teamId,
        playerId,
        roundNumber,
        point.x,
        point.y,
        verdict,
        reparation ? 1 : 0,
        sonde ? 1 : 0,
      ],
    );
  } catch (err) {
    if (sonde || (err?.errno !== 1054 && err?.code !== 'ER_BAD_FIELD_ERROR')) throw err;
    await tx.execute(
      `INSERT INTO gl_game_chasse_empreintes (game_id, team_id, player_id, round_number, x, y, verdict, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [gameId, teamId, playerId, roundNumber, point.x, point.y, verdict],
    );
  }
}

// ---------------------------------------------------------------------
// Répondre à la question de chasse
// ---------------------------------------------------------------------

async function loadZoneByKey(db, zoneKey) {
  const row = await db.queryOne(
    `SELECT id, zone_key, plateau, feuillet_code, indice, polygone_json, centre_x, centre_y,
            rang_case, question_code, theme_secours, especes_json, glossaire_json, ordre
       FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1`,
    [zoneKey],
  );
  return row ? formatZone(row) : null;
}

/**
 * Mots d'un texte pour la garde des pistes : minuscules, sans accents ni ponctuation, mots entiers
 * de quatre lettres ou plus (un mot plus court ne déclenche pas la garde).
 */
function motsDeReponse(texte) {
  return String(texte || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 4);
}

/** Texte de la bonne réponse d'une question : `reponse_texte` et le choix de la bonne lettre. */
function texteDeBonneReponse(q) {
  if (!q) return '';
  const lettre = String(q.reponse_correcte || '')
    .trim()
    .toLowerCase();
  const choix = /^[a-e]$/.test(lettre) ? q[`choix_${lettre}`] : null;
  return [q.reponse_texte, choix]
    .filter((t) => t != null && String(t).trim())
    .map(String)
    .join(' ');
}

/**
 * Ensemble unifié (M22) : chaque question de zone trouve sa réponse sur le site. Après un « pas
 * encore », l'écran dit **où** la lire — un lien, jamais la réponse : le terme de glossaire relié
 * à la zone quand il y en a un (`glossaire`), sinon la première fiche d'espèce (`especes`).
 * Une ressource absente ou inactive est sautée ; `null` si la zone n'en porte aucune.
 *
 * Décision 3 (chantier G&L « décisions », 19/11/2026) : la piste ne nomme jamais un mot de la
 * bonne réponse. Une ressource dont le nom (`terme`, `nom_commun`) partage un mot de quatre lettres
 * ou plus avec la bonne réponse de la question fixe de la zone (`zone.questionCode`, lue en une
 * requête) est sautée ; si toutes le sont, la piste vaut `null`.
 * @returns {Promise<{ type: 'glossaire'|'fiche', code: string, nom: string, texte: string }|null>}
 */
async function pisteDeReponse(db, zone) {
  const codes = (liste) =>
    (Array.isArray(liste) ? liste : [])
      .map((c) =>
        String(c || '')
          .trim()
          .toUpperCase(),
      )
      .filter(Boolean);
  try {
    let motsReponse = new Set();
    if (zone?.questionCode) {
      const q = await db.queryOne(
        `SELECT reponse_texte, reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
           FROM gl_qcm_questions WHERE question_code = ? LIMIT 1`,
        [String(zone.questionCode)],
      );
      motsReponse = new Set(motsDeReponse(texteDeBonneReponse(q)));
    }
    const nommeLaReponse = (nom) => motsDeReponse(nom).some((m) => motsReponse.has(m));
    for (const code of codes(zone?.glossaire)) {
      const terme = await db.queryOne(
        "SELECT glossary_code, terme FROM gl_glossary_terms WHERE glossary_code = ? AND statut = 'actif' LIMIT 1",
        [code],
      );
      if (terme?.terme && !nommeLaReponse(terme.terme)) {
        return {
          type: 'glossaire',
          code: String(terme.glossary_code),
          nom: String(terme.terme),
          texte: `La réponse se trouve au mot « ${terme.terme} » du glossaire.`,
        };
      }
    }
    for (const code of codes(zone?.especes)) {
      const fiche = await db.queryOne(
        "SELECT species_code, nom_commun FROM gl_species WHERE species_code = ? AND statut = 'actif' LIMIT 1",
        [code],
      );
      if (fiche?.nom_commun && !nommeLaReponse(fiche.nom_commun)) {
        return {
          type: 'fiche',
          code: String(fiche.species_code),
          nom: String(fiche.nom_commun),
          texte: `La réponse se trouve dans la fiche « ${fiche.nom_commun} ».`,
        };
      }
    }
  } catch (err) {
    if (err?.errno !== 1146 && err?.errno !== 1054) throw err;
  }
  return null;
}

async function lockPage(tx, gameId, zoneId) {
  const row = await tx.queryOne(
    'SELECT * FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ? LIMIT 1 FOR UPDATE',
    [gameId, zoneId],
  );
  if (row) return row;
  await tx.execute(
    `INSERT IGNORE INTO gl_game_chasse_pages (game_id, zone_id, etat, updated_at) VALUES (?, ?, 'endormie', NOW())`,
    [gameId, zoneId],
  );
  return tx.queryOne(
    'SELECT * FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ? LIMIT 1 FOR UPDATE',
    [gameId, zoneId],
  );
}

async function loadFeuilletMeta(db, feuilletCode) {
  return db.queryOne(
    'SELECT feuillet_code, titre, incipit, biome_slug, lien_canal, lien_ref FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
    [feuilletCode],
  );
}

/** Carnet d'équipe + carnet personnel des membres présents (découverte). */
async function inscrireDecouverteTx(tx, { gameId, team, feuilletCode, roundNumber, status, via }) {
  const present = await listPresentMembers(tx, gameId, team.id, roundNumber);
  await upsertFeuilletState(tx, {
    gameId,
    teamId: team.id,
    feuilletCode,
    status,
    effacementPct: 0,
    unlockedVia: 'zone',
    discoveredSource: via,
    membres: present,
  });
  return present;
}

/**
 * Qui lit la page : l'élève, sur son compte ; les membres présents, sur la tablette de l'équipe ou
 * par le prof (ils lisent ensemble, aucun compte ne le dit).
 */
async function lecteursDeLaPageTx(tx, { gameId, teamId, playerId, roundNumber }) {
  return playerId != null
    ? [Number(playerId)]
    : listPresentMembers(tx, gameId, teamId, roundNumber);
}

async function repondreChasseTx(
  tx,
  {
    gameId,
    teamId,
    roundNumber,
    presentationToken,
    questionCode,
    choiceId,
    settings,
    actorType,
    actorId,
  },
) {
  const verification = verifyPresentationAnswer(presentationToken, questionCode, choiceId);
  const claim = verification.game;
  if (!claim || !claim.zoneKey || claim.lecture) throw fail('JETON_HORS_CHASSE', 400);
  if (Number(claim.gameId) !== Number(gameId) || Number(claim.teamId) !== Number(teamId)) {
    throw fail('JETON_AUTRE_EQUIPE', 403);
  }
  await consumeOnce(tx, {
    jti: verification.jti,
    gameId,
    teamId,
    questionCode,
  });
  const team = await loadTeam(tx, gameId, teamId, { lock: true });
  const zone = await loadZoneByKey(tx, claim.zoneKey);
  if (!zone) throw fail('ZONE_INTROUVABLE', 404);
  const page = await lockPage(tx, gameId, zone.id);
  const questionRow = await loadQuestionRow(tx, questionCode);
  const events = [];
  const kraaPoint = zone.centre || { x: 0.5, y: 0.5 };

  if (ETATS_TROUVEES.has(String(page.etat))) {
    return { correct: null, etat: page.etat, feedback: 'Cette page est déjà trouvée.', events };
  }
  if (!verification.correct) {
    // M2 : seule une fouille LICORNE « pas encore » révèle la zone à toute la classe (c'est le
    // geste des Licornes) ; une fouille gnome « pas encore » ne révèle rien.
    const revele = String(page.etat) === 'endormie' && resourceOfPeople(team.type) === 'power';
    if (revele) {
      await tx.execute(
        `UPDATE gl_game_chasse_pages SET etat = 'revelee', revelee_par_team_id = ?, revelee_round = ?,
                updated_at = NOW()
          WHERE game_id = ? AND zone_id = ?`,
        [teamId, Number(roundNumber) || null, gameId, zone.id],
      );
    }
    // « Pas encore » : rien n'est retiré ; l'évènement nourrit le badge de persévérance
    // (réussite ultérieure sur la même zone, `lib/glRewardsMetrics.js`).
    events.push(
      await insertGameEvent(tx, {
        gameId,
        teamId,
        actorType,
        actorId,
        eventType: 'pas_encore',
        payload: {
          kind: 'chasse',
          zoneKey: zone.zoneKey,
          questionCode,
          roundNumber: Number(roundNumber) || 0,
        },
      }),
    );
    // La révélation s'écrit APRÈS le « pas encore » : Olu commente le dernier évènement du lot
    // (`useGlTenirOlu`), et c'est elle qu'il doit annoncer (`olu-25`).
    if (revele) {
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType,
          actorId,
          eventType: 'page_revelee',
          payload: { zoneKey: zone.zoneKey, via: 'fouille', roundNumber: Number(roundNumber) || 0 },
        }),
      );
    }
    return {
      correct: false,
      etat: revele ? 'revelee' : String(page.etat),
      feedback: resoudreRetour(questionRow, verification, { tenir: true, contexte: 'chasse' }),
      // M22 : où lire la réponse (fiche ou mot du glossaire) — un lien, pas la réponse. La
      // fiche et le mot reliés à la zone répondent à SA question : après une question de secours
      // (la question de la zone a déjà été posée dans la partie), il n'y a pas de piste à donner.
      piste:
        zone.questionCode && String(questionCode) === String(zone.questionCode)
          ? await pisteDeReponse(tx, zone)
          : null,
      events,
    };
  }

  const reparation = String(page.etat) === 'palie';
  const nextEtat = reparation ? 'reparee' : 'trouvee';
  await tx.execute(
    `UPDATE gl_game_chasse_pages SET etat = ?, trouvee_par_team_id = ?, trouvee_at = NOW(),
            reparee_at = ${reparation ? 'NOW()' : 'reparee_at'}, palissement_json = NULL, updated_at = NOW()
      WHERE game_id = ? AND zone_id = ?`,
    [nextEtat, teamId, gameId, zone.id],
  );
  const present = await inscrireDecouverteTx(tx, {
    gameId,
    team,
    feuilletCode: zone.feuilletCode,
    roundNumber,
    status: 'discovered',
    via: 'chasse',
  });
  // Ensemble unifié (M1) : une seule monnaie. La réparation ne donne plus rien (l'ancien
  // + 1 cœur aux Gnomes a disparu avec les cœurs) : les gemmes viennent des pages tenues, de la
  // case Trame, du carnet complet et du Marché — la page réparée attend son lecteur.
  // Lot 2 : la page est réparée — un « Nommer » en file qui la visait n'a plus d'objet ; sa
  // ligne se retire seule et le sort est rendu à son équipe.
  if (reparation) {
    events.push(
      ...(await require('./glSpellCast').retirerSortsSansObjetTx(tx, {
        gameId,
        zoneKey: zone.zoneKey,
      })),
    );
  }
  const feuillet = await loadFeuilletMeta(tx, zone.feuilletCode);
  // Le rang de la page (1 = la première trouvée de la partie) : l'écran en tire la note du motif
  // sans attendre la relecture du carnet, qui arrive à part.
  const rang = reparation
    ? null
    : Number(
        (
          await tx.queryOne(
            `SELECT COUNT(*) AS n FROM gl_game_chasse_pages
              WHERE game_id = ? AND etat IN ('trouvee', 'tenue', 'reparee')`,
            [gameId],
          )
        )?.n,
      ) || 1;
  events.push(
    await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType,
      actorId,
      eventType: reparation ? 'page_reparee' : 'page_trouvee',
      payload: {
        zoneKey: zone.zoneKey,
        feuilletCode: zone.feuilletCode,
        titre: feuillet?.titre || null,
        roundNumber: Number(roundNumber) || 0,
        membres: present.length,
        ...(rang ? { rang } : {}),
      },
    }),
  );
  // Nid du chapardeur : rendu au membre le moins riche de l'équipe découvreuse.
  try {
    const { rendreNidTx } = require('./glChapardeur');
    const nid = await rendreNidTx(tx, { gameId, teamId, settings, roundNumber });
    if (nid?.event) events.push(nid.event);
  } catch (err) {
    if (err?.code !== 'MODULE_NOT_FOUND') throw err;
  }
  const kraa = await setKraaTx(tx, gameId, { ...kraaPoint, etat: 'page_trouvee' });
  return {
    correct: true,
    etat: nextEtat,
    zoneKey: zone.zoneKey,
    feuilletCode: zone.feuilletCode,
    titre: feuillet?.titre || null,
    feedback: resoudreRetour(questionRow, verification, { tenir: true, contexte: 'chasse' }),
    kraa,
    events,
  };
}

// ---------------------------------------------------------------------
// Ouvrir / tenir une page (lecture)
// ---------------------------------------------------------------------

function lectureQuestionRow(zoneKey, q) {
  const choix = parseJsonColumn(q.choix_json, {}) || {};
  return {
    question_code: `${LECTURE_PREFIX}${zoneKey}`,
    question: String(q.question),
    choix_a: String(choix.A || ''),
    choix_b: String(choix.B || ''),
    choix_c: String(choix.C || ''),
    choix_d: String(choix.D || ''),
    choix_e: '',
    reponse_correcte: String(q.reponse || 'A').toUpperCase(),
    feedback_correct: q.feedback_correct || null,
    feedback_incorrect: q.feedback_incorrect || null,
    // Retour propre à un mauvais choix (facultatif, `retours_json`) : lu par `resoudreRetour`
    // avant le retour commun.
    ...retoursParLettre(q.retours_json),
  };
}

/** `retours_json` (`{ "A": "…", "C": "…" }`) → `{ feedback_a, feedback_c }` ; vide à défaut. */
function retoursParLettre(raw) {
  const retours = parseJsonColumn(raw, null);
  if (!retours || typeof retours !== 'object' || Array.isArray(retours)) return {};
  const out = {};
  for (const lettre of ['A', 'B', 'C', 'D']) {
    const texte = String(retours[lettre] || '').trim();
    if (texte) out[`feedback_${lettre.toLowerCase()}`] = texte;
  }
  return out;
}

async function loadLectureQuestion(db, zoneKey) {
  const q = await db.queryOne(
    'SELECT * FROM gl_tenir_questions_lecture WHERE zone_key = ? AND actif = 1 LIMIT 1',
    [zoneKey],
  );
  return q ? lectureQuestionRow(zoneKey, q) : null;
}

/**
 * Pages gagnées par un élève dans la semaine ISO, **toutes sources** (ensemble unifié, M8 : une
 * seule limite de veillée) : pages tenues en veillée, pages de veillée reçues d'un défi de la
 * Trame, et pages données par une fiche d'espèce que l'élève a étudiée (chantier « pages »,
 * DEC-175). Une page reçue (Passeur, prologue, page tenue par la caravane, offre) ne compte pas.
 * Une base sans la table des défis (migration en retard) ne compte que les premières.
 * `lock` : lectures verrouillantes, pour le contrôle qui précède le gain d'une page tenue (même
 * motif que M7, audit du 30 novembre 2026 : sans elles, deux pages tenues par le même élève se
 * comptaient chacune sur l'instantané d'avant l'autre et passaient la limite).
 */
async function countPagesSemaine(db, playerId, semaine, { lock = false } = {}) {
  const verrou = lock ? ' FOR UPDATE' : '';
  const tenues = await db.queryOne(
    `SELECT COUNT(*) AS c FROM gl_game_chasse_ouvertures WHERE player_id = ? AND semaine_iso = ? AND via = 'veillee' AND gain = 1${verrou}`,
    [playerId, semaine],
  );
  let defis = null;
  try {
    defis = await db.queryOne(
      `SELECT COUNT(*) AS c FROM gl_trame_reussites
        WHERE player_id = ? AND semaine_iso = ? AND page_feuillet_code IS NOT NULL${verrou}`,
      [playerId, semaine],
    );
  } catch (err) {
    if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
  }
  // Pas de lecture verrouillante ici : elle prendrait les lignes des autres équipes. La fiche,
  // elle, verrouille l'élève avant de compter (`revealFeuilletForSpeciesStudy`).
  const bornes = bornesSemaineIso(semaine);
  const fiches = bornes
    ? await db.queryOne(
        `SELECT COUNT(*) AS c
           FROM gl_team_members tm
           INNER JOIN gl_game_feuillet_states s
                   ON s.game_id = tm.game_id
                  AND s.discovered_by_player_id = ?
                  AND s.discovered_source = 'espece'
          WHERE tm.player_id = ?
            AND COALESCE(s.discovered_at, s.effaced_at) >= ?
            AND COALESCE(s.discovered_at, s.effaced_at) < ?`,
        [String(playerId), playerId, bornes.debut, bornes.fin],
      )
    : null;
  return (Number(tenues?.c) || 0) + (Number(defis?.c) || 0) + (Number(fiches?.c) || 0);
}

/**
 * Où en est un élève de sa semaine : `{ utilisees, plafond, restantes }` — ce que l'écran dit
 * (« encore N pages cette semaine »).
 */
async function pagesDeLaSemaine(db, { playerId, resolved, semaine = isoWeekOf(glClock.now()) }) {
  const plafond = resolvePagesParSemaine(resolved);
  const utilisees = await countPagesSemaine(db, playerId, semaine);
  return { utilisees, plafond, restantes: Math.max(0, plafond - utilisees) };
}

/**
 * Ouvre une page trouvée : lecture pour tous ; pour une équipe de l'autre peuple que la
 * découvreuse, la question de lecture est jointe (tant que la page n'est pas tenue).
 * @throws 409 `PAGE_PAS_TROUVEE`, 409 `VEILLEE_LIMITE`
 */
async function ouvrirPageTx(
  tx,
  {
    gameId,
    teamId,
    playerId = null,
    zoneKey,
    via = 'tour',
    roundNumber,
    settings,
    actorType,
    actorId,
  },
) {
  const game = await loadGameForChasse(tx, gameId);
  const resolved = resolveTenirSettings(settings, game);
  const team = await loadTeam(tx, gameId, teamId);
  const zone = await loadZoneByKey(tx, zoneKey);
  if (!zone) throw fail('ZONE_INTROUVABLE', 404);
  const page = await lockPage(tx, gameId, zone.id);
  if (!ETATS_TROUVEES.has(String(page.etat))) throw fail('PAGE_PAS_TROUVEE', 409);
  const decouvreuse = await loadTeam(tx, gameId, page.trouvee_par_team_id);
  const autrePeuple = resourceOfPeople(decouvreuse.type) !== resourceOfPeople(team.type);
  // Escalier du chapitre 1 (M8) : tant que « tenir » n'est pas ouvert (séance 1), la page se
  // lit, sans sa question — elle attendra son lecteur à la séance suivante.
  const peutTenir = autrePeuple && String(page.etat) !== 'tenue' && moduleOuvert(resolved, 'tenir');
  const semaine = isoWeekOf(glClock.now());
  if (peutTenir && via === 'veillee' && playerId != null) {
    const limite = resolvePagesParSemaine(resolved);
    if ((await countPagesSemaine(tx, playerId, semaine)) >= limite) {
      throw fail('VEILLEE_LIMITE', 409, { limite, semaine });
    }
  }
  // Lecture : état `read` pour l'équipe (sans gain), carnet personnel de qui lit, et de lui seul.
  const isDecouvreuse = Number(decouvreuse.id) === Number(team.id);
  await upsertFeuilletState(tx, {
    gameId,
    teamId: team.id,
    feuilletCode: zone.feuilletCode,
    status: 'read',
    unlockedVia: 'zone',
    discoveredSource: isDecouvreuse ? 'chasse' : 'lecture',
    // Trouvée sans lui par son équipe, la page qu'un élève lit est reçue, pas trouvée (DEC-178).
    acquiredVia: isDecouvreuse ? 'caravane' : 'decouverte',
    membres: await lecteursDeLaPageTx(tx, { gameId, teamId: team.id, playerId, roundNumber }),
  });
  await tx.execute(
    `INSERT INTO gl_game_chasse_ouvertures (game_id, zone_id, team_id, player_id, via, question_code, reussie, gain, semaine_iso, created_at)
     VALUES (?, ?, ?, ?, ?, NULL, NULL, 0, ?, NOW())`,
    [gameId, zone.id, team.id, playerId, via === 'veillee' ? 'veillee' : 'tour', semaine],
  );
  const palissement = parseJsonColumn(page.palissement_json, {}) || {};
  const palissementPct = Number(palissement[String(team.id)]) || 0;
  const feuillet = await tx.queryOne(
    `SELECT feuillet_code, titre, incipit, texte, texte_accessible, signature, biome_slug,
            image_url
       FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1`,
    [zone.feuilletCode],
  );
  const event = await insertGameEvent(tx, {
    gameId,
    teamId: team.id,
    actorType,
    actorId,
    eventType: 'page_lue',
    payload: {
      zoneKey: zone.zoneKey,
      feuilletCode: zone.feuilletCode,
      titre: feuillet?.titre || null,
      via,
      roundNumber: Number(roundNumber) || 0,
    },
  });
  let question = null;
  if (peutTenir) {
    const row = await loadLectureQuestion(tx, zone.zoneKey);
    if (row) {
      question = presentQuestion(row, [], {
        game: { gameId, teamId: team.id, zoneKey: zone.zoneKey, lecture: true },
      });
    }
  }
  return {
    zoneKey: zone.zoneKey,
    etat: String(page.etat),
    feuillet: feuillet
      ? {
          feuilletCode: feuillet.feuillet_code,
          titre: feuillet.titre,
          incipit: feuillet.incipit,
          texte: feuillet.texte,
          texteAccessible: feuillet.texte_accessible,
          signature: feuillet.signature,
          biomeSlug: feuillet.biome_slug,
          imageUrl: feuillet.image_url,
        }
      : null,
    palissementPct,
    peutTenir,
    question,
    events: [event],
  };
}

async function teamMembers(db, gameId, teamId) {
  const rows = await db.queryAll(
    'SELECT player_id FROM gl_team_members WHERE game_id = ? AND team_id = ?',
    [gameId, teamId],
  );
  return rows.map((r) => Number(r.player_id));
}

/**
 * Carnet complet : toutes les pages actives `tenue` → +1 gemme à tout le groupe (ensemble unifié,
 * M19 : la gemme est la monnaie des gains), voile −3.
 */
async function verifierCarnetCompletTx(
  tx,
  { gameId, game, resolved, settings, actorType, actorId },
) {
  const state = await tx.queryOne(
    'SELECT carnet_complet_at FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1 FOR UPDATE',
    [gameId],
  );
  if (!state || state.carnet_complet_at) return [];
  const zones = await loadZonesForGame(tx, game, resolved);
  if (!zones.length) return [];
  // M7 (audit du 30 novembre 2026) : lecture verrouillante. Deux équipes qui tiennent les deux
  // dernières pages en même temps se suivent sur le verrou de l'état ci-dessus ; la seconde doit
  // voir la page que la première vient de valider, pas l'instantané de sa première lecture. Un
  // interblocage entre les deux (chacune tient sa page) est rejoué par `withTransaction`.
  const pages = await loadPages(tx, gameId, { lock: true });
  const toutesTenues = zones.every((z) => pages.get(z.id)?.etat === 'tenue');
  if (!toutesTenues) return [];
  await tx.execute(
    'UPDATE gl_game_tenir_state SET carnet_complet_at = NOW(), updated_at = NOW() WHERE game_id = ?',
    [gameId],
  );
  const teams = await tx.queryAll('SELECT id, type FROM gl_teams WHERE game_id = ?', [gameId]);
  const caps = resolveVitalityCaps(settings);
  for (const t of teams) {
    for (const playerId of await teamMembers(tx, gameId, t.id)) {
      await applyPlayerVitalityDelta(tx, {
        playerId,
        healthDelta: 0,
        powerDelta: 1,
        caps,
        cause: 'carnet_complet',
        gameId,
        reserveTeamId: surplusReserveActif(resolved) ? Number(t.id) : null,
      });
    }
  }
  const events = [];
  events.push(
    await insertGameEvent(tx, {
      gameId,
      actorType,
      actorId,
      eventType: 'carnet_complet',
      payload: { pages: zones.length, recul: Number(resolved.recul_carnet_complet) || 0 },
    }),
  );
  try {
    const { retreatVoileTx } = require('./glVoile');
    events.push(
      ...(await retreatVoileTx(tx, {
        gameId,
        cases: Number(resolved.recul_carnet_complet) || 0,
        reason: 'carnet_complet',
      })),
    );
  } catch (err) {
    if (err?.code !== 'MODULE_NOT_FOUND') throw err;
  }
  return events;
}

/**
 * Tenir une page : réponse juste à la question de lecture par une équipe de l'autre peuple.
 * +1 ressource du peuple à chaque membre des deux équipes ; `page_tenue` ; carnet complet.
 */
/**
 * Membres qui reçoivent le gain d'une page tenue (M19) : les membres de l'équipe du lecteur,
 * moins les absents du tour (au tour) ; tous ses membres en veillée.
 */
async function lecteursDuGainTx(tx, { gameId, teamId, roundNumber, veillee }) {
  const membres = await teamMembers(tx, gameId, teamId);
  const round = Number(roundNumber) || 0;
  if (veillee || !round) return membres;
  let absents = [];
  try {
    absents = await tx.queryAll(
      'SELECT player_id FROM gl_game_round_absences WHERE game_id = ? AND round_number = ?',
      [gameId, round],
    );
  } catch (err) {
    if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
  }
  const exclus = new Set(absents.map((a) => Number(a.player_id)));
  return membres.filter((id) => !exclus.has(Number(id)));
}

async function tenirPageTx(
  tx,
  {
    gameId,
    teamId,
    playerId = null,
    roundNumber,
    presentationToken,
    questionCode,
    choiceId,
    via = 'tour',
    settings,
    actorType,
    actorId,
    expectedZoneKey = null,
  },
) {
  const verification = verifyPresentationAnswer(presentationToken, questionCode, choiceId);
  const claim = verification.game;
  if (!claim || !claim.zoneKey || !claim.lecture) throw fail('JETON_HORS_LECTURE', 400);
  if (Number(claim.gameId) !== Number(gameId) || Number(claim.teamId) !== Number(teamId)) {
    throw fail('JETON_AUTRE_EQUIPE', 403);
  }
  // Vérifié AVANT toute écriture : un jeton d'une autre page ne doit rien tenir ni créditer.
  if (expectedZoneKey && String(claim.zoneKey) !== String(expectedZoneKey)) {
    throw fail('JETON_AUTRE_PAGE', 400);
  }
  const game = await loadGameForChasse(tx, gameId);
  const resolved = resolveTenirSettings(settings, game);
  // Escalier du chapitre 1 (M8) : « tenir » s'ouvre à la séance 2, pour le prof comme pour
  // l'équipe. Refusé avant toute écriture : le jeton reste jouable.
  if (!moduleOuvert(resolved, 'tenir')) throw fail('ESCALIER_FERME', 409, { module: 'tenir' });
  await consumeOnce(tx, { jti: verification.jti, gameId, teamId, questionCode });
  const team = await loadTeam(tx, gameId, teamId, { lock: true });
  const zone = await loadZoneByKey(tx, claim.zoneKey);
  if (!zone) throw fail('ZONE_INTROUVABLE', 404);
  const page = await lockPage(tx, gameId, zone.id);
  if (!ETATS_TROUVEES.has(String(page.etat))) throw fail('PAGE_PAS_TROUVEE', 409);
  if (String(page.etat) === 'tenue') {
    return { correct: null, etat: 'tenue', feedback: 'Cette page est déjà tenue.', events: [] };
  }
  const decouvreuse = await loadTeam(tx, gameId, page.trouvee_par_team_id);
  if (resourceOfPeople(decouvreuse.type) === resourceOfPeople(team.type)) {
    throw fail('MEME_PEUPLE', 409);
  }
  const lectureRow = await loadLectureQuestion(tx, zone.zoneKey);
  const semaine = isoWeekOf(glClock.now());
  if (!verification.correct) {
    await tx.execute(
      `INSERT INTO gl_game_chasse_ouvertures (game_id, zone_id, team_id, player_id, via, question_code, reussie, gain, semaine_iso, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, NOW())`,
      [
        gameId,
        zone.id,
        team.id,
        playerId,
        via === 'veillee' ? 'veillee' : 'tour',
        questionCode,
        semaine,
      ],
    );
    // La question se repose jusqu'à réussite : nouvelle présentation jointe.
    const question = lectureRow
      ? presentQuestion(lectureRow, [], {
          game: { gameId, teamId: team.id, zoneKey: zone.zoneKey, lecture: true },
        })
      : null;
    // « Pas encore » : rien n'est retiré ; évènement du badge de persévérance.
    const pasEncoreEvent = await insertGameEvent(tx, {
      gameId,
      teamId: team.id,
      actorType,
      actorId,
      eventType: 'pas_encore',
      payload: {
        kind: 'lecture',
        zoneKey: zone.zoneKey,
        questionCode,
        via,
        roundNumber: Number(roundNumber) || 0,
      },
    });
    return {
      correct: false,
      etat: String(page.etat),
      feedback: resoudreRetour(lectureRow, verification, { tenir: true, contexte: 'lecture' }),
      question,
      events: [pasEncoreEvent],
    };
  }
  if (via === 'veillee' && playerId != null) {
    const limite = resolvePagesParSemaine(resolved);
    if ((await countPagesSemaine(tx, playerId, semaine, { lock: true })) >= limite) {
      throw fail('VEILLEE_LIMITE', 409, { limite, semaine });
    }
  }
  await tx.execute(
    `UPDATE gl_game_chasse_pages SET etat = 'tenue', tenue_par_team_id = ?, tenue_at = NOW(), updated_at = NOW()
      WHERE game_id = ? AND zone_id = ?`,
    [team.id, gameId, zone.id],
  );
  await tx.execute(
    `INSERT INTO gl_game_chasse_ouvertures (game_id, zone_id, team_id, player_id, via, question_code, reussie, gain, semaine_iso, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, NOW())`,
    [
      gameId,
      zone.id,
      team.id,
      playerId,
      via === 'veillee' ? 'veillee' : 'tour',
      questionCode,
      semaine,
    ],
  );
  await upsertFeuilletState(tx, {
    gameId,
    teamId: team.id,
    feuilletCode: zone.feuilletCode,
    status: 'held',
    unlockedVia: 'zone',
    discoveredSource: 'lecture',
    membres: await lecteursDeLaPageTx(tx, { gameId, teamId: team.id, playerId, roundNumber }),
  });
  // Ensemble unifié (M19) : une page tenue rapporte +1 gemme à chaque membre présent de l'équipe
  // qui la fait tenir (les lecteurs) ; rien à l'équipe qui l'a trouvée. En veillée, le gain va
  // aux membres de l'équipe du lecteur.
  const caps = resolveVitalityCaps(settings);
  const vitality = [];
  const lecteurs = await lecteursDuGainTx(tx, {
    gameId,
    teamId: team.id,
    roundNumber,
    veillee: via === 'veillee',
  });
  // Ses camarades l'ont fait tenir avec lui : la page est à eux, mais pas « lue » pour autant.
  await snapshotTeamFeuilletPossession(tx, {
    gameId,
    teamId: team.id,
    feuilletCode: zone.feuilletCode,
    status: 'discovered',
    membres: lecteurs,
    discoveredSource: 'lecture',
    resteRecue: true,
  });
  // `DEC-177` : une page tenue entre dans tous les carnets. Qui ne l'a pas la reçoit, sans rien
  // gagner : les autres équipes, et les absents, même ceux de l'équipe qui l'a trouvée.
  await recevoirPage(tx, { gameId, feuilletCode: zone.feuilletCode, source: 'caravane' });
  for (const memberId of lecteurs) {
    vitality.push(
      await applyPlayerVitalityDelta(tx, {
        playerId: memberId,
        healthDelta: 0,
        powerDelta: 1,
        caps,
        cause: 'page_tenue',
        gameId,
        reserveTeamId: surplusReserveActif(resolved) ? Number(team.id) : null,
      }),
    );
  }
  const feuillet = await loadFeuilletMeta(tx, zone.feuilletCode);
  const events = [];
  events.push(
    await insertGameEvent(tx, {
      gameId,
      teamId: team.id,
      actorType,
      actorId,
      eventType: 'page_tenue',
      payload: {
        zoneKey: zone.zoneKey,
        feuilletCode: zone.feuilletCode,
        titre: feuillet?.titre || null,
        decouvreuseTeamId: Number(decouvreuse.id),
        tenanteTeamId: Number(team.id),
        via,
        roundNumber: Number(roundNumber) || 0,
        vitality,
        private: true,
        publicKeys: [
          'zoneKey',
          'feuilletCode',
          'titre',
          'decouvreuseTeamId',
          'tenanteTeamId',
          'via',
          'roundNumber',
        ],
      },
    }),
  );
  events.push(
    ...(await verifierCarnetCompletTx(tx, {
      gameId,
      game,
      resolved,
      settings,
      actorType,
      actorId,
    })),
  );
  const kraa = await setKraaTx(tx, gameId, {
    ...(zone.centre || { x: 0.5, y: 0.5 }),
    etat: 'page_tenue',
  });
  return {
    correct: true,
    etat: 'tenue',
    zoneKey: zone.zoneKey,
    feuilletCode: zone.feuilletCode,
    titre: feuillet?.titre || null,
    feedback: resoudreRetour(lectureRow, verification, {
      tenir: true,
      contexte: 'lecture',
      defautCorrect: 'Page tenue.',
    }),
    kraa,
    events,
  };
}

// ---------------------------------------------------------------------
// Pistes de veillée (étude d'une espèce liée à une page endormie)
// ---------------------------------------------------------------------

/**
 * Révèle la zone endormie dont le feuillet est lié à l'espèce étudiée ; limite
 * `pistes_par_semaine` par élève. Renvoie `null` si rien à révéler.
 */
async function pisteTx(tx, { gameId, playerId, speciesCode, settings, actorType, actorId }) {
  const game = await loadGameForChasse(tx, gameId);
  if (!game) return null;
  const resolved = resolveTenirSettings(settings, game);
  const zones = await loadZonesForGame(tx, game, resolved);
  if (!zones.length) return null;
  const pages = await loadPages(tx, gameId);
  const candidates = zones.filter((z) => (pages.get(z.id)?.etat || 'endormie') === 'endormie');
  if (!candidates.length) return null;
  // D'abord les espèces de la zone (`especes_json`, catalogue `chasse-zones.json`), puis le
  // lien du feuillet (`lien_canal = 'espece'`) : aucune page de chasse réelle ne porte ce lien.
  const code = String(speciesCode || '')
    .trim()
    .toUpperCase();
  let zone =
    candidates.find((z) =>
      (Array.isArray(z.especes) ? z.especes : []).some((c) => String(c).toUpperCase() === code),
    ) || null;
  if (!zone) {
    const feuillets = await tx.queryAll(
      `SELECT feuillet_code FROM gl_lore_feuillets WHERE lien_canal = 'espece' AND lien_ref = ?
          AND feuillet_code IN (${candidates.map(() => '?').join(', ')})`,
      [speciesCode, ...candidates.map((z) => z.feuilletCode)],
    );
    if (!feuillets.length) return null;
    zone = candidates.find((z) => z.feuilletCode === String(feuillets[0].feuillet_code)) || null;
  }
  if (!zone) return null;
  const semaine = isoWeekOf(glClock.now());
  const limite = Number(resolved.pistes_par_semaine);
  const deja = await tx.queryOne(
    'SELECT COUNT(*) AS c FROM gl_game_chasse_pistes WHERE player_id = ? AND semaine_iso = ?',
    [playerId, semaine],
  );
  if (Number.isInteger(limite) && limite >= 0 && (Number(deja?.c) || 0) >= limite) {
    return { zoneKey: zone.zoneKey, limite: true };
  }
  const inserted = await tx.execute(
    'INSERT IGNORE INTO gl_game_chasse_pistes (game_id, zone_id, player_id, semaine_iso, created_at) VALUES (?, ?, ?, ?, NOW())',
    [gameId, zone.id, playerId, semaine],
  );
  if (!inserted?.affectedRows) return { zoneKey: zone.zoneKey, limite: false, deja: true };
  await lockPage(tx, gameId, zone.id);
  await tx.execute(
    "UPDATE gl_game_chasse_pages SET etat = 'revelee', updated_at = NOW() WHERE game_id = ? AND zone_id = ? AND etat = 'endormie'",
    [gameId, zone.id],
  );
  const feuillet = await loadFeuilletMeta(tx, zone.feuilletCode);
  const event = await insertGameEvent(tx, {
    gameId,
    actorType,
    actorId,
    eventType: 'piste',
    payload: {
      zoneKey: zone.zoneKey,
      feuilletCode: zone.feuilletCode,
      titre: feuillet?.titre || null,
      speciesCode,
    },
  });
  return { zoneKey: zone.zoneKey, limite: false, event };
}

/**
 * Ensemble unifié (M20) : une réussite à un défi de la Trame ouvre aussi une piste — une page
 * endormie du chapitre (la première dans l'ordre des zones) se révèle à la classe — dans la même
 * limite `pistes_par_semaine` que l'étude d'une fiche : la piste est comptée au premier
 * bénéficiaire qui en a encore une cette semaine. Jamais de ressource.
 * @returns {Promise<null|{ zoneKey: string, limite: boolean, playerId?: number, event?: object }>}
 */
async function pisteDefiTx(tx, { gameId, playerIds = [], resolved, actorType, actorId }) {
  const game = await loadGameForChasse(tx, gameId);
  if (!game) return null;
  const zones = await loadZonesForGame(tx, game, resolved);
  if (!zones.length) return null;
  const pages = await loadPages(tx, gameId);
  const zone =
    zones
      .filter((z) => (pages.get(z.id)?.etat || 'endormie') === 'endormie')
      .sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0))[0] || null;
  if (!zone) return null;
  const semaine = isoWeekOf(glClock.now());
  const limite = Number(resolved?.pistes_par_semaine);
  let beneficiaire = null;
  for (const playerId of playerIds) {
    const deja = await tx.queryOne(
      'SELECT COUNT(*) AS c FROM gl_game_chasse_pistes WHERE player_id = ? AND semaine_iso = ?',
      [playerId, semaine],
    );
    if (!(Number.isInteger(limite) && limite >= 0 && (Number(deja?.c) || 0) >= limite)) {
      beneficiaire = Number(playerId);
      break;
    }
  }
  if (beneficiaire == null) return { zoneKey: zone.zoneKey, limite: true };
  const inserted = await tx.execute(
    'INSERT IGNORE INTO gl_game_chasse_pistes (game_id, zone_id, player_id, semaine_iso, created_at) VALUES (?, ?, ?, ?, NOW())',
    [gameId, zone.id, beneficiaire, semaine],
  );
  if (!inserted?.affectedRows) return { zoneKey: zone.zoneKey, limite: false, deja: true };
  await lockPage(tx, gameId, zone.id);
  await tx.execute(
    "UPDATE gl_game_chasse_pages SET etat = 'revelee', updated_at = NOW() WHERE game_id = ? AND zone_id = ? AND etat = 'endormie'",
    [gameId, zone.id],
  );
  const event = await insertGameEvent(tx, {
    gameId,
    actorType,
    actorId,
    eventType: 'piste',
    payload: { zoneKey: zone.zoneKey, via: 'defi_trame' },
  });
  return { zoneKey: zone.zoneKey, limite: false, playerId: beneficiaire, event };
}

// ---------------------------------------------------------------------
// Carnet de la classe (lecture)
// ---------------------------------------------------------------------

/**
 * Carnet de la classe : indice, état, découvreuse, tenue par, pâlissement (pour l'équipe du
 * spectateur). Les polygones ne sont servis qu'au prof (`includeGeometry`).
 */
async function buildCarnetClasse(
  db,
  {
    game,
    settings,
    viewerTeamId = null,
    viewerPlayerId = null,
    viewerStaff = false,
    includeGeometry = false,
  },
) {
  const resolved = resolveTenirSettings(settings, game);
  const tenirOuvert = moduleOuvert(resolved, 'tenir');
  const zones = await loadZonesForGame(db, game, resolved);
  const pages = await loadPages(db, Number(game.id));
  const teams = await db.queryAll('SELECT id, name, type FROM gl_teams WHERE game_id = ?', [
    game.id,
  ]);
  const teamById = new Map(teams.map((t) => [Number(t.id), t]));
  const codes = zones.map((z) => z.feuilletCode);
  const titres = codes.length
    ? await db.queryAll(
        `SELECT feuillet_code, titre FROM gl_lore_feuillets WHERE feuillet_code IN (${codes.map(() => '?').join(', ')})`,
        codes,
      )
    : [];
  const titreByCode = new Map(titres.map((t) => [String(t.feuillet_code), t.titre]));
  const teamRef = (id) =>
    id != null && teamById.has(Number(id))
      ? { id: Number(id), name: teamById.get(Number(id)).name, type: teamById.get(Number(id)).type }
      : null;
  // Lot 2 : pages lues par l'équipe du lecteur — une page qu'elle a trouvée ET lue est
  // « protégée » (`lib/glVoile.js` ne la fait pas pâlir).
  const lues = new Set();
  if (viewerTeamId != null) {
    try {
      const rows = await db.queryAll(
        `SELECT feuillet_code FROM gl_game_feuillet_states
          WHERE game_id = ? AND team_id = ? AND read_at IS NOT NULL`,
        [game.id, viewerTeamId],
      );
      for (const r of rows) lues.add(String(r.feuillet_code));
    } catch (err) {
      if (err?.errno !== 1146 && err?.errno !== 1054) throw err;
    }
  }
  const items = zones.map((z) => {
    const page = pages.get(z.id) || { etat: 'endormie', palissement: {} };
    const trouvee = ETATS_TROUVEES.has(page.etat);
    return {
      // Page trouvée que personne ne tient encore : visible des deux peuples.
      // « Attend un lecteur » ne se dit qu'une fois « tenir » ouvert (escalier, séance 2).
      attendUnLecteur: (page.etat === 'trouvee' || page.etat === 'reparee') && tenirOuvert,
      protegee:
        viewerTeamId != null &&
        (page.etat === 'trouvee' || page.etat === 'reparee') &&
        Number(page.trouveeParTeamId) === Number(viewerTeamId) &&
        lues.has(String(z.feuilletCode)),
      zoneKey: z.zoneKey,
      ordre: z.ordre,
      indice: z.indice,
      etat: page.etat,
      feuilletCode: trouvee ? z.feuilletCode : null,
      titre: trouvee ? titreByCode.get(z.feuilletCode) || null : null,
      // M2 : « révélée par X, trouvée par Y, tenue par Z » (carnet de la classe, projection).
      reveleePar: teamRef(page.reveleeParTeamId),
      trouveePar: teamRef(page.trouveeParTeamId),
      tenuePar: teamRef(page.tenueParTeamId),
      palissementPct:
        viewerTeamId != null ? Number(page.palissement?.[String(viewerTeamId)]) || 0 : 0,
      // Contour visible de tous pour une page révélée, pâlie, trouvée ou tenue.
      contour: page.etat !== 'endormie' && z.centre ? { x: z.centre.x, y: z.centre.y } : null,
      ...(includeGeometry ? { points: z.points, rangCase: z.rangCase } : {}),
    };
  });
  const empreintes = await db.queryAll(
    `SELECT id, team_id, round_number, x, y, verdict, sonde, created_at FROM gl_game_chasse_empreintes
      WHERE game_id = ? ORDER BY id DESC LIMIT 200`,
    [game.id],
  );
  const state = await db.queryOne(
    'SELECT voile_position, kraa_json, carnet_complet_at FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1',
    [game.id],
  );
  // L7 : les Lettres validées sont des pages du voyageur, **en marge** du carnet de la classe.
  // Elles ne sont pas des zones : ni `total`, ni `tenues`, ni le carnet complet ne les comptent.
  // Décision 12 (19/11/2026) : le pseudo de l'autrice ou de l'auteur d'une Lettre ne se voit que
  // d'elle ou lui, de son équipe dans la partie et du prof ; `auteur: null` pour la projection et
  // les autres équipes (l'écran montre alors le titre seul).
  let marge = [];
  try {
    marge = (
      await db.queryAll(
        `SELECT p.id, p.titre, p.source, p.player_id, pl.pseudo,
                (SELECT tm.team_id FROM gl_team_members tm
                  WHERE tm.game_id = p.game_id AND tm.player_id = p.player_id LIMIT 1) AS auteur_team_id
           FROM gl_voyageur_plumes p
           INNER JOIN gl_players pl ON pl.id = p.player_id
          WHERE p.game_id = ? AND p.statut = 'validee' ORDER BY p.valide_at ASC, p.id ASC`,
        [game.id],
      )
    ).map((r) => {
      const auteurVisible =
        String(r.source) !== 'lettre' ||
        viewerStaff === true ||
        (viewerPlayerId != null && Number(r.player_id) === Number(viewerPlayerId)) ||
        (viewerTeamId != null &&
          r.auteur_team_id != null &&
          Number(r.auteur_team_id) === Number(viewerTeamId));
      return {
        feuilletCode: `plume-${Number(r.id)}`,
        titre: String(r.titre || ''),
        auteur: auteurVisible && r.pseudo ? String(r.pseudo) : null,
      };
    });
  } catch (err) {
    if (err?.errno !== 1146 && err?.errno !== 1054) throw err;
  }
  return {
    pages: items,
    marge,
    total: items.length,
    tenues: items.filter((i) => i.etat === 'tenue').length,
    trouvees: items.filter((i) => ETATS_TROUVEES.has(i.etat)).length,
    empreintes: empreintes.map((e) => ({
      id: Number(e.id),
      teamId: e.team_id != null ? Number(e.team_id) : null,
      roundNumber: Number(e.round_number) || 0,
      x: Number(e.x),
      y: Number(e.y),
      verdict: String(e.verdict),
      // Empreinte d'une sonde (une bonne réponse de case), pas d'une fouille.
      sonde: Number(e.sonde) === 1,
      createdAt: e.created_at,
    })),
    voilePosition: Number(state?.voile_position ?? -1),
    kraa: parseJsonColumn(state?.kraa_json, null),
    carnetCompletAt: state?.carnet_complet_at || null,
    // Lien entre les peuples (lot 3) : espèces signalées par une Licorne qui a réussi une trame
    // altérée ; le prochain « Réparer » d'un Gnome les propose en premier. Aucun gain.
    aReparer: await require('./glTrameDefis').listeAReparer(db, Number(game.id)),
  };
}

/**
 * DEC-128 — la question d'une fouille qui attend encore sa réponse, resservie à l'appareil qui
 * a fouillé. Une fouille jouée dont la réponse s'est perdue en route (réseau qui décroche :
 * l'app renvoie la requête, que la version d'état refuse, `ETAT_PERIME`), ou un écran rechargé
 * pendant la question, laissaient l'équipe sans question : la fouille était comptée, la page
 * restait muette. Le carnet (`GET /chasse`) la ressert, à ces conditions :
 *
 * - l'appareil (`porteur`) tient la main pour « fouiller » (le serveur la garde jusqu'à la
 *   réponse quand une question s'ouvre ; elle échoit seule en 60 s : aucune attente sans sortie) ;
 * - la dernière fouille de l'équipe, ce tour-ci, est tombée dans une zone et porte sa question ;
 * - la question n'a pas reçu de réponse (son identifiant de présentation n'est pas consommé) ;
 * - la page dort encore.
 *
 * La reprise a le même identifiant de présentation que la question d'origine
 * (`jtiDeLaFouille`) : une seule réponse vaut pour une fouille.
 *
 * @returns {Promise<null|{ zoneKey: string, question: object }>}
 */
async function questionOuverte(db, { gameId, teamId, porteur, roundNumber }) {
  if (!porteur || teamId == null || !(Number(roundNumber) > 0)) return null;
  const { chargerEtat } = require('./glEquipeEtat');
  const { mainTenue } = require('./shared/glMainCore');
  const main = mainTenue(await chargerEtat(db, gameId, teamId), glClock.nowMs());
  if (!main || main.geste !== 'fouiller' || String(main.holder) !== String(porteur)) return null;
  const evt = await db.queryOne(
    `SELECT id, payload_json FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'fouille'
      ORDER BY id DESC LIMIT 1`,
    [gameId, teamId],
  );
  if (!evt) return null;
  const payload = parseJsonColumn(evt.payload_json, {}) || {};
  if (payload.verdict !== 'zone' || !payload.zoneKey || !payload.questionCode) return null;
  if (Number(payload.roundNumber) !== Number(roundNumber)) return null;
  const jti = jtiDeLaFouille(evt.id);
  const consommee = await db.queryOne(
    'SELECT jti FROM gl_qcm_presentation_uses WHERE jti = ? LIMIT 1',
    [jti],
  );
  if (consommee) return null;
  const zone = await loadZoneByKey(db, payload.zoneKey);
  if (!zone) return null;
  const page = await db.queryOne(
    'SELECT etat FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ? LIMIT 1',
    [gameId, zone.id],
  );
  if (page && ETATS_TROUVEES.has(String(page.etat))) return null;
  const row = await loadQuestionRow(db, payload.questionCode);
  if (!row) return null;
  return {
    zoneKey: zone.zoneKey,
    question: presenterQuestionDeZone(row, {
      gameId: Number(gameId),
      teamId: Number(teamId),
      zoneKey: zone.zoneKey,
      jti,
    }),
  };
}

module.exports = {
  ETATS_FOUILLABLES,
  ETATS_TROUVEES,
  KIND_SONDE,
  LECTURE_PREFIX,
  KRAA_ETATS,
  normalizePoint,
  findZoneAtPoint,
  nearestSleepingZone,
  verdictForDistance,
  loadZonesForGame,
  loadPages,
  initChassePagesForGame,
  fouillesRestantes,
  sondesRestantes,
  verdictDeSonde,
  isSousVoile,
  pickChasseQuestion,
  presentChasseQuestion,
  questionOuverte,
  jtiDeLaFouille,
  fouillerTx,
  sonderTx,
  repondreChasseTx,
  ouvrirPageTx,
  tenirPageTx,
  verifierCarnetCompletTx,
  pisteTx,
  pisteDefiTx,
  pisteDeReponse,
  motsDeReponse,
  texteDeBonneReponse,
  countPagesSemaine,
  pagesDeLaSemaine,
  buildCarnetClasse,
  pasEncore,
  setKraaTx,
};
