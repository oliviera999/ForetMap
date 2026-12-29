'use strict';

/**
 * « Tenir à deux » v2 — réglages résolus par partie, profils, permissions, état de partie.
 * Spécification : docs/GL_TENIR_A_DEUX_REGLES.md ; architecture : docs/GL_TENIR_A_DEUX.md.
 *
 * Résolution : défauts du registre ← `gl_settings` ← profil de la partie (`court` = écarts de
 * data/gl/tenir/reglages-defaut.json) ← surcharges de la partie
 * (`gl_games.tenir_overrides_json`) ← l'escalier du chapitre 1, qui ferme ce qui n'est pas
 * encore ouvert (`src/shared/glTenirEscalierCore.js`). Le client ne recalcule jamais :
 * `GET /api/gl/games/:id/tenir` sert les valeurs résolues.
 */

const glRandom = require('./glRandom');
const glClock = require('./glClock');
const { estAlbumValide } = require('./glAlbumOlu');
const { DEFAULT_GAMEPLAY, TENIR_SETTING_KEYS, camelKeyFor } = require('./glSettings');
const {
  resolveTenirPermissions,
  normalizeTenirSurface,
} = require('./shared/glTenirPermissionsCore');
const {
  ESCALIER_DERNIERE_SEANCE,
  normaliserPas,
  etatEscalier,
} = require('./shared/glTenirEscalierCore');

// Ensemble unifié (M8) : le profil `prologue` a disparu, l'escalier du chapitre 1 le remplace
// (une partie restée en `prologue` passe en `complet` avec l'escalier, migration 369).
const TENIR_PROFILS = Object.freeze(['complet', 'court']);

/** Écarts des profils (miroir de `profils.*.ecarts` du fichier de réglages). */
const PROFIL_ECARTS = Object.freeze({
  complet: Object.freeze({}),
  // Tour en deux étages (lot 2) : pendant le tour on joue ; Marché et lecture en veillée.
  court: Object.freeze({
    marche_pendant_tour: false,
    lecture_pendant_tour: false,
  }),
});

/** Clés (sans préfixe) qu'une partie peut surcharger. */
const OVERRIDABLE_KEYS = Object.freeze([
  'surface',
  // « Tout au tableau » (lot 2) : surface à retrouver quand le prof rend la main aux équipes.
  'surface_avant_tableau',
  'des_mode',
  'des_physiques_validation',
  'vent',
  'voile',
  'marche',
  'chapardeur',
  'peripeties',
  'zones_par_plateau',
  'lumiere',
  // Sabliers réglables d'un clic par le prof (`PUT /tenir/sablier`, `lib/glSablier.js`).
  'sablier_actif',
  'sablier_secondes',
  'sablier_phase_secondes',
  'sablier_phase_auto',
  // Défi de case (lot 2, § 7).
  'defis_case',
  'defi_declenchement',
  'defi_recul',
  'defis',
  'defis_par_peuple',
  // M8 : la limite de veillée unique (pages gagnées par élève et par semaine).
  'pages_par_semaine',
  'defis_mode_equipe',
  // M8 : l'escalier du chapitre 1. `escalier` est le choix du prof ; `escalier_pas` (la séance
  // atteinte) appartient au moteur — il avance à la clôture d'un tour ou sur « Ouvrir la suite »,
  // jamais par cette porte (`PUT /tenir/profil` le garde tel quel).
  'escalier',
  'escalier_pas',
  // Les marges du copiste (lot contenu-6) : les deux gestes du prof (enveloppe du monde, double
  // fond). Ce n'est pas un réglage : la clé est gardée ici pour survivre à toute réécriture des
  // surcharges, mais seul `POST /api/gl/copiste/ouvrir` l'écrit (`CLES_DU_SERVEUR`).
  'copiste',
  // La dernière page de l'album d'Olu (`DEC-199`) : ce que la classe y met, `{ texte, signature,
  // at }`. Même régime que `copiste` : seul `POST /api/gl/olu/album/derniere-page` l'écrit.
  'album',
]);

/**
 * Clés des surcharges qui ne viennent jamais d'un client : `validateOverrides` les refuse,
 * `resolveTenirSettings` ne les sert pas parmi les réglages. Elles sont gardées telles quelles
 * par `parseOverrides` (escalier, changement de surface) et reportées par
 * `lib/glEscalier.js › surchargesDuProf` quand le prof enregistre ses surcharges.
 */
const CLES_DU_SERVEUR = Object.freeze(['copiste', 'album']);

/** Une date des gestes du copiste : absente, ou une chaîne qui se lit comme une date. */
function dateFacultative(v) {
  return v == null || (typeof v === 'string' && v !== '' && Number.isFinite(Date.parse(v)));
}

const OVERRIDE_VALIDATORS = Object.freeze({
  surface: (v) => ['tableau', 'hybride', 'tablette'].includes(v),
  surface_avant_tableau: (v) => ['hybride', 'tablette'].includes(v),
  des_mode: (v) => ['serveur', 'physique'].includes(v),
  des_physiques_validation: (v) => ['prof', 'auto'].includes(v),
  vent: (v) => typeof v === 'boolean',
  voile: (v) => typeof v === 'boolean',
  marche: (v) => typeof v === 'boolean',
  chapardeur: (v) => typeof v === 'boolean',
  peripeties: (v) => typeof v === 'boolean',
  lumiere: (v) => typeof v === 'boolean',
  sablier_actif: (v) => typeof v === 'boolean',
  sablier_secondes: (v) => Number.isInteger(v) && v >= 10 && v <= 3600,
  sablier_phase_secondes: (v) => Number.isInteger(v) && (v === 0 || (v >= 10 && v <= 3600)),
  sablier_phase_auto: (v) => typeof v === 'boolean',
  defis_case: (v) => typeof v === 'boolean',
  defi_declenchement: (v) => ['arret', 'passage'].includes(v),
  defi_recul: (v) => Number.isInteger(v) && v >= 0 && v <= 10,
  defis: (v) => typeof v === 'boolean',
  defis_par_peuple: (v) => typeof v === 'boolean',
  pages_par_semaine: (v) => Number.isInteger(v) && v >= 0 && v <= 20,
  defis_mode_equipe: (v) => typeof v === 'boolean',
  escalier: (v) => typeof v === 'boolean',
  escalier_pas: (v) => Number.isInteger(v) && v >= 1 && v <= ESCALIER_DERNIERE_SEANCE,
  zones_par_plateau: (v) =>
    !!v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    ['1', '2', '3', '4'].every((k) => Number.isInteger(Number(v[k])) && Number(v[k]) >= 0),
  copiste: (v) =>
    !!v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    dateFacultative(v.enveloppe_ouverte_at) &&
    dateFacultative(v.double_fond_ouvert_at),
  album: estAlbumValide,
});

/** Clé plate (sans préfixe `tenir_`) → clé camel du snapshot gameplay. */
function flatKeyToCamel(flatKey) {
  return camelKeyFor(`gameplay.tenir_${flatKey}`);
}

function flatKeys() {
  return TENIR_SETTING_KEYS.map((k) => k.slice('gameplay.tenir_'.length));
}

function cloneValue(v) {
  if (Array.isArray(v)) return v.map(cloneValue);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cloneValue(x)]));
  }
  return v;
}

/** Le drapeau global est-il levé ? (le mode effectif d'une PARTIE passe par `isTenirGame`). */
function isTenirEnabled(settings) {
  return (settings || DEFAULT_GAMEPLAY).tenirEnabled === true;
}

/**
 * Une partie joue « Tenir à deux » si le drapeau global est levé ET qu'elle porte un profil
 * (`gl_games.tenir_profil`, posé à la création d'une partie quand le mode est actif, ou d'un
 * clic sur « Profil »). Une partie sans profil garde le jeu classique : c'est ce qui protège
 * les parties — et les tests — nées avant la mouture.
 */
function isTenirGame(settings, game) {
  if (!isTenirEnabled(settings)) return false;
  const profil = game?.tenir_profil ?? game?.tenirProfil ?? null;
  return profil != null && TENIR_PROFILS.includes(String(profil));
}

function parseOverrides(raw) {
  if (raw == null || raw === '') return {};
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out = {};
  for (const key of OVERRIDABLE_KEYS) {
    if (key in parsed && OVERRIDE_VALIDATORS[key](parsed[key])) out[key] = cloneValue(parsed[key]);
  }
  return out;
}

/**
 * Valide un objet de surcharges venu du client.
 * @returns {{ value: object } | { error: string }}
 */
function validateOverrides(raw) {
  if (raw == null) return { value: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'overrides doit être un objet' };
  }
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!OVERRIDABLE_KEYS.includes(key) || CLES_DU_SERVEUR.includes(key)) {
      return { error: `Surcharge inconnue : ${key}` };
    }
    if (value == null) continue;
    if (!OVERRIDE_VALIDATORS[key](value)) return { error: `Surcharge invalide : ${key}` };
    out[key] = cloneValue(value);
  }
  return { value: out };
}

/**
 * Réglages résolus d'une partie (clés plates sans préfixe).
 * @param {object} globalSettings snapshot `getGameplaySettings()`
 * @param {object|null} game ligne `gl_games` (`tenir_profil`, `tenir_overrides_json`)
 */
function resolveTenirSettings(globalSettings, game = null) {
  const settings = globalSettings || DEFAULT_GAMEPLAY;
  const resolved = {};
  for (const flat of flatKeys()) {
    const camel = flatKeyToCamel(flat);
    const value = settings[camel] !== undefined ? settings[camel] : DEFAULT_GAMEPLAY[camel];
    resolved[flat] = cloneValue(value);
  }
  const profil = TENIR_PROFILS.includes(String(game?.tenir_profil || ''))
    ? game.tenir_profil
    : null;
  const ecarts = PROFIL_ECARTS[profil] || {};
  for (const [k, v] of Object.entries(ecarts)) resolved[k] = cloneValue(v);
  const overrides = parseOverrides(game?.tenir_overrides_json ?? game?.tenirOverridesJson);
  // Ce qui n'est pas un réglage (gestes du copiste, album d'Olu) ne se sert pas avec les réglages.
  for (const cle of CLES_DU_SERVEUR) delete overrides[cle];
  for (const [k, v] of Object.entries(overrides)) resolved[k] = v;
  // L'escalier du chapitre 1 (M8) : il vit dans la partie, pas dans le réglage global (qui ne
  // sert qu'à la création d'une partie du plateau 1). Ce qui n'est pas encore ouvert est fermé
  // ici, une fois pour toutes les règles qui lisent ces réglages.
  const escalierActif = overrides.escalier === true && overrides.escalier_pas != null;
  resolved.escalier = escalierActif;
  resolved.escalier_pas = escalierActif ? normaliserPas(overrides.escalier_pas) : null;
  const escalier = etatEscalier(resolved);
  resolved.escalier_modules = escalier ? escalier.modules : null;
  if (escalier) {
    if (!escalier.modules.includes('voile')) resolved.voile = false;
    if (!escalier.modules.includes('marche')) resolved.marche = false;
    if (!escalier.modules.includes('erreur_du_jour')) resolved.olu_erreur_du_jour = false;
  }
  // Réglages existants repris tels quels (plafonds, Marché, lecture gratuite).
  // Ensemble unifié (M1) : une seule monnaie. Le plafond des cœurs et les cœurs au Marché ne
  // font plus partie des réglages d'une partie « Tenir ».
  resolved.max_power_points = Number(settings.maxPowerPoints) || 0;
  resolved.lore_gemme_costs_enabled = settings.loreGemmeCostsEnabled === true;
  resolved.lore_heart_rewards_enabled = settings.loreHeartRewardsEnabled === true;
  resolved.feuillet_zone_traversal_enabled = settings.feuilletZoneTraversalEnabled === true;
  resolved.profil = profil;
  resolved.overrides = overrides;
  return resolved;
}

function resolveSurface(game, settings) {
  const resolved = resolveTenirSettings(settings, game);
  return normalizeTenirSurface(game?.tenir_surface || resolved.surface);
}

/** Mode de dés effectif : `des_mode_par_surface[surface]`, surcharge `des_mode` prioritaire. */
function resolveDesMode(resolved) {
  const surface = normalizeTenirSurface(resolved?.surface);
  if (resolved?.overrides?.des_mode) return resolved.overrides.des_mode;
  const parSurface = resolved?.des_mode_par_surface || {};
  const mode = parSurface[surface];
  if (mode === 'serveur' || mode === 'physique') return mode;
  return resolved?.des_mode === 'serveur' ? 'serveur' : 'physique';
}

/**
 * Fouilles par équipe et par tour (M2 de l'ensemble unifié) : un entier pour les deux peuples
 * (défaut 2). Une ancienne valeur objet `{ gnome, unicorn }` retombe au défaut.
 */
function resolveFouillesParTour(resolved) {
  const n = Number(resolved?.fouilles_par_tour);
  return Number.isInteger(n) && n >= 0 ? n : 2;
}

/** Fouilles d'une équipe sous le voile, par tour (M2, défaut 1), Abri et Cordée à part. */
function resolveFouillesSousVoile(resolved) {
  const n = Number(resolved?.fouilles_sous_voile);
  return Number.isInteger(n) && n >= 0 ? n : 1;
}

/**
 * Limite de veillée unique (M8) : pages gagnées par élève et par semaine ISO, toutes sources
 * (tenir en veillée, défis de la Trame). Défaut 4.
 */
function resolvePagesParSemaine(resolved) {
  const n = Number(resolved?.pages_par_semaine);
  return Number.isInteger(n) && n >= 0 ? n : 4;
}

function resolveVoileBonus(resolved, plateauNumber) {
  const map = resolved?.voile_bonus_par_plateau || {};
  const n = Number(map[String(plateauNumber)]);
  return Number.isInteger(n) && n >= 0 ? n : 4;
}

/** E4 : la réserve de la caravane est-elle active ? (défaut : oui) */
function surplusReserveActif(resolved) {
  return resolved?.surplus_reserve !== false;
}

function resolveZonesParPlateau(resolved, plateauNumber) {
  const map = resolved?.zones_par_plateau || {};
  const n = Number(map[String(plateauNumber)]);
  return Number.isInteger(n) && n >= 0 ? n : 8;
}

/**
 * Peuple d'une équipe sous sa clé historique : `power` pour une licorne, `health` pour un
 * gnome. Depuis l'ensemble unifié (M1, une seule monnaie) elle ne sert plus qu'à **comparer
 * deux peuples** (« l'autre peuple », sort réservé à un peuple) : elle ne choisit plus aucune
 * ressource. Tout coût et tout gain d'une partie « Tenir » passe par les gemmes
 * (`gemmesDelta`).
 */
function resourceOfPeople(teamType) {
  const t = String(teamType || '')
    .trim()
    .toLowerCase();
  return t === 'unicorn' || t === 'licorne' ? 'power' : 'health';
}

/** Deltas `{ healthDelta, powerDelta }` de +`n` gemmes : les cœurs ne bougent jamais (M1). */
function gemmesDelta(n = 1) {
  return { healthDelta: 0, powerDelta: Number(n) || 0 };
}

/**
 * Une classe joue-t-elle « Tenir à deux » ? Sert hors partie (Marché en veillée, comptoir) :
 * le drapeau global est levé et la partie la plus récente de la classe (la partie en cours
 * d'abord) porte un profil. Une classe sans partie, ou restée au jeu classique, garde l'ancien
 * comportement — c'est ce qui protège les parties nées avant la mouture.
 */
async function classeJoueTenir(db, classId, settings) {
  if (!isTenirEnabled(settings) || !(Number(classId) > 0)) return false;
  const row = await db.queryOne(
    `SELECT tenir_profil FROM gl_games WHERE class_id = ?
      ORDER BY (status = 'live') DESC, id DESC LIMIT 1`,
    [classId],
  );
  return !!row && isTenirGame(settings, row);
}

/** Trimestre (1–3) de `date` selon `resolved.trimestres` ; `null` hors bornes. */
function trimestreOf(date, resolved) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const trimestres = resolved?.trimestres || DEFAULT_GAMEPLAY.tenirTrimestres;
  for (const k of ['1', '2', '3']) {
    const range = trimestres[k];
    if (!Array.isArray(range) || range.length !== 2) continue;
    if (md >= String(range[0]) && md <= String(range[1])) return Number(k);
  }
  return null;
}

/** Semaine ISO `AAAA-Www` (ex. `2026-W45`). */
function isoWeekOf(date = glClock.now()) {
  const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc - yearStart) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * Bornes d'une semaine ISO `AAAA-Www` : `[lundi 0 h, lundi suivant 0 h[`, heure locale du
 * processus — celle que lit `isoWeekOf` et qu'écrit le moteur dans les colonnes `DATETIME`.
 * `null` si l'étiquette n'en est pas une.
 */
function bornesSemaineIso(semaine) {
  const m = /^(\d{4})-W(\d{2})$/.exec(String(semaine || ''));
  if (!m) return null;
  // Le 4 janvier est toujours dans la semaine 1.
  const quatre = new Date(Number(m[1]), 0, 4);
  const jour = quatre.getDay() || 7;
  const lundi = 4 - (jour - 1) + (Number(m[2]) - 1) * 7;
  return {
    debut: new Date(Number(m[1]), 0, lundi),
    fin: new Date(Number(m[1]), 0, lundi + 7),
  };
}

/** Année scolaire (`2026-2027`) : bascule au 1er août. */
function anneeScolaireOf(date = glClock.now()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${y + 1}`;
}

function parseJsonColumn(raw, fallback = null) {
  if (raw == null || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch (_) {
    return fallback;
  }
}

function formatTenirState(row) {
  if (!row) return null;
  return {
    voilePosition: Number(row.voile_position ?? -1),
    voileLastRollRound: Number(row.voile_last_roll_round) || 0,
    carnetCompletAt: row.carnet_complet_at || null,
    premiereArriveeTeamId:
      row.premiere_arrivee_team_id != null ? Number(row.premiere_arrivee_team_id) : null,
    chapardeurRound: row.chapardeur_round != null ? Number(row.chapardeur_round) : null,
    nid: parseJsonColumn(row.nid_json, null),
    kraa: parseJsonColumn(row.kraa_json, null),
  };
}

/** Tour du chapardeur : tiré entre 2 et 4 à la création de l'état. */
function drawChapardeurRound(randomInt = glRandom.randomInt) {
  return randomInt(2, 5);
}

/** Lecture seule : `null` tant que la partie n'est pas passée en cours (aucune écriture). */
async function loadTenirState(db, gameId) {
  const row = await db.queryOne('SELECT * FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1', [
    gameId,
  ]);
  return formatTenirState(row);
}

/** État par défaut (non persisté) d'une partie encore en brouillon. */
function defaultTenirState() {
  return formatTenirState({ voile_position: -1, voile_last_roll_round: 0, chapardeur_round: null });
}

/**
 * Lit, ou crée (tour du chapardeur tiré 2–4), l'état « tenir » d'une partie.
 * `db` : exécuteur `{ queryOne, execute }` (module database ou transaction).
 */
async function loadOrCreateTenirState(db, gameId, { randomInt } = {}) {
  const existing = await db.queryOne(
    'SELECT * FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1',
    [gameId],
  );
  if (existing) return formatTenirState(existing);
  await db.execute(
    `INSERT INTO gl_game_tenir_state (game_id, voile_position, voile_last_roll_round, chapardeur_round, updated_at)
     VALUES (?, -1, 0, ?, NOW())
     ON DUPLICATE KEY UPDATE updated_at = updated_at`,
    [gameId, drawChapardeurRound(randomInt || glRandom.forGame(gameId).randomInt)],
  );
  const row = await db.queryOne('SELECT * FROM gl_game_tenir_state WHERE game_id = ? LIMIT 1', [
    gameId,
  ]);
  return formatTenirState(row);
}

async function isPlayerEnRetrait(db, gameId, playerId) {
  const row = await db.queryOne(
    `SELECT id FROM gl_game_retraits
      WHERE game_id = ? AND player_id = ? AND sortie_at IS NULL
      LIMIT 1`,
    [gameId, playerId],
  );
  return !!row;
}

async function listRetraitsOuverts(db, gameId) {
  const rows = await db.queryAll(
    `SELECT player_id, motif, entree_at FROM gl_game_retraits
      WHERE game_id = ? AND sortie_at IS NULL ORDER BY id ASC`,
    [gameId],
  );
  return rows.map((r) => ({
    playerId: Number(r.player_id),
    motif: r.motif || null,
    entreeAt: r.entree_at || null,
  }));
}

/**
 * Membres d'une équipe présents au tour : exclut les absents du tour
 * (`gl_game_round_absences`, migration 331 — tolérée absente) ET les retraits ouverts.
 * @returns {Promise<number[]>} identifiants de joueurs
 */
async function listPresentMembers(db, gameId, teamId, roundNumber) {
  const members = await db.queryAll(
    'SELECT player_id FROM gl_team_members WHERE game_id = ? AND team_id = ? ORDER BY player_id ASC',
    [gameId, teamId],
  );
  const ids = members.map((m) => Number(m.player_id));
  if (!ids.length) return [];
  const retraits = await db.queryAll(
    `SELECT player_id FROM gl_game_retraits WHERE game_id = ? AND sortie_at IS NULL`,
    [gameId],
  );
  const excluded = new Set(retraits.map((r) => Number(r.player_id)));
  const round = Number(roundNumber) || 0;
  if (round > 0) {
    try {
      const absences = await db.queryAll(
        'SELECT player_id FROM gl_game_round_absences WHERE game_id = ? AND round_number = ?',
        [gameId, round],
      );
      for (const a of absences) excluded.add(Number(a.player_id));
    } catch (err) {
      if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
    }
  }
  return ids.filter((id) => !excluded.has(id));
}

module.exports = {
  TENIR_PROFILS,
  PROFIL_ECARTS,
  OVERRIDABLE_KEYS,
  CLES_DU_SERVEUR,
  isTenirEnabled,
  isTenirGame,
  parseOverrides,
  validateOverrides,
  resolveTenirSettings,
  resolveSurface,
  resolveDesMode,
  resolveFouillesParTour,
  resolveFouillesSousVoile,
  resolvePagesParSemaine,
  surplusReserveActif,
  resolveVoileBonus,
  resolveZonesParPlateau,
  resourceOfPeople,
  gemmesDelta,
  classeJoueTenir,
  trimestreOf,
  isoWeekOf,
  bornesSemaineIso,
  anneeScolaireOf,
  parseJsonColumn,
  formatTenirState,
  loadTenirState,
  defaultTenirState,
  drawChapardeurRound,
  loadOrCreateTenirState,
  isPlayerEnRetrait,
  listRetraitsOuverts,
  listPresentMembers,
  resolveTenirPermissions,
};
