'use strict';

const glRandom = require('../glRandom');

/**
 * Moteur PUR de composition d'équipes Gnomes & Licornes (aucun accès base, aucun
 * `glRandom`). Spécification : docs/GL_EQUIPES_AUTO_CONCEPTION.md § 4.
 *
 * Les recettes ne sont pas des algorithmes distincts : ce sont des jeux de poids sur une même
 * fonction de coût, minimisée par recherche locale (échanges de deux joueurs, première
 * amélioration, borne dure d'itérations). À graine donnée, le résultat est déterministe.
 *
 * Termes de coût :
 *   size      Σ écart d'effectif à la cible (toujours actif : un échange ne doit jamais le dégrader)
 *   repeat    Σ poids_historique(paire) pour chaque paire réunie (« aléatoire à mémoire »)
 *   inter     variance inter-équipes du score composite (recette « mixte », lot v2)
 *   intra     Σ variance intra-équipe du score composite (recette « groupes de besoin », lot v2)
 *   roles     Σ rôles dominants manquants par équipe (recette « complémentarité », lot v2)
 *   vitality  Σ max(0, plancher − (cœurs + gemmes) de l'équipe) (lot v3)
 *   locks     violations de verrous MJ « ensemble » / « séparés » — pénalité quasi infinie (lot v3)
 *
 * Le départ est le tirage équilibré existant (`computeBalancedAssignments`, lib/glRoster.js).
 */

const { computeBalancedAssignments } = require('../glRoster');

/** Rôles dominants (lot v2) — quatre axes « jouables » du profil, cf. conception § 3 / § 4. */
const TEAM_ROLES = Object.freeze(['savant', 'eclaireur', 'negociant', 'gardien']);

/** Pénalité par violation de verrou : domine tout autre terme sans casser les comparaisons. */
const LOCK_VIOLATION_PENALTY = 1e6;

/** Borne dure de la recherche locale. */
const DEFAULT_MAX_ITERATIONS = 2000;

/**
 * Poids par recette. `null` = la recette ne passe pas par le moteur (`carry_over` recopie).
 * Les clés absentes valent 0.
 */
const RECIPE_WEIGHTS = Object.freeze({
  random: Object.freeze({ size: 1 }),
  random_memory: Object.freeze({ size: 1, repeat: 0.6 }),
  carry_over: null,
  // Lot v2 — le composite est dans [0, 1] : une variance de moyennes vaut ~1e-3, d'où des
  // poids élevés pour que ces termes pèsent face à `repeat` (paires ≈ 0.8^rang).
  mixed: Object.freeze({ size: 1, repeat: 0.2, inter: 60 }),
  roles: Object.freeze({ size: 1, repeat: 0.2, roles: 1, inter: 10 }),
  homogeneous: Object.freeze({ size: 1, intra: 60 }),
});

/** Politiques d'équipes d'une classe (`gl_classes.team_policy`, migration 217, § 6). */
const TEAM_POLICIES = Object.freeze(['carry_over', 'reshuffle_each', 'reshuffle_per_plateau']);
const DEFAULT_TEAM_POLICY = 'reshuffle_each';

/** Recettes qui exigent les six axes de profil (§ 3) — chargés seulement pour elles. */
const PROFILE_RECIPES = Object.freeze(['mixed', 'roles', 'homogeneous']);

const ENGINE_RECIPES = Object.freeze(
  Object.keys(RECIPE_WEIGHTS).filter((k) => RECIPE_WEIGHTS[k] != null),
);

/** Termes ajustables par le MJ (« Poids avancés ») et borne haute commune. */
const OVERRIDABLE_WEIGHTS = Object.freeze(['repeat', 'inter', 'intra', 'roles', 'vitality']);
const MAX_WEIGHT = 100;

/**
 * Poids effectifs : preset de la recette, puis surcharges bornées [0, MAX_WEIGHT] sur les seuls
 * termes ajustables (`size` reste toujours actif : un échange ne doit jamais dégrader l'effectif).
 */
function resolveWeights(recipe, override = null) {
  const base = RECIPE_WEIGHTS[recipe] || RECIPE_WEIGHTS.random;
  const out = { ...base, size: base.size || 1 };
  if (override && typeof override === 'object') {
    for (const key of OVERRIDABLE_WEIGHTS) {
      if (override[key] === undefined || override[key] === null) continue;
      const v = Number(override[key]);
      if (!Number.isFinite(v)) continue;
      out[key] = Math.max(0, Math.min(MAX_WEIGHT, v));
    }
  }
  return out;
}

/** Générateur congruentiel seedé (même implémentation que tests/gl-roster-balance.test.js). */
function createSeededRng(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** Graine lisible (« brume-4172 ») ⇒ entier 32 bits (FNV-1a). */
function seedFromLabel(label) {
  const text = String(label ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const SEED_WORDS = Object.freeze([
  'brume',
  'mousse',
  'sente',
  'source',
  'lande',
  'givre',
  'aube',
  'racine',
  'ecume',
  'seuil',
  'lueur',
  'ronce',
]);

/** Graine lisible et reproductible, tirée avec `rng` (défaut : horloge, hors moteur). */
function generateSeedLabel(rng = null) {
  const draw =
    typeof rng === 'function' ? rng : createSeededRng(Date.now() ^ (glRandom.random() * 1e9));
  const word = SEED_WORDS[Math.floor(draw() * SEED_WORDS.length)];
  const number = 1000 + Math.floor(draw() * 9000);
  return `${word}-${number}`;
}

/** Clé normalisée d'une paire de joueurs. */
function pairKey(a, b) {
  const x = Number(a);
  const y = Number(b);
  return x < y ? `${x}-${y}` : `${y}-${x}`;
}

function normalizeWeights(weights) {
  const w = weights && typeof weights === 'object' ? weights : {};
  const pick = (k) => {
    const v = Number(w[k]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  return {
    size: pick('size'),
    repeat: pick('repeat'),
    inter: pick('inter'),
    intra: pick('intra'),
    roles: pick('roles'),
    vitality: pick('vitality'),
  };
}

function mean(values) {
  if (!values.length) return 0;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

function variance(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  let s = 0;
  for (const v of values) s += (v - m) * (v - m);
  return s / values.length;
}

/**
 * Effectifs cibles : `n` joueurs sur `k` équipes ⇒ chaque équipe a ⌊n/k⌋ ou ⌈n/k⌉ membres.
 */
function targetSizeBounds(playerCount, teamCount) {
  if (teamCount <= 0) return { low: 0, high: 0 };
  const low = Math.floor(playerCount / teamCount);
  const high = Math.ceil(playerCount / teamCount);
  return { low, high };
}

/**
 * Coût d'une composition, terme par terme.
 *
 * @param {object} params
 * @param {number[][]} params.slots  équipes (listes d'identifiants joueurs)
 * @param {Map<string, number>} [params.pairHistory]  clé `min-max` → poids ≥ 0
 * @param {object} [params.weights]
 * @param {Map<number, {composite?: number, role?: string, hearts?: number, gems?: number}>} [params.profiles]
 * @param {{ together?: Array<[number, number]>, apart?: Array<[number, number]> }} [params.locks]
 * @param {number} [params.vitalityFloor]  plancher cœurs+gemmes par équipe (0 = inactif)
 * @returns {{ total: number, terms: object }}
 */
function scoreComposition({
  slots,
  pairHistory = null,
  weights = null,
  profiles = null,
  locks = null,
  vitalityFloor = 0,
}) {
  const w = normalizeWeights(weights);
  const teams = Array.isArray(slots) ? slots : [];
  const playerCount = teams.reduce((acc, t) => acc + t.length, 0);
  const { low, high } = targetSizeBounds(playerCount, teams.length);

  let size = 0;
  let repeat = 0;
  let intra = 0;
  let roles = 0;
  let vitality = 0;
  const teamMeans = [];

  for (const team of teams) {
    if (team.length > high) size += team.length - high;
    else if (team.length < low) size += low - team.length;

    if (pairHistory && pairHistory.size > 0 && w.repeat > 0) {
      for (let i = 0; i < team.length; i += 1) {
        for (let j = i + 1; j < team.length; j += 1) {
          repeat += Number(pairHistory.get(pairKey(team[i], team[j])) || 0);
        }
      }
    }

    if (profiles && (w.inter > 0 || w.intra > 0 || w.roles > 0 || w.vitality > 0)) {
      const composites = [];
      const rolesPresent = new Set();
      let teamVitality = 0;
      for (const playerId of team) {
        const p = profiles.get(Number(playerId)) || {};
        if (Number.isFinite(Number(p.composite))) composites.push(Number(p.composite));
        if (p.role) rolesPresent.add(String(p.role));
        teamVitality += (Number(p.hearts) || 0) + (Number(p.gems) || 0);
      }
      teamMeans.push(mean(composites));
      intra += variance(composites);
      const missing = TEAM_ROLES.filter((r) => !rolesPresent.has(r)).length;
      // Une équipe plus petite que le nombre de rôles ne peut pas tous les couvrir :
      // on ne compte que ce qui était atteignable.
      roles += Math.max(0, missing - Math.max(0, TEAM_ROLES.length - team.length));
      if (vitalityFloor > 0) vitality += Math.max(0, vitalityFloor - teamVitality);
    }
  }

  const inter = teamMeans.length > 1 ? variance(teamMeans) : 0;

  let lockViolations = 0;
  if (locks) {
    const slotOf = new Map();
    teams.forEach((team, idx) => team.forEach((pid) => slotOf.set(Number(pid), idx)));
    for (const [a, b] of Array.isArray(locks.together) ? locks.together : []) {
      const sa = slotOf.get(Number(a));
      const sb = slotOf.get(Number(b));
      if (sa != null && sb != null && sa !== sb) lockViolations += 1;
    }
    for (const [a, b] of Array.isArray(locks.apart) ? locks.apart : []) {
      const sa = slotOf.get(Number(a));
      const sb = slotOf.get(Number(b));
      if (sa != null && sb != null && sa === sb) lockViolations += 1;
    }
  }

  const terms = {
    size: w.size * size,
    repeat: w.repeat * repeat,
    inter: w.inter * inter,
    intra: w.intra * intra,
    roles: w.roles * roles,
    vitality: w.vitality * vitality,
    locks: lockViolations * LOCK_VIOLATION_PENALTY,
  };
  const total = Object.values(terms).reduce((acc, v) => acc + v, 0);
  return { total, terms, raw: { size, repeat, inter, intra, roles, vitality, lockViolations } };
}

/** Place les joueurs épinglés dans leur équipe (échange avec un membre non épinglé). */
function applyPins(slots, pins, pinnedSet) {
  if (!Array.isArray(pins) || pins.length === 0) return;
  const locate = (pid) => {
    for (let s = 0; s < slots.length; s += 1) {
      const i = slots[s].indexOf(pid);
      if (i >= 0) return { s, i };
    }
    return null;
  };
  for (const pin of pins) {
    const pid = Number(pin.playerId);
    const target = Number(pin.slot);
    if (!Number.isInteger(target) || target < 0 || target >= slots.length) continue;
    const pos = locate(pid);
    if (!pos || pos.s === target) continue;
    // Cherche dans l'équipe cible un membre non épinglé à échanger ; sinon déplacement simple.
    const swapIdx = slots[target].findIndex((other) => !pinnedSet.has(Number(other)));
    if (swapIdx >= 0) {
      const other = slots[target][swapIdx];
      slots[target][swapIdx] = pid;
      slots[pos.s][pos.i] = other;
    } else {
      slots[pos.s].splice(pos.i, 1);
      slots[target].push(pid);
    }
  }
}

/**
 * Réparation des verrous « ensemble » avant la recherche locale : ramène `b` dans l'équipe de
 * `a` (échange avec un membre libre — ni épinglé, ni lui-même verrouillé « ensemble » avec un
 * membre de cette équipe). La recherche locale ne fait ensuite que préserver l'acquis : un
 * échange qui séparerait la paire coûte `LOCK_VIOLATION_PENALTY`.
 */
function applyTogetherLocks(slots, locks, pinnedSet) {
  const together = Array.isArray(locks?.together) ? locks.together : [];
  if (!together.length) return;
  const locate = (pid) => {
    for (let s = 0; s < slots.length; s += 1) {
      const i = slots[s].indexOf(pid);
      if (i >= 0) return { s, i };
    }
    return null;
  };
  const lockedWith = new Map();
  for (const [a, b] of together) {
    const x = Number(a);
    const y = Number(b);
    if (!lockedWith.has(x)) lockedWith.set(x, new Set());
    if (!lockedWith.has(y)) lockedWith.set(y, new Set());
    lockedWith.get(x).add(y);
    lockedWith.get(y).add(x);
  }
  for (const [a, b] of together) {
    const pa = locate(Number(a));
    const pb = locate(Number(b));
    if (!pa || !pb || pa.s === pb.s) continue;
    // Le membre épinglé reste ; sinon on déplace `b` vers `a` (ordre du verrou = ordre stable).
    const stay = pinnedSet.has(Number(b)) && !pinnedSet.has(Number(a)) ? pb : pa;
    const move = stay === pa ? pb : pa;
    if (pinnedSet.has(slots[move.s][move.i])) continue;
    const teamSet = new Set(slots[stay.s].map(Number));
    const swapIdx = slots[stay.s].findIndex((other) => {
      const o = Number(other);
      if (pinnedSet.has(o)) return false;
      const partners = lockedWith.get(o);
      if (!partners) return true;
      for (const p of partners) if (teamSet.has(p)) return false;
      return true;
    });
    const moving = slots[move.s][move.i];
    if (swapIdx >= 0) {
      slots[move.s][move.i] = slots[stay.s][swapIdx];
      slots[stay.s][swapIdx] = moving;
    } else {
      slots[move.s].splice(move.i, 1);
      slots[stay.s].push(moving);
    }
  }
}

/** Sépare une paire `apart` si elle est dans la même équipe (contrainte dure §10.3).
 * Échange (pas un déplacement) pour conserver les effectifs. */
function applyApartLocks(slots, locks, pinnedSet) {
  const apart = Array.isArray(locks?.apart) ? locks.apart : [];
  if (!apart.length || slots.length < 2) return;
  const together = Array.isArray(locks?.together) ? locks.together : [];
  const lockedWith = new Map();
  for (const [x, y] of together) {
    const a = Number(x);
    const b = Number(y);
    if (!lockedWith.has(a)) lockedWith.set(a, new Set());
    if (!lockedWith.has(b)) lockedWith.set(b, new Set());
    lockedWith.get(a).add(b);
    lockedWith.get(b).add(a);
  }
  const locate = (pid) => {
    for (let s = 0; s < slots.length; s += 1) {
      const i = slots[s].indexOf(pid);
      if (i >= 0) return { s, i };
    }
    return null;
  };
  const tiedHere = (pid, slotIndex) => {
    const partners = lockedWith.get(Number(pid));
    if (!partners) return false;
    const team = new Set(slots[slotIndex].map(Number));
    for (const p of partners) if (team.has(Number(p))) return true;
    return false;
  };
  for (const [a, b] of apart) {
    const pa = locate(Number(a));
    const pb = locate(Number(b));
    if (!pa || !pb || pa.s !== pb.s) continue;
    const preferB = !pinnedSet.has(Number(b)) && !tiedHere(b, pb.s);
    const move = preferB ? pb : pa;
    const movingId = Number(slots[move.s][move.i]);
    if (pinnedSet.has(movingId)) continue;
    let dest = 0;
    let destSize = Infinity;
    for (let s = 0; s < slots.length; s += 1) {
      if (s === move.s) continue;
      if (slots[s].length < destSize) {
        destSize = slots[s].length;
        dest = s;
      }
    }
    const swapIdx = slots[dest].findIndex((other) => {
      const o = Number(other);
      if (pinnedSet.has(o)) return false;
      if (tiedHere(o, dest)) return false;
      return true;
    });
    if (swapIdx < 0) continue;
    const tmp = slots[move.s][move.i];
    slots[move.s][move.i] = slots[dest][swapIdx];
    slots[dest][swapIdx] = tmp;
  }
}

/**
 * Compose les équipes : départ équilibré, épingles, réparation des verrous, puis recherche
 * locale par échange.
 *
 * @param {object} params
 * @param {Array<{playerId: number}>} params.players  pool déjà filtré (actifs)
 * @param {number} params.teamCount  nombre d'équipes à remplir
 * @param {Map<string, number>} [params.pairHistory]
 * @param {object} [params.weights]  cf. RECIPE_WEIGHTS
 * @param {Function} params.rng  générateur seedé
 * @param {Map<number, object>} [params.profiles]  lot v2
 * @param {{ together?: Array<[number, number]>, apart?: Array<[number, number]> }} [params.locks]  lot v3
 * @param {Array<{playerId: number, slot: number}>} [params.pins]  lot v3 (jamais échangés)
 * @param {number} [params.vitalityFloor]  lot v3
 * @param {number} [params.maxIterations]
 * @returns {{ slots: number[][], cost: number, breakdown: object, iterations: number, improved: number }}
 */
function computeComposition({
  players,
  teamCount,
  pairHistory = null,
  weights = null,
  rng,
  profiles = null,
  locks = null,
  pins = null,
  vitalityFloor = 0,
  maxIterations = DEFAULT_MAX_ITERATIONS,
}) {
  if (typeof rng !== 'function') throw new Error('computeComposition: rng requis');
  const k = Math.max(0, Math.trunc(Number(teamCount) || 0));
  const pool = (Array.isArray(players) ? players : [])
    .map((p) => Number(p?.playerId ?? p))
    .filter((id) => Number.isFinite(id));
  if (k === 0 || pool.length === 0) {
    return {
      slots: Array.from({ length: k }, () => []),
      cost: 0,
      breakdown: scoreComposition({ slots: [] }).terms,
      iterations: 0,
      improved: 0,
    };
  }

  const slotIndices = Array.from({ length: k }, (_, i) => i);
  const slots = slotIndices.map(() => []);
  for (const { playerId, teamId } of computeBalancedAssignments({
    pool,
    teamIds: slotIndices,
    rng,
  })) {
    slots[teamId].push(playerId);
  }

  const pinnedSet = new Set(
    (Array.isArray(pins) ? pins : []).map((p) => Number(p.playerId)).filter(Number.isFinite),
  );
  applyPins(slots, pins, pinnedSet);
  applyTogetherLocks(slots, locks, pinnedSet);
  applyApartLocks(slots, locks, pinnedSet);

  const scoreArgs = { pairHistory, weights, profiles, locks, vitalityFloor };
  let current = scoreComposition({ slots, ...scoreArgs });

  // Rien à optimiser : seul le terme d'effectif est actif et il est déjà satisfait.
  const w = normalizeWeights(weights);
  const hasObjective =
    w.repeat > 0 || w.inter > 0 || w.intra > 0 || w.roles > 0 || w.vitality > 0 || !!locks;
  if (!hasObjective || k < 2) {
    return {
      slots,
      cost: current.total,
      breakdown: current.terms,
      raw: current.raw,
      iterations: 0,
      improved: 0,
    };
  }

  const positions = [];
  slots.forEach((team, s) => team.forEach((_, i) => positions.push([s, i])));
  const pairs = [];
  for (let a = 0; a < positions.length; a += 1) {
    for (let b = a + 1; b < positions.length; b += 1) {
      if (positions[a][0] !== positions[b][0]) pairs.push([positions[a], positions[b]]);
    }
  }

  let iterations = 0;
  let improved = 0;
  let progress = true;
  while (progress && iterations < maxIterations && current.total > 0) {
    progress = false;
    // Ordre des échanges tiré avec la même graine : déterministe, sans biais d'index.
    for (let i = pairs.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pairs[i];
      pairs[i] = pairs[j];
      pairs[j] = tmp;
    }
    for (const [[sa, ia], [sb, ib]] of pairs) {
      if (iterations >= maxIterations) break;
      iterations += 1;
      const pa = slots[sa][ia];
      const pb = slots[sb][ib];
      if (pinnedSet.has(pa) || pinnedSet.has(pb)) continue;
      slots[sa][ia] = pb;
      slots[sb][ib] = pa;
      const candidate = scoreComposition({ slots, ...scoreArgs });
      if (candidate.total < current.total - 1e-12) {
        current = candidate;
        improved += 1;
        progress = true;
        break; // première amélioration : on repart sur un nouvel ordre
      }
      slots[sa][ia] = pa;
      slots[sb][ib] = pb;
    }
  }

  return {
    slots,
    cost: current.total,
    breakdown: current.terms,
    raw: current.raw,
    iterations,
    improved,
  };
}

/**
 * Séries de peuple par joueur d'après l'historique (le plus récent d'abord) : `type` du
 * dernier peuple joué et `streak` = nombre de parties consécutives récentes dans ce peuple.
 * Pur (lot v3, rotation des peuples § 4.3).
 *
 * @param {Array<{ teams: Array<{ type: string, memberIds: number[] }> }>} history
 * @returns {Map<number, { type: string, streak: number }>}
 */
function buildPeopleStreaks(history) {
  const out = new Map();
  const closed = new Set();
  for (const game of Array.isArray(history) ? history : []) {
    for (const team of game.teams || []) {
      const type = String(team.type || '').toLowerCase();
      if (!type) continue;
      for (const raw of team.memberIds || []) {
        const pid = Number(raw);
        if (closed.has(pid)) continue;
        const cur = out.get(pid);
        if (!cur) out.set(pid, { type, streak: 1 });
        else if (cur.type === type) cur.streak += 1;
        else closed.add(pid);
      }
    }
  }
  return out;
}

/**
 * Choisit le peuple de la première équipe (les suivantes alternent) pour limiter les joueurs
 * qui joueraient un 3ᵉ tour consécutif dans le même peuple. À égalité, `gnome`.
 *
 * @returns {{ startWith: 'gnome'|'unicorn', thirdStreaks: number, alternative: number }}
 */
function choosePeopleStart({ slots, streaks, minStreak = 2 }) {
  const count = (startWith) => {
    let n = 0;
    (Array.isArray(slots) ? slots : []).forEach((team, idx) => {
      const type = idx % 2 === 0 ? startWith : startWith === 'gnome' ? 'unicorn' : 'gnome';
      for (const pid of team) {
        const s = streaks?.get(Number(pid));
        if (s && s.type === type && s.streak >= minStreak) n += 1;
      }
    });
    return n;
  };
  const gnomeFirst = count('gnome');
  const unicornFirst = count('unicorn');
  return unicornFirst < gnomeFirst
    ? { startWith: 'unicorn', thirdStreaks: unicornFirst, alternative: gnomeFirst }
    : { startWith: 'gnome', thirdStreaks: gnomeFirst, alternative: unicornFirst };
}

/** Paires réunies dans une composition, partagées entre « inédites » et « déjà vues ». */
function summarizePairs(slots, pairHistory) {
  let newPairs = 0;
  let repeatedPairs = 0;
  const perTeam = [];
  for (const team of Array.isArray(slots) ? slots : []) {
    let tNew = 0;
    let tRepeated = 0;
    for (let i = 0; i < team.length; i += 1) {
      for (let j = i + 1; j < team.length; j += 1) {
        const seen = pairHistory && Number(pairHistory.get(pairKey(team[i], team[j])) || 0) > 0;
        if (seen) tRepeated += 1;
        else tNew += 1;
      }
    }
    perTeam.push({ newPairs: tNew, repeatedPairs: tRepeated });
    newPairs += tNew;
    repeatedPairs += tRepeated;
  }
  return { newPairs, repeatedPairs, perTeam };
}

/** Rôles couverts par équipe (pour les explications factuelles, sans score). */
function summarizeRoles(slots, profiles) {
  if (!profiles) return null;
  const perTeam = (Array.isArray(slots) ? slots : []).map((team) => {
    const present = new Set();
    for (const pid of team) {
      const role = profiles.get(Number(pid))?.role;
      if (role) present.add(role);
    }
    return TEAM_ROLES.filter((r) => present.has(r)).length;
  });
  return {
    perTeam,
    fullTeams: perTeam.filter((n) => n === TEAM_ROLES.length).length,
  };
}

/**
 * API de composition alignée sur la spec Moodle §10.3 (réutilise le moteur existant).
 * `keepApart` est dur : si une paire reste ensemble, `ok` est faux.
 */
function composeTeams({ players, teams, history = [], options = {} }) {
  const teamCount = Array.isArray(teams) ? teams.length : 0;
  const seed = options.seed != null ? String(options.seed) : 'moodle-default';
  const rng = createSeededRng(seedFromLabel(seed));
  const windowN = Math.max(0, Math.trunc(Number(options.avoidRepeatWindow ?? 2)));
  const hist = Array.isArray(history) ? history : [];
  const sliced = windowN > 0 ? hist.slice(0, windowN) : [];
  const pairHistory = new Map();
  sliced.forEach((game, rank) => {
    const weight = 0.8 ** rank;
    for (const team of game.teams || []) {
      const ids = team.memberIds || [];
      for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
          const key = pairKey(ids[i], ids[j]);
          pairHistory.set(key, (pairHistory.get(key) || 0) + weight);
        }
      }
    }
  });
  const locks = {
    together: options.keepTogether || [],
    apart: options.keepApart || [],
  };
  const pool = (Array.isArray(players) ? players : []).map((p) => ({
    playerId: Number(p?.playerId ?? p?.id ?? p),
  }));
  const out = computeComposition({
    players: pool,
    teamCount,
    pairHistory,
    weights: RECIPE_WEIGHTS.random_memory,
    rng,
    locks,
  });
  const warnings = [];
  const slotOf = new Map();
  out.slots.forEach((slot, idx) => slot.forEach((pid) => slotOf.set(Number(pid), idx)));
  for (const [a, b] of locks.apart) {
    if (slotOf.get(Number(a)) != null && slotOf.get(Number(a)) === slotOf.get(Number(b))) {
      warnings.push({ code: 'keepApart', a, b });
    }
  }
  const sizes = out.slots.map((s) => s.length);
  const delta = sizes.length ? Math.max(...sizes) - Math.min(...sizes) : 0;
  const maxSizeDelta = Number.isFinite(Number(options.maxSizeDelta))
    ? Number(options.maxSizeDelta)
    : 1;
  if (delta > maxSizeDelta) warnings.push({ code: 'maxSizeDelta', delta, maxSizeDelta });
  const assignments = out.slots.map((memberIds, i) => ({
    team: teams[i] || { id: i },
    memberIds,
  }));
  return { ok: warnings.length === 0, assignments, warnings, slots: out.slots };
}

/**
 * « Tenir à deux » (spec § 2) : peuples inversés 1↔2 et 3↔4. Sur un plateau PAIR, chaque
 * joueur prend le peuple opposé à celui qu'il avait au plateau impair précédent de la classe ;
 * sur un plateau impair (ou sans historique), il est libre et l'équilibrage décide.
 * Pur : `history` = sortie de `loadClassTeamHistory` (`[{ plateauNumber, teams: [{ type,
 * memberIds }] }]`, plus récente d'abord).
 * @returns {Map<number, 'gnome'|'unicorn'>} contrainte dure joueur → peuple
 */
function buildPeopleConstraintForPlateau(history, plateauNumber) {
  const out = new Map();
  const plateau = Number(plateauNumber);
  if (!Number.isInteger(plateau) || plateau % 2 !== 0) return out;
  const previous = (Array.isArray(history) ? history : []).find(
    (g) =>
      Number(g?.plateauNumber) === plateau - 1 &&
      (g.teams || []).some((t) => (t.memberIds || []).length),
  );
  if (!previous) return out;
  for (const team of previous.teams || []) {
    const type = String(team.type || '').toLowerCase();
    if (type !== 'gnome' && type !== 'unicorn') continue;
    const opposite = type === 'gnome' ? 'unicorn' : 'gnome';
    for (const raw of team.memberIds || []) {
      const pid = Number(raw);
      if (Number.isFinite(pid) && !out.has(pid)) out.set(pid, opposite);
    }
  }
  return out;
}

/** Peuple imposé par l'index d'équipe d'une épingle « Tenir » : 0-1 gnomes, 2-3 licornes. */
function pinPeople(slot) {
  return Number(slot) < 2 ? 'gnome' : 'unicorn';
}

/** Index local, dans son vivier, de l'équipe visée par une épingle « Tenir ». */
function pinLocalSlot(slot) {
  const s = Number(slot);
  return s < 2 ? s : s - 2;
}

/**
 * Répartit `players` en deux viviers (gnome / licorne). Pur.
 *
 * - Les contraints (`constraint`, plateau pair) vont dans leur peuple : contrainte dure.
 * - Une épingle (`pins`, index d'équipe 0-1 gnomes, 2-3 licornes) impose le vivier de l'élève ;
 *   une épingle contraire à la contrainte de peuple est écartée (`pinConflicts`).
 * - Les joueurs liés par un verrou « ensemble » (`locks.together`) forment une composante
 *   (union-find) : une composante qui contient un joueur au peuple imposé le suit ; une composante
 *   qui mêle un gnome et une licorne imposés est coupée (violation comptée).
 * - Les composantes libres sont réparties de la plus grande à la plus petite vers le vivier le
 *   moins fourni (ordre d'égalité mélangé par `rng`).
 *
 * @returns {{ gnome: number[], unicorn: number[], pins: Array<{playerId: number, slot: number}>,
 *   pinConflicts: number[], lockViolations: number }}
 *   `lockViolations` = verrous « ensemble » coupés entre les deux viviers (les « séparés » qui
 *   chevauchent les viviers sont tenus d'office et ne comptent pas).
 */
function splitPoolByPeople({ players, constraint, rng, pins = null, locks = null }) {
  const ids = (Array.isArray(players) ? players : [])
    .map((p) => Number(p?.playerId ?? p))
    .filter((id) => Number.isFinite(id));
  const idSet = new Set(ids);
  const draw = () => (typeof rng === 'function' ? rng() : glRandom.random());

  const forced = new Map();
  for (const id of ids) {
    const people = constraint instanceof Map ? constraint.get(id) : null;
    if (people === 'gnome' || people === 'unicorn') forced.set(id, people);
  }
  const keptPins = [];
  const pinConflicts = [];
  for (const pin of Array.isArray(pins) ? pins : []) {
    const playerId = Number(pin?.playerId);
    const slot = Number(pin?.slot);
    if (!idSet.has(playerId) || !Number.isInteger(slot) || slot < 0) continue;
    const people = pinPeople(slot);
    const imposed = forced.get(playerId);
    if (imposed && imposed !== people) {
      pinConflicts.push(playerId);
      continue;
    }
    forced.set(playerId, people);
    keptPins.push({ playerId, slot });
  }

  // Composantes « ensemble » (union-find).
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (x) => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c);
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const together = (Array.isArray(locks?.together) ? locks.together : [])
    .map(([a, b]) => [Number(a), Number(b)])
    .filter(([a, b]) => idSet.has(a) && idSet.has(b));
  for (const [a, b] of together) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }
  const components = new Map();
  for (const id of ids) {
    const root = find(id);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(id);
  }

  const pools = { gnome: [], unicorn: [] };
  const freeComponents = [];
  for (const members of components.values()) {
    let gnomes = 0;
    let unicorns = 0;
    for (const id of members) {
      if (forced.get(id) === 'gnome') gnomes += 1;
      else if (forced.get(id) === 'unicorn') unicorns += 1;
    }
    if (gnomes + unicorns === 0) {
      freeComponents.push(members);
      continue;
    }
    // Composante mixte : chaque imposé va dans son peuple, les libres suivent la majorité.
    const majority = unicorns > gnomes ? 'unicorn' : 'gnome';
    for (const id of members) pools[forced.get(id) || majority].push(id);
  }
  for (let i = freeComponents.length - 1; i > 0; i -= 1) {
    const j = Math.floor(draw() * (i + 1));
    [freeComponents[i], freeComponents[j]] = [freeComponents[j], freeComponents[i]];
  }
  freeComponents.sort((a, b) => b.length - a.length); // tri stable : l'ordre mélangé départage
  for (const members of freeComponents) {
    const target = pools.gnome.length <= pools.unicorn.length ? 'gnome' : 'unicorn';
    pools[target].push(...members);
  }

  const gnomeSet = new Set(pools.gnome);
  let lockViolations = 0;
  for (const [a, b] of together) {
    if (gnomeSet.has(a) !== gnomeSet.has(b)) lockViolations += 1;
  }
  return { ...pools, pins: keptPins, pinConflicts, lockViolations };
}

/**
 * Composition « Tenir à deux » : 4 équipes (2 gnomes, 2 licornes), contrainte de peuple dure.
 * Les tailles suivent les viviers : 5/5/5/4 quand les peuples sont libres, mais une contrainte
 * déséquilibrée (12 licornes et 6 gnomes imposés ⇒ 3/3/6/6) est gardée telle quelle — l'appelant
 * le signale (`TENIR_PEOPLE_UNBALANCED`). Chaque vivier est composé par `computeComposition`
 * (mémoire des paires, verrous, épingles en index local) en 2 équipes. Pur.
 * @returns {{ slots: number[][], types: string[], iterations: number, improved: number, raw: object,
 *   pinsHeld: number[], pinConflicts: number[] }}
 *   `pinsHeld` = élèves épinglés effectivement dans l'équipe visée ; une épingle d'un vivier de
 *   moins de 2 joueurs peut ne pas être tenue (aucune équipe à cet index).
 */
function composeWithPeopleConstraint({
  players,
  constraint,
  pairHistory = null,
  weights = null,
  rng,
  profiles = null,
  locks = null,
  pins = null,
  vitalityFloor = 0,
}) {
  const pools = splitPoolByPeople({ players, constraint, rng, pins, locks });
  const perPool = (ids, people) => {
    const set = new Set(ids);
    const scopedLocks = locks
      ? {
          together: (locks.together || []).filter(
            ([a, b]) => set.has(Number(a)) && set.has(Number(b)),
          ),
          apart: (locks.apart || []).filter(([a, b]) => set.has(Number(a)) && set.has(Number(b))),
        }
      : null;
    const localPins = pools.pins
      .filter((p) => pinPeople(p.slot) === people)
      .map((p) => ({ playerId: p.playerId, slot: pinLocalSlot(p.slot) }));
    const out = computeComposition({
      players: ids.map((playerId) => ({ playerId })),
      teamCount: ids.length >= 2 ? 2 : ids.length,
      pairHistory,
      weights,
      rng,
      profiles,
      locks: scopedLocks,
      pins: localPins.length ? localPins : null,
      vitalityFloor,
    });
    // `applyPins` saute en silence une cible hors bornes (vivier de moins de 2 joueurs) :
    // on ne compte comme tenue qu'une épingle effectivement dans son équipe.
    const held = localPins
      .filter((p) => (out.slots[p.slot] || []).includes(p.playerId))
      .map((p) => p.playerId);
    return { ...out, held };
  };
  const gnomes = perPool(pools.gnome, 'gnome');
  const unicorns = perPool(pools.unicorn, 'unicorn');
  const slots = [...gnomes.slots, ...unicorns.slots];
  const types = [...gnomes.slots.map(() => 'gnome'), ...unicorns.slots.map(() => 'unicorn')];
  return {
    slots,
    types,
    iterations: (gnomes.iterations || 0) + (unicorns.iterations || 0),
    improved: (gnomes.improved || 0) + (unicorns.improved || 0),
    raw: {
      lockViolations:
        pools.lockViolations +
        (gnomes.raw?.lockViolations || 0) +
        (unicorns.raw?.lockViolations || 0),
      vitality: (gnomes.raw?.vitality || 0) + (unicorns.raw?.vitality || 0),
    },
    pinsHeld: [...gnomes.held, ...unicorns.held],
    pinConflicts: pools.pinConflicts,
    constrained: constraint instanceof Map ? constraint.size : 0,
  };
}

module.exports = {
  buildPeopleConstraintForPlateau,
  splitPoolByPeople,
  composeWithPeopleConstraint,
  TEAM_ROLES,
  RECIPE_WEIGHTS,
  PROFILE_RECIPES,
  TEAM_POLICIES,
  DEFAULT_TEAM_POLICY,
  OVERRIDABLE_WEIGHTS,
  MAX_WEIGHT,
  resolveWeights,
  summarizeRoles,
  buildPeopleStreaks,
  choosePeopleStart,
  ENGINE_RECIPES,
  LOCK_VIOLATION_PENALTY,
  DEFAULT_MAX_ITERATIONS,
  createSeededRng,
  seedFromLabel,
  generateSeedLabel,
  pairKey,
  normalizeWeights,
  targetSizeBounds,
  scoreComposition,
  computeComposition,
  composeTeams,
  summarizePairs,
};
